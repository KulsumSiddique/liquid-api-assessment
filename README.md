# Liquid API assessment

A small TypeScript test suite for the public [Blockstream Liquid mainnet API](https://blockstream.info/liquid/api), with a manual investigation of the same endpoints. It only sends GET requests and needs no wallet, key or node.

- [Manual testing note and findings](docs/manual-testing.md)
- [Latest run](docs/latest-run.md)

## Quick start

You need Node.js 22.18 or later (developed on 22.24.0, npm 10.9.9) and access to `blockstream.info`. No browser download is needed.

```bash
git clone https://github.com/KulsumSiddique/liquid-api-assessment.git
cd liquid-api-assessment
npm ci
npm run typecheck
npm test
npm run test:report   # opens the HTML report; Ctrl+C to stop
```

| Task | Command |
| --- | --- |
| Run one test | `npm test -- -g "liquid outputs"` |
| Run one file | `npm test -- tests/negative.spec.ts` |
| Check the framework itself, without the API | `npm run test:offline` |
| Write `docs/latest-run.md` from the last run | `npm run summary` |
| Repeat the manual requests with curl | `bash scripts/capture-evidence.sh` |

**Operating systems:** run live on Windows with Node 24.24.0; developed on Linux with Node 22.24.0. macOS should work but is untested. The curl script needs bash (Git Bash on Windows).

### Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `LIQUID_API_BASE_URL` | `https://blockstream.info/liquid/api` | API under test |
| `LIQUID_API_TIMEOUT_MS` | `15000` | Timeout for each attempt |
| `LIQUID_API_RETRIES` | `2` | Extra attempts after a transport failure |

```bash
LIQUID_API_TIMEOUT_MS=30000 npm test                  # bash
$env:LIQUID_API_TIMEOUT_MS=30000; npm test            # PowerShell
```

## Tools

| Tool | Version | Why |
| --- | --- | --- |
| TypeScript | 7.1.2 | Preferred by the brief |
| Playwright Test | 1.66.1 | Runner, assertions, steps and HTML report in one package. No browser is used |
| Zod | 4.6.7 | Validates response data at runtime, which TypeScript types can't do |
| Node `fetch` | built in | Enough for GET requests, and leaves retries under our control |

## Structure

```
src/config.ts       settings from environment variables
src/client.ts       GET, timeout, retries, rate-limit stop, reuse of immutable responses
src/schemas.ts      runtime shapes, including the explicit/confidential rule
src/assertions.ts   status, content-type and schema checks with diagnostics
src/test-data.ts    fixtures and why each was chosen
src/fixture.ts      gives every test the shared client
tests/              the 10 live API tests
offline/            self-checks of the client and schema against a local stub
docs/               manual testing note, evidence, latest run
```

## Coverage

| Area | What is checked |
| --- | --- |
| Block lookup | Height 3000009 returns the supplied hash, in the right format |
| Block details | ID, height, `tx_count` 3 and field types. Mining fields and proof are not required |
| Transactions | ID format, uniqueness, and count equal to the block's `tx_count` |
| Transaction lookup | The ID is in the block's list; every input and output is validated |
| Liquid outputs | Both forms are present, hidden amounts are absent, and the fee output equals `tx.fee` |
| Confirmation | Confirmed, with the same block hash and height |
| Malformed input | Five bad hashes, txids and heights, and an invalid registry parameter, return 400 |
| Missing resource | Unknown block, txid, height and asset, and an unsupported supply format, return 404 |
| Missing resource, `/status` | An unknown txid returns 200 and unconfirmed (finding O-1) |
| Changing data | The tip is an integer at or above the historical block |

A full run makes 18 requests.

## Design decisions

**Test data.** The historical block and transaction never change, so exact values are safe. The tip is only compared with a lower bound. Every test asks for the data it needs, so any test can run alone; successful immutable responses are reused within a run to avoid repeat requests.

**Hidden amounts.** Each output must have exactly one of `value` or `valuecommitment`, and one of `asset` or `assetcommitment`. A missing amount is an error, never zero.

**Negative cases.** [API.md](https://github.com/Blockstream/esplora/blob/master/API.md) documents 400 for invalid `/assets/registry` parameters and 404 for unknown assets and unsupported supply formats. All three are tested. It gives no error codes for blocks or transactions, so those expectations come from observed behaviour that also fits HTTP semantics: 400 means the input can't be parsed, 404 means it is valid but absent. Status and content type are strict. Wording is matched loosely because it isn't a documented contract. The unknown ID is 63 zeros and a 1; [the note explains why](docs/manual-testing.md#charter-2-can-a-client-tell-bad-input-from-missing-data).

**Service failures.** Tests run one at a time.

| What happens | What the suite does |
| --- | --- |
| Network error, timeout, 502, 503 or 504 | Retries after 1 s, then 2 s. If it still fails, `ServiceUnavailableError` says the data was not checked |
| 429 | No retry. `RateLimitedError` shows `Retry-After`, and no more requests are sent in that run |
| Any other status, including 500 | Goes straight to the test's assertion, with no retry |
| Wrong data | Assertion failure, never retried (Playwright `retries: 0`) |

An outage fails the tests; nothing is skipped. Each failure shows the URL, status, content type, time and start of the body.

## Latest execution

**10 passed, 0 failed, 0 skipped** on 23 December 2026 at 13:32 (Asia/Dhaka, UTC+06:00), against the live API. Per-test results are in [docs/latest-run.md](docs/latest-run.md), and the manual evidence and findings are in [docs/manual-testing.md](docs/manual-testing.md). Full reports go to `reports/`, which is not committed. CI (`.github/workflows/tests.yml`) runs the same commands and attaches the report.

## Limitations and next steps

- Coverage is one block and one transaction. The next fixtures to add are a peg-in, an issuance, and an output that hides only its amount.
- Commitments are checked for format, not cryptographically.
- The suite depends on a public service, so an outage or rate limit will fail a run.
- [Untested risks](docs/manual-testing.md#gaps-and-untested-risks) are listed in the manual note.

## Time spent

About 2 hours on 23 December 2026 to build, run and document this with AI assistance, and 10 hours to understand the document and get the gist of it. This is within the three-day limit.

## AI assistance and reused code

No code was copied from other projects. I used Claude (Anthropic), which wrote the framework, tests and most of the documentation, and ran the exploration requests recorded in `docs/evidence/2026-12-23-exploration.json`. I ran the suite, repeated the requests with curl and did the follow-up check described below.

How the generated work was checked:

- Expected values come from the brief, API.md or a recorded live response.
- During development the suite was run against the recorded responses, then against deliberately corrupted ones: a hidden amount reported as 0, a missing commitment, a wrong fee, a duplicate txid, a wrong content type, swapped 400 and 404, a non-integer tip, a false confirmation, and a 429. Each one made the relevant tests fail.
- `npm run test:offline` checks retries, timeouts, the rate-limit stop and the explicit/confidential rule.

What I ran myself, on Windows against the live API:

- The full suite, twice on 23 December 2026. All 10 tests passed both times; [the latest run](docs/latest-run.md) is recorded.
- 22 of the exploration requests, repeated with curl. Every status matched ([evidence](docs/evidence/2026-12-23-133248-curl.txt)).
- A follow-up request for an older block. It disproved the first explanation for finding O-2, and [the finding was corrected](docs/manual-testing.md#my-follow-up-do-older-blocks-return-proof).
