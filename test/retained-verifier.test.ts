import test from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { createReceipt, canonicalJson, RECEIPT_VERSION } from "../src/index.js";
import { verifyRetainedReceipt } from "../src/retained-verifier.js";
const bytes=Buffer.from("external artifact\n");
const hash="sha256:"+createHash("sha256").update(bytes).digest("hex");
const receipt=()=>createReceipt({receipt_version:RECEIPT_VERSION,work_id:"work",participants:[{identifier:"agent",identifier_type:"agent-id"}],execution_evidence:[{evidence_type:"output",artifact_digest:hash,verification_state:"VERIFIED",source_ref:"output"}],coverage:{state:"PARTIAL"},observation_time:"2026-11-13T00:00:00Z",assurance_class:"SELF_ASSERTED"});
test("independent exact artifact verification never promotes supplier flags",()=>{
 const r=verifyRetainedReceipt(receipt(),[{digest:hash,bytesBase64:bytes.toString("base64")}],{workId:"work"});
 assert.equal(r.integrity,"PASS");assert.equal(r.artifactBinding,"PASS");assert.equal(r.execution,"UNKNOWN");assert.equal(r.settlement,"UNKNOWN");
});
test("missing bytes remain unknown; tampered bytes or wrong expected work fail",()=>{
 assert.equal(verifyRetainedReceipt(receipt(),[],{workId:"work"}).artifactBinding,"UNKNOWN");
 assert.equal(verifyRetainedReceipt(receipt(),[{digest:hash,bytesBase64:Buffer.from("wrong").toString("base64")}],{workId:"work"}).result,"FAIL");
 assert.equal(verifyRetainedReceipt(receipt(),[],{workId:"different"}).result,"FAIL");
});
test("only a signature checked against externally pinned key verifies the issuer",()=>{
 const r=receipt(),keys=generateKeyPairSync("ed25519");
 const signature=sign(null,Buffer.from(canonicalJson(r)),keys.privateKey).toString("base64");
 const publicKey=keys.publicKey.export({type:"spki",format:"pem"}).toString();
 assert.equal(verifyRetainedReceipt(r,[],{workId:"work",publicKey,signature}).signature,"PASS");
 assert.equal(verifyRetainedReceipt({...r,work_id:"changed"},[],{publicKey,signature}).result,"FAIL");
 assert.equal(verifyRetainedReceipt(r,[],{signature}).signature,"UNKNOWN");
});
test("known failure dominates missing evidence, and there is no false complete claim",()=>{
 const r=verifyRetainedReceipt(receipt(),[],{workId:"wrong",signature:"AAAA"});
 assert.equal(r.result,"FAIL");assert.equal(r.coverage,"UNKNOWN");
});
