/** Liquid mainnet, supplied by the assessment. Immutable. */
export const BLOCK = {
  height: 3000009,
  hash: '641d48c6cb93500d1773a8ceb9bdf6766aa921a43b30e77cacd01bf3cde97e78',
  txCount: 3,
} as const;

export const CONFIDENTIAL_TXID = '5ce71ca4d9d674cd27e33fda434914fc84f8390ae79c578989b3e6b95f7c94b7';

/** L-BTC, the asset that Liquid fees are paid in. */
export const LBTC_ASSET_ID = '6f0279e9ed041c3d710a9f57d0c02928416460c4b722ae3457a11eec381c526d';

/**
 * Well-formed (64 hex) but not found. Block hashes and txids are SHA-256d digests and asset IDs are
 * SHA-256-derived, so a real one equal to 1 is not a practical possibility. All-zero is avoided
 * because it has a meaning on chain: it is the null previous txid of a coinbase input.
 */
export const UNKNOWN_ID = '1'.padStart(64, '0');

/** A valid number, but around 1,900 years away at one Liquid block per minute. */
export const UNREACHED_HEIGHT = 999_999_999;
