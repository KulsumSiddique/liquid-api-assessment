import { describe, expectJson } from '../src/assertions.ts';
import { expect, test } from '../src/fixture.ts';
import { statusSchema, txidsSchema, txSchema } from '../src/schemas.ts';
import { BLOCK, CONFIDENTIAL_TXID, LBTC_ASSET_ID } from '../src/test-data.ts';

test('transaction lookup: confidential fixture is valid and listed in its block', async ({ api }) => {
  const txids = expectJson(await api.getStable(`/block/${BLOCK.hash}/txids`), txidsSchema);
  const res = await api.getStable(`/tx/${CONFIDENTIAL_TXID}`);

  // The schema checks every input and output, not just the first.
  const tx = expectJson(res, txSchema);
  expect(tx.txid, describe('returned the requested transaction', res)).toBe(CONFIDENTIAL_TXID);
  expect(txids, describe('block txids must include the transaction', res)).toContain(tx.txid);
  expect(tx.vin.some((input) => input.is_coinbase), describe('an ordinary spend has no coinbase input', res)).toBe(false);
});

test('liquid outputs: explicit and confidential forms are both present and distinct', async ({ api }) => {
  const res = await api.getStable(`/tx/${CONFIDENTIAL_TXID}`);
  // The schema already rejects an output with both forms, or neither, and checks commitment format.
  const tx = expectJson(res, txSchema);

  const confidential = tx.vout.filter((o) => o.valuecommitment !== undefined && o.assetcommitment !== undefined);
  const explicit = tx.vout.filter((o) => o.value !== undefined && o.asset !== undefined);
  // Guards against the checks below passing on empty lists.
  expect(confidential.length, describe('confidential outputs', res)).toBeGreaterThan(0);
  expect(explicit.length, describe('explicit outputs', res)).toBeGreaterThan(0);

  for (const output of confidential) {
    // Hidden means absent: not 0, not null.
    expect(output, describe('a hidden amount must not be reported', res)).not.toHaveProperty('value');
    expect(output, describe('a hidden asset must not be reported', res)).not.toHaveProperty('asset');
  }

  // Fees are always explicit on Liquid, which gives an independent check on a visible amount.
  const fees = tx.vout.filter((o) => o.scriptpubkey_type === 'fee');
  expect(fees, describe('exactly one fee output', res)).toHaveLength(1);
  expect(fees[0], describe('fee output vs tx.fee', res)).toMatchObject({ value: tx.fee, asset: LBTC_ASSET_ID });
  expect(tx.fee, describe('fee is a real amount', res)).toBeGreaterThan(0);
});

test('confirmation: status agrees with the historical block', async ({ api }) => {
  const res = await api.getStable(`/tx/${CONFIDENTIAL_TXID}/status`);

  const status = expectJson(res, statusSchema);
  expect(status, describe('confirmed in the historical block', res)).toMatchObject({
    confirmed: true,
    block_hash: BLOCK.hash,
    block_height: BLOCK.height,
  });
});
