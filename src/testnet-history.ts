import { createHash } from "node:crypto";
import { createReceipt } from "./create.js";
import { RECEIPT_VERSION } from "./types.js";

const genesis = "0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800";
const hashPattern = /^0x[0-9a-f]{64}$/;
const accountPattern = /^[1-9A-HJ-NP-Za-km-z]{46,50}$/;

/** Bind a history artifact without asserting settlement or voucher entitlement from its contents. */
export function fromTestnetChannelHistory(bytes: Uint8Array) {
  if (bytes.byteLength===0 || bytes.byteLength>1_000_000) throw Error("INVALID_CHANNEL_HISTORY_SIZE");
  const row = JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  if (row?.schema!=="flop.finalized-testnet-channel-history/v1" || row.genesis!==genesis ||
      typeof row.owner!=="string" || !accountPattern.test(row.owner) ||
      typeof row.hash!=="string" || !hashPattern.test(row.hash) ||
      !Number.isSafeInteger(row.height) || row.height<1 || typeof row.observedAt!=="string" ||
      !Number.isFinite(Date.parse(row.observedAt))) throw Error("INVALID_TESTNET_CHANNEL_HISTORY");
  const {indexDiscovered,settled,refunded,unverified} = row.coverage ?? {};
  if (![indexDiscovered,settled,refunded,unverified].every(v=>Number.isSafeInteger(v)&&v>=0) ||
      indexDiscovered!==settled+refunded+unverified) throw Error("INVALID_CHANNEL_HISTORY_COVERAGE");
  const digest = "sha256:"+createHash("sha256").update(bytes).digest("hex");
  return createReceipt({receipt_version:RECEIPT_VERSION,work_id:"testnet-channel-history-"+digest.slice(7),
    participants:[{identifier:row.owner,identifier_type:"ss58",role:"observed-agent"}],
    execution_evidence:[{evidence_type:"chain-observation",artifact_digest:digest,
      verification_state:"UNVERIFIED",source_ref:"testnet-channel-history.json"}],
    observation_time:row.observedAt,assurance_class:"CROSS_REFERENCED",agents_allocation_credit:"NOT_DERIVED",
    coverage:{state:"PARTIAL",gaps:["channel discovery coverage is bounded by the explorer index", "eligible fund provenance"]},
    evidence_refs:[`flop-testnet:finalized:${row.hash}`],
    extensions:{"flop.testnet/channel-history":{genesis,finalized_height:row.height,finalized_hash:row.hash,
      indexed_channels:indexDiscovered,settled,refunded,unverified}},
  });
}
