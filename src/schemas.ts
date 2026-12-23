import { z } from 'zod';

// Schemas are loose (unknown fields allowed): the API may add fields without breaking consumers.

export const HEX_64 = /^[0-9a-f]{64}$/;
const id = z.string().regex(HEX_64, 'expected 64 lowercase hex characters');
const count = z.number().int().nonnegative();

// 33-byte commitments. The prefix encodes the curve point's parity, and differs by kind.
const valueCommitment = z.string().regex(/^0[89][0-9a-f]{64}$/, 'expected a 33-byte value commitment (08/09)');
const assetCommitment = z.string().regex(/^0[ab][0-9a-f]{64}$/, 'expected a 33-byte asset commitment (0a/0b)');

/** Mining fields (nonce, bits, difficulty) and proof/ext are deliberately not required. */
export const blockSchema = z.looseObject({
  id,
  height: count,
  version: z.number().int(),
  timestamp: count,
  mediantime: count,
  tx_count: z.number().int().positive(),
  size: z.number().int().positive(),
  weight: z.number().int().positive(),
  merkle_root: id,
  previousblockhash: id,
});

export const txidsSchema = z.array(id).min(1);

/**
 * Amount and asset are each either explicit or committed, never both and never neither.
 * A missing `value` therefore has to come with a commitment and can't be mistaken for zero.
 */
export const outputSchema = z
  .looseObject({
    scriptpubkey: z.string().regex(/^([0-9a-f]{2})*$/),
    scriptpubkey_type: z.string().min(1),
    value: count.optional(),
    valuecommitment: valueCommitment.optional(),
    asset: id.optional(),
    assetcommitment: assetCommitment.optional(),
  })
  .refine((o) => (o.value === undefined) !== (o.valuecommitment === undefined), {
    error: 'expected exactly one of value / valuecommitment',
  })
  .refine((o) => (o.asset === undefined) !== (o.assetcommitment === undefined), {
    error: 'expected exactly one of asset / assetcommitment',
  });

export const inputSchema = z.looseObject({
  txid: id,
  vout: count,
  sequence: count,
  is_coinbase: z.boolean(),
  is_pegin: z.boolean(),
  prevout: outputSchema.nullable(),
});

export const statusSchema = z.discriminatedUnion('confirmed', [
  z.looseObject({ confirmed: z.literal(true), block_height: count, block_hash: id }),
  z.looseObject({ confirmed: z.literal(false), block_height: z.null().optional(), block_hash: z.null().optional() }),
]);

export const txSchema = z.looseObject({
  txid: id,
  version: z.number().int(),
  locktime: count,
  size: z.number().int().positive(),
  weight: z.number().int().positive(),
  fee: count,
  vin: z.array(inputSchema).min(1),
  vout: z.array(outputSchema).min(1),
  status: statusSchema,
});
