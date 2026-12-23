function intFromEnv(name: string, fallback: number, min: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min) {
    throw new Error(`${name} must be an integer >= ${min}, got "${raw}"`);
  }
  return value;
}

export const config = {
  baseUrl: (process.env.LIQUID_API_BASE_URL || 'https://blockstream.info/liquid/api').replace(/\/+$/, ''),
  /** Per attempt, covering headers and body. */
  timeoutMs: intFromEnv('LIQUID_API_TIMEOUT_MS', 15_000, 1),
  /** Extra attempts after a network error, timeout or 502/503/504. */
  retries: intFromEnv('LIQUID_API_RETRIES', 2, 0),
};
