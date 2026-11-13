# Independent retained receipt verification

This verifier runs on another computer with Node 22.13+ and no keys, account, service,
network access or runtime dependency. Extract the release npm tarball and invoke:

    node package/dist/src/cli.js recheck package/examples/retained-receipt.json --artifacts package/examples/retained-artifacts.json --expect package/examples/trusted-expectations.json

The example intentionally exits 2 (PARTIAL): exact bytes match, but execution and payment
are not independently proven. Exit 1 means a contradiction or invalid input. A result
with intact digests cannot authenticate a complete execution.

Use --out report.json to save the report. Put expected workId/participantId and optional
publicKey/signature in a separately controlled file. Never derive trust from a key supplied
by the receipt being checked. Only Ed25519 verification is supported. Signing and key custody
are outside this tool.

Artifact file format: array of {digest, bytesBase64}; SHA-256 over exact bytes.
Both sha256:hex and 0xhex references are supported. Missing bytes remain UNKNOWN.
The CLI has a 4 MB per-input limit and never retrieves evidence over the network.

The detached signature covers UTF-8 canonicalJson(receipt), using this package's existing
receipt canonicalization, NOT a claim of RFC 8785 or FLOP DID-HTTP compatibility.
A valid signature proves only that the pinned key signed those bytes.
Participant authorization, actual execution, completeness, usefulness and settlement remain
separate questions, even if the receipt contains VERIFIED supplier flags.

The release includes synthetic public fixtures. Their expected PARTIAL result is deliberate.
The new verifier leaves the existing work-execution-receipt/0.1 wire format unchanged.
