import { createHash, createPublicKey, verify } from "node:crypto";
import { canonicalJson, receiptDigest } from "./canonical.js";
import { validateReceipt } from "./validate.js";

type State = "PASS" | "FAIL" | "UNKNOWN";
export interface RetainedReceiptArtifact { digest: string; bytesBase64: string; }
export interface ReceiptExpectations { workId?: string; participantId?: string; publicKey?: string; signature?: string; }
export function verifyRetainedReceipt(value: unknown, artifacts: RetainedReceiptArtifact[] = [], expected: ReceiptExpectations = {}) {
  const checks: Array<{id:string;status:State;reason:string}> = [];
  const add=(id:string,status:State,reason:string)=>checks.push({id,status,reason});
  let integrity:State="UNKNOWN",artifactBinding:State="UNKNOWN",signature:State="UNKNOWN";
  let inputDigest:string|undefined;
  try {
    const receipt=validateReceipt(value);inputDigest=receiptDigest(receipt);integrity="PASS";
    add("receipt","PASS","SCHEMA_AND_CONTENT_DIGEST_VALID");
    if (!expected || typeof expected !== "object" || Array.isArray(expected)) throw new Error("INVALID_EXPECTATIONS");
    if(expected.workId!==undefined) add("work",typeof expected.workId==="string"&&!!expected.workId&&receipt.work_id===expected.workId?"PASS":"FAIL","CALLER_WORK_BINDING");
    else add("work","UNKNOWN","NO_INDEPENDENT_WORK_EXPECTATION");
    if(expected.participantId!==undefined) add("participant",typeof expected.participantId==="string"&&!!expected.participantId&&receipt.participants.some(p=>p.identifier===expected.participantId)?"PASS":"FAIL","CALLER_PARTICIPANT_BINDING");
    if(!Array.isArray(artifacts)||artifacts.length>64) throw new Error("INVALID_ARTIFACTS");
    const retained=new Map<string,Buffer>();let total=0;
    for(const a of artifacts){
      if(!a||typeof a.digest!=="string"||!/^(sha256:|0x)[0-9a-f]{64}$/.test(a.digest)||typeof a.bytesBase64!=="string"||a.bytesBase64.length>2800000) throw new Error("INVALID_ARTIFACT");
      const bytes=Buffer.from(a.bytesBase64,"base64");total+=bytes.length;
      if(total>4000000||bytes.toString("base64")!==a.bytesBase64)throw new Error("INVALID_ARTIFACT_ENCODING_OR_SIZE");
      const actual=createHash("sha256").update(bytes).digest("hex");
      const key=a.digest.replace(/^0x/,"sha256:");
      if("sha256:"+actual!==key){add("artifact."+key,"FAIL","RETAINED_BYTES_MISMATCH");continue;}
      retained.set(key,bytes);
    }
    const referenced=receipt.execution_evidence??[];
    if(!referenced.length)add("artifacts","UNKNOWN","NO_EXECUTION_ARTIFACT_REFERENCES");
    for(const e of referenced){
      const key=e.artifact_digest.replace(/^0x/,"sha256:");
      add("artifact."+key,retained.has(key)?"PASS":"UNKNOWN",retained.has(key)?"EXACT_ARTIFACT_BYTES_MATCH":"ARTIFACT_BYTES_UNAVAILABLE");
    }
    artifactBinding=checks.some(c=>c.id.startsWith("artifact.")&&c.status==="FAIL")?"FAIL":
      referenced.length&&referenced.every(e=>retained.has(e.artifact_digest.replace(/^0x/,"sha256:")))?"PASS":"UNKNOWN";
    if(expected.publicKey&&expected.signature){
      try{
        if(expected.publicKey.includes("PRIVATE KEY"))throw new Error("PUBLIC_KEY_ONLY");
        const key=createPublicKey(expected.publicKey);
        const sig=Buffer.from(expected.signature,"base64");
        if(key.asymmetricKeyType!=="ed25519"||sig.length!==64||sig.toString("base64")!==expected.signature)throw new Error("INVALID_SIGNATURE_ENCODING");
        signature=verify(null,Buffer.from(canonicalJson(receipt),"utf8"),key,sig)?"PASS":"FAIL";
      }catch{signature="FAIL";}
      add("signature",signature,signature==="PASS"?"PINNED_KEY_SIGNATURE_VALID":"SIGNATURE_INVALID");
    }else add("signature","UNKNOWN","PINNED_PUBLIC_KEY_AND_SIGNATURE_REQUIRED");
  }catch(error){
    integrity="FAIL";add("receipt","FAIL",error instanceof Error?error.message:"INVALID_RECEIPT");
  }
  const failed=checks.some(c=>c.status==="FAIL");
  return {schema:"flop.receipt-independent-recheck/v1" as const,result:failed?"FAIL" as const:"PARTIAL" as const,
    receiptDigest:inputDigest,integrity,artifactBinding,signature,execution:"UNKNOWN" as const,
    settlement:"UNKNOWN" as const,coverage:"UNKNOWN" as const,checks,
    limitations:["A valid signature identifies the pinned key, not an independently authorized actor.",
      "Schema, digests and supplier flags do not prove execution, complete observation, payment or useful work.",
      "Expected values and trusted public keys must come from outside the receipt under review."],
    economicExecutionAllowed:false as const};
}
