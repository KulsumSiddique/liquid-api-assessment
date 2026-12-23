# Manual testing note

- **Exploration:** 23 December 2026, 12:44 to 12:53 (Asia/Dhaka, UTC+06:00). 34 requests run by Claude, an AI assistant, using browser `fetch()`. Saved in [2026-12-23-exploration.json](evidence/2026-12-23-exploration.json); numbers like #14 below refer to its `n` field.
- **My re-run:** 23 December 2026, 13:32 to 13:33 (UTC+06:00). I repeated 22 requests with curl in Git Bash using `scripts/capture-evidence.sh`. Every status matched the exploration. Full responses: [2026-12-23-133248-curl.txt](evidence/2026-12-23-133248-curl.txt).
- **Base URL:** `https://blockstream.info/liquid/api`
- **Documentation compared against:** Esplora [API.md](https://github.com/Blockstream/esplora/blob/master/API.md), full text read on 23 December 2026.

IDs are shortened in the tables. `H` is the historical block hash, `T` is the confidential txid, and `0…01` is 63 zeros followed by a 1.

## Charter 1: is the historical data consistent across endpoints?

- **Risk:** endpoints disagree about the same block or transaction, or a hidden amount is shown as if it were a real one.
- **Endpoints and inputs:** `/block-height`, `/block`, `/block/…/txids`, `/tx`, `/tx/…/status`, using height 3000009 and the supplied transaction.
- **Evidence needed:** matching hash, height and count in every response, and the raw output fields.

| # | GET | Expected | Status | Response |
| --- | --- | --- | --- | --- |
| 1 | `/block-height/3000009` | The supplied hash | 200 text/plain | `641d48c6…cde97e78` |
| 2 | `/block/H` | Height 3000009, 3 transactions | 200 JSON | `"height":3000009,"tx_count":3`. Has `ext`, no `proof` |
| 3 | `/block/H/txids` | 3 unique IDs including `T` | 200 JSON | 3 IDs, `T` is second |
| 4 | `/tx/T/status` | Confirmed in `H` | 200 JSON | `"confirmed":true,"block_height":3000009,"block_hash":"641d48c6…"` |
| 5 | `/blocks/tip/height` | An integer above 3000009 | 200 text/plain | `4200644`, `max-age=10` |
| 6 | `/tx/T` | Both explicit and hidden outputs | 200 JSON | See below |

Outputs in #6:

| Output | Type | Amount | Asset |
| --- | --- | --- | --- |
| 0 | v0_p2wpkh | `valuecommitment` 089a0ddc… | `assetcommitment` 0a96405a… |
| 1 | p2sh | `valuecommitment` 0832f13f… | `assetcommitment` 0ad600ab… |
| 2 | fee | `value` 249 | `asset` 6f0279e9… (L-BTC) |

**Observations and decisions**

- Hidden outputs leave out `value` and `asset` completely. They are not 0 or null. The automated schema therefore requires exactly one form of each, so a missing amount can never pass as zero.
- The fee output equals the transaction's own `fee` (249). That is an independent check on a visible amount, so it was added to the suite.
- The block has `ext` instead of the documented `proof` (O-2), so the suite requires neither.

**Conclusion:** the five historical endpoints agree with each other and with the supplied fixtures.

## Charter 2: can a client tell bad input from missing data?

- **Risk:** a client can't tell "you sent nonsense" from "it doesn't exist", or gets a success response for something that doesn't exist.
- **Endpoints and inputs:** the same lookups with non-hex, short, negative, non-numeric and oversized input, and with well-formed unknown identifiers.
- **Evidence needed:** status, content type and body for each, compared with API.md.

**Choosing a missing identifier:** `0…01` is valid 64-character hex, so it gets past parsing. Real block hashes and txids are SHA-256d digests, so one equal to 1 is not a practical possibility. All zeros was avoided because it has a meaning on chain: it is the null previous txid of a coinbase input.

| # | GET | Expected | Status | Body |
| --- | --- | --- | --- | --- |
| 7 | `/block/not-a-hash` | 4xx | 400 | `Invalid hex string` |
| 8 | `/block/641d48c6` (too short) | 4xx | 400 | `Invalid hex string` |
| 9 | `/tx/zzzz` | 4xx | 400 | `Invalid hex string` |
| 10 | `/block-height/abc` | 4xx | 400 | `Invalid number` |
| 11 | `/block-height/-1` | 4xx | 400 | `Invalid number` |
| 12 | `/block/0…01` | 404 | 404 | `Block not found` |
| 13 | `/tx/0…01` | 404 | 404 | `Transaction not found` |
| 14 | `/tx/0…01/status` | 404, like #13 | **200** | `{"confirmed":false}` |
| 15 | `/block-height/999999999` | 404 | 404 | `Block not found` |

**The observation that changed the plan:** #14 was expected to match #13 and did not. The remaining boundary checks were put behind four questions about it:

| # | Question | GET | Status | Answer |
| --- | --- | --- | --- | --- |
| 16 | Does `/status` validate its input at all? | `/tx/zzzz/status` | 400 | Yes. Only unknown IDs are affected |
| 17 | Is it specific to that one ID? | `/tx/0…02/status` | 200 `{"confirmed":false}` | No |
| 18 | Does block status do the same? | `/block/0…01/status` | 200 `{"in_best_chain":false,"height":null,"next_best":null}` | Yes |
| 19 | Do all nested endpoints do it? | `/block/0…01/txids` | 404 `Block not found` | No, only `/status` |

This became O-1 and an automated characterisation test.

Remaining boundary checks:

| # | GET | Status | Note |
| --- | --- | --- | --- |
| 20 | `/block/` + 64 × `z` | 400 | Right length but not hex, so characters are checked as well as length |
| 21 | `/tx/H` (a block hash used as a txid) | 404 | Real ID of the wrong kind: correctly "not found" |
| 22 | `/block/H` in uppercase | 200 | Input is case-insensitive; the returned `id` is lowercase |
| 23 | `/block-height/99999999999999999999999` | 400 | Overflow is handled as bad input, not a 500 |
| 24 | `/block/H/status` | 200 | Control for #18: `in_best_chain` is true |

API.md does document error codes for assets, so those were checked too:

| # | GET | Documented | Status | Body |
| --- | --- | --- | --- | --- |
| 25 | `/asset/{L-BTC}` | 200 | 200 | Control |
| 26 | `/asset/0…01` | 404 | 404 | `Asset id not found` |
| 27 | `/asset/zzzz` | Not stated | 400 | `Invalid hex string` |
| 28 | `/asset/{L-BTC}/supply/notaformat` | 404 | 404 | `endpoint does not exist …` |
| 29 | `/assets/registry?limit=1` | 200 | 200 | Control, with `X-Total-Results: 14237` |
| 30 | `/assets/registry?sort_field=bogus` | 400 | 400 | `invalid sort field` |
| 31 | `/assets/registry?sort=name_asc&sort_dir=asc` | 400 (can't be combined) | 400 | `cannot combine sort with …` |
| 32 | `/assets/registry?asset_id=zzzz` | 400 | 400 | `invalid asset_id: expected 1 to 64 …` |
| 33 | `/assets/registry?limit=101` | Maximum is 100; over that not stated | 200 | 100 assets returned, so the limit is silently capped |
| 34 | `/asset/{L-BTC}/supply` | Plain text amount | 200 | `112755099347` |

Every documented error code that was checked behaves as documented.

**Conclusion:** main lookups separate the two cases cleanly: 400 for input that can't be parsed, 404 for input that isn't found. The `/status` endpoints do not.

## My follow-up: do older blocks return `proof`?

- **Why:** block 3000009 has `ext` instead of the documented `proof` (O-2). The first guess was that older blocks still use `proof`, so I checked one.
- **Request:** `GET /block/b238eccd76f1ff7b26dab722ae28850eacbd9cc6901e057140ba65c3d31422a3` (height 1000000), curl in PowerShell, 23 December 2026, 13:36 UTC+06:00
- **Expected:** a `proof` field, as API.md documents.
- **Actual:** 200, with no `proof`. Excerpt: `"ext":{"challenge":"5b21026a…","solution":"00473045…"}`
- **Conclusion:** the guess was wrong. Both blocks use `ext`, but its contents differ: `challenge` and `solution` here, `current`, `proposed` and `signblock_witness` in block 3000009.

## Findings

No confirmed defects. Two of the findings are documentation gaps; O-1 is confirmed behaviour whose intent is unknown.

### O-1: `/tx/{txid}/status` returns 200 for a transaction that does not exist

- **Type:** the behaviour is confirmed. That it is a defect is a **hypothesis**, because API.md doesn't say what should happen for unknown IDs.
- **Reproduce:** `curl -i https://blockstream.info/liquid/api/tx/0000000000000000000000000000000000000000000000000000000000000001/status`
- **Expected:** 404 `Transaction not found`, as `/tx/{txid}` returns for the same ID.
- **Actual:** 200 `{"confirmed":false}` (#14, #17). `/block/{hash}/status` behaves in a similar way (#18).
- **Impact:** the response doesn't tell a client whether a transaction is waiting or doesn't exist. A payment screen polling a mistyped or dropped txid could show "pending" forever.
- **Workaround:** call `/tx/{txid}` first and treat 404 as unknown.

### O-2: Block and transaction fields differ from API.md

- **Type:** documentation gap.
- **Reproduce:** `curl https://blockstream.info/liquid/api/block/641d48c6cb93500d1773a8ceb9bdf6766aa921a43b30e77cacd01bf3cde97e78`
- **Expected (API.md):** blocks list `bits`, `nonce`, `difficulty` and, on Elements-based chains, `proof`. Transactions list `issuance` and `pegout` as `null` when they don't apply.
- **Actual:** the block has none of those four fields. It has an undocumented `ext` object with `current`, `proposed` and `signblock_witness` (#2). In the transaction, `issuance` and `pegout` are left out instead of being `null` (#6).
- **Impact:** a client that requires the documented fields, or checks `pegout === null`, fails on valid Liquid data.
- **Follow-up:** block 1000000 also returns `ext`, not `proof`, but with different contents. A client has to handle at least two undocumented shapes.
- **Hypothesis:** the shape changed with Liquid's dynamic federations upgrade. The exact block where it changes was not checked.

### O-3: Block and transaction error responses are not documented

- **Type:** documentation gap.
- **Reproduce:** requests #7 to #15.
- **Expected:** API.md states the status codes and body format, as it does for the asset endpoints.
- **Actual:** 400 and 404 with short plain-text messages, on endpoints that return JSON when they succeed.
- **Impact:** clients have to discover the error contract themselves, and one that always parses JSON will fail on errors. The suite therefore checks status and content type strictly, but wording only loosely.

## Gaps and untested risks

- One block and one transaction. Not covered: peg-ins, peg-outs, issuances, coinbase transactions, and outputs that hide only the amount or only the asset.
- `/status` for a real transaction still in the mempool was not compared with O-1.
- Rate limiting was never triggered or provoked. The 429 handling is checked only against a local stub.
- Commitments are checked for format only, not cryptographically.
- Chain reorganisation and caching near the tip were not tested.
