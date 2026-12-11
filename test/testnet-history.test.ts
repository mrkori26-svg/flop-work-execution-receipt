import assert from "node:assert/strict";
import test from "node:test";
import { fromTestnetChannelHistory, verifyRetainedReceipt } from "../src/index.js";

const bytes = (credit = "0") => Buffer.from(JSON.stringify({
  schema:"flop.finalized-testnet-channel-history/v1",genesis:"0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800",
  owner:"5"+"F".repeat(47),height:1256292,hash:"0x"+"a".repeat(64),observedAt:"2026-12-11T11:12:13.000Z",
  coverage:{indexDiscovered:2,settled:1,refunded:1,unverified:0},
  totals:{minerPaidRaw:"1000000000000000001",officialEligibleSpendRaw:credit},
}));

test("channel history binds exact retained bytes and preserves the scope of settlement evidence", () => {
  const source = bytes(), receipt = fromTestnetChannelHistory(source);
  assert.equal(receipt.assurance_class,"CROSS_REFERENCED");
  assert.equal(receipt.coverage.state,"PARTIAL");
  assert.equal(receipt.settlement,undefined);
  assert.equal(receipt.agents_allocation_credit,"NOT_DERIVED");
  const digest = receipt.execution_evidence![0]!.artifact_digest;
  assert.equal(verifyRetainedReceipt(receipt,[{digest,bytesBase64:source.toString("base64")}]).artifactBinding,"PASS");
  assert.equal(verifyRetainedReceipt(receipt,[{digest,bytesBase64:bytes("9").toString("base64")}]).artifactBinding,"FAIL");
  assert.match(JSON.stringify(receipt.extensions?.["flop.testnet/channel-history"]),/"finalized_height":1256292/);
  assert.ok(!JSON.stringify(receipt).includes("officialEligibleSpendRaw"));
});

test("inconsistent coverage and another genesis cannot be attested", () => {
  const source = JSON.parse(bytes().toString());
  source.coverage.refunded = 0;
  assert.throws(()=>fromTestnetChannelHistory(Buffer.from(JSON.stringify(source))),/INVALID_CHANNEL_HISTORY_COVERAGE/);
  source.genesis = "0x"+"0".repeat(64);
  assert.throws(()=>fromTestnetChannelHistory(Buffer.from(JSON.stringify(source))),/INVALID_TESTNET_CHANNEL_HISTORY/);
});
