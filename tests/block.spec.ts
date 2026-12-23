import { describe, expectJson, expectResponse } from '../src/assertions.ts';
import { expect, test } from '../src/fixture.ts';
import { blockSchema, HEX_64, txidsSchema } from '../src/schemas.ts';
import { BLOCK } from '../src/test-data.ts';

test('block lookup: height resolves to the expected hash', async ({ api }) => {
  const res = await api.getStable(`/block-height/${BLOCK.height}`);

  expectResponse(res, 200, 'text/plain');
  expect(res.body, describe('hash format', res)).toMatch(HEX_64);
  expect(res.body, describe('hash for the historical height', res)).toBe(BLOCK.hash);
});

test('block details: id, height and tx_count match the historical block', async ({ api }) => {
  const res = await api.getStable(`/block/${BLOCK.hash}`);

  const block = expectJson(res, blockSchema);
  expect(block, describe('block identity', res)).toMatchObject({
    id: BLOCK.hash,
    height: BLOCK.height,
    tx_count: BLOCK.txCount,
  });
});

test('block transactions: txids are unique and agree with tx_count', async ({ api }) => {
  const block = expectJson(await api.getStable(`/block/${BLOCK.hash}`), blockSchema);
  const res = await api.getStable(`/block/${BLOCK.hash}/txids`);

  const txids = expectJson(res, txidsSchema);
  expect(new Set(txids).size, describe('txids must be unique', res)).toBe(txids.length);
  expect(txids.length, describe('txid count vs block.tx_count', res)).toBe(block.tx_count);
});

test('changing data: tip height is an integer at or above the historical block', async ({ api }) => {
  const res = await api.get('/blocks/tip/height');

  expectResponse(res, 200, 'text/plain');
  expect(res.body, describe('plain decimal integer', res)).toMatch(/^\d+$/);
  // The chain already contains BLOCK, so this is a lower bound and not a guess at the current tip.
  expect(Number(res.body), describe('tip vs known block', res)).toBeGreaterThanOrEqual(BLOCK.height);
});
