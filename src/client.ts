import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { config } from './config.ts';

export interface ApiResponse {
  url: string;
  status: number;
  headers: Record<string, string>;
  body: string;
  receivedAt: string;
  attempts: number;
}

/** The service could not answer. Says nothing about whether its data is right. */
export class ServiceUnavailableError extends Error {
  override name = 'ServiceUnavailableError';
}

/** The service asked us to stop (HTTP 429). */
export class RateLimitedError extends Error {
  override name = 'RateLimitedError';
}

const TRANSIENT = new Set([502, 503, 504]);

export interface ClientOptions {
  baseUrl: string;
  timeoutMs: number;
  retries: number;
  backoffMs: number;
  /** Written on 429. A file, because Playwright starts a new worker process after a failed test. */
  rateLimitMarker: string;
}

export class LiquidApi {
  readonly #options: ClientOptions;
  readonly #stable = new Map<string, ApiResponse>();

  constructor(options: Partial<ClientOptions> = {}) {
    this.#options = {
      ...config,
      backoffMs: 1_000,
      // Playwright empties test-results/ at the start of each run, which resets this.
      rateLimitMarker: 'test-results/rate-limited.txt',
      ...options,
    };
  }

  /** GET with retries for transport failures only. Every other status is returned for the test to judge. */
  async get(path: string): Promise<ApiResponse> {
    const { baseUrl, timeoutMs, retries, backoffMs, rateLimitMarker } = this.#options;
    const url = baseUrl + path;

    if (existsSync(rateLimitMarker)) {
      throw new RateLimitedError(`GET ${url} not sent. ${readFileSync(rateLimitMarker, 'utf8')}`);
    }

    const failures: string[] = [];
    for (let attempt = 1; attempt <= retries + 1; attempt++) {
      if (attempt > 1) await sleep(backoffMs * 2 ** (attempt - 2));

      const receivedAt = new Date().toISOString();
      let response: ApiResponse;
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
        response = {
          url,
          status: res.status,
          headers: Object.fromEntries(res.headers),
          body: await res.text(),
          receivedAt,
          attempts: attempt,
        };
      } catch (error) {
        const cause = error instanceof Error && error.cause ? ` (${String(error.cause)})` : '';
        failures.push(`${receivedAt} attempt ${attempt}: ${String(error)}${cause}`);
        continue;
      }

      if (response.status === 429) {
        const message = `HTTP 429 from ${url} at ${receivedAt}; Retry-After: ${response.headers['retry-after'] ?? 'not given'}. Stopping all requests for this run.`;
        mkdirSync(dirname(rateLimitMarker), { recursive: true });
        writeFileSync(rateLimitMarker, message);
        throw new RateLimitedError(message);
      }
      if (!TRANSIENT.has(response.status)) return response;
      failures.push(`${receivedAt} attempt ${attempt}: HTTP ${response.status} ${response.body.slice(0, 200)}`);
    }

    throw new ServiceUnavailableError(
      `GET ${url} got no usable answer; the API data was NOT checked.\n${failures.join('\n')}`,
    );
  }

  /** For immutable historical data: one 200 response is reused by later tests in the same worker. */
  async getStable(path: string): Promise<ApiResponse> {
    const known = this.#stable.get(path);
    if (known) return known;
    const response = await this.get(path);
    if (response.status === 200) this.#stable.set(path, response);
    return response;
  }
}
