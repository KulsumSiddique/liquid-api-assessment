import { describe, expectJson, expectResponse } from '../src/assertions.ts';
import { expect, test } from '../src/fixture.ts';
import { statusSchema } from '../src/schemas.ts';
import { BLOCK, LBTC_ASSET_ID, UNKNOWN_ID, UNREACHED_HEIGHT } from '../src/test-data.ts';

// API.md documents 400 for invalid registry parameters and 404 for two asset cases. The block and
// transaction expectations are observed behaviour (docs/manual-testing.md) that matches HTTP
// semantics: 400 = can't be parsed, 404 = parsed but absent. Bodies are matched loosely because
// their wording is not a documented contract.
// Cases use expect.soft, so one wrong answer doesn't hide the results of the others.

test('malformed input: invalid identifiers and parameters are rejected with 400', async ({ api }) => {
  const cases = [
    ['block hash that is not hex', `/block/${'z'.repeat(64)}`],
    ['block hash that is too short', `/block/${BLOCK.hash.slice(0, 8)}`],
    ['txid that is not hex', '/tx/zzzz'],
    ['height that is not a number', '/block-height/abc'],
    ['negative height', '/block-height/-1'],
    ['invalid registry sort field (documented in API.md)', '/assets/registry?sort_field=bogus'],
  ] as const;

  for (const [name, path] of cases) {
    await test.step(name, async () => {
      const res = await api.get(path);
      expectResponse(res, 400, 'text/plain', expect.soft);
      expect.soft(res.body, describe('error names the problem', res)).toMatch(/invalid/i);
    });
  }
});

test('missing resource: well-formed but unknown identifiers return 404', async ({ api }) => {
  const cases = [
    ['unknown block hash', `/block/${UNKNOWN_ID}`],
    ['unknown txid', `/tx/${UNKNOWN_ID}`],
    ['height beyond the tip', `/block-height/${UNREACHED_HEIGHT}`],
    ['unknown asset (documented in API.md)', `/asset/${UNKNOWN_ID}`],
  ] as const;

  for (const [name, path] of cases) {
    await test.step(name, async () => {
      const res = await api.get(path);
      expectResponse(res, 404, 'text/plain', expect.soft);
      expect.soft(res.body, describe('error says it was not found', res)).toMatch(/not found/i);
      expect.soft(res.body, describe('and is not a parsing error', res)).not.toMatch(/invalid/i);
    });
  }

  await test.step('unsupported supply format (documented in API.md)', async () => {
    const res = await api.get(`/asset/${LBTC_ASSET_ID}/supply/notaformat`);
    expectResponse(res, 404, 'text/plain', expect.soft);
  });
});

// Characterisation test for observation O-1: /tx/{id} says 404 here, but /status says 200.
// If this fails because the API now returns 404, that is an improvement: update the test and O-1.
test('missing resource: status of an unknown txid is reported as unconfirmed, not 404', async ({ api }) => {
  const res = await api.get(`/tx/${UNKNOWN_ID}/status`);

  const status = expectJson(res, statusSchema);
  expect(status.confirmed, describe('must never claim confirmation', res)).toBe(false);
});
