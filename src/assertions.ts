import { expect } from '@playwright/test';
import { z } from 'zod';
import type { ApiResponse } from './client.ts';

/** Context added to every assertion, so a failure can be read without re-running it. */
export function describe(what: string, res: ApiResponse): string {
  const body = res.body.length > 600 ? `${res.body.slice(0, 600)}... [${res.body.length} chars]` : res.body;
  return [
    what,
    `  GET ${res.url}`,
    `  status ${res.status}, content-type ${res.headers['content-type'] ?? '(none)'}, ${res.receivedAt}`,
    `  body: ${body}`,
  ].join('\n');
}

export function expectResponse(
  res: ApiResponse,
  status: number,
  mediaType: 'application/json' | 'text/plain',
  /** Pass expect.soft to record a failure and carry on, e.g. between independent cases. */
  check: typeof expect.soft = expect,
): void {
  check(res.status, describe(`expected HTTP ${status}`, res)).toBe(status);
  const actual = res.headers['content-type']?.split(';')[0]?.trim().toLowerCase();
  check(actual, describe(`expected ${mediaType}`, res)).toBe(mediaType);
}

/** Checks status and content type, then parses and validates the JSON body at runtime. */
export function expectJson<T extends z.ZodType>(res: ApiResponse, schema: T): z.infer<T> {
  expectResponse(res, 200, 'application/json');
  let json: unknown;
  try {
    json = JSON.parse(res.body);
  } catch (error) {
    throw new Error(describe(`body is not valid JSON: ${String(error)}`, res));
  }
  const result = schema.safeParse(json);
  if (!result.success) {
    throw new Error(describe(`body does not match the expected shape:\n${z.prettifyError(result.error)}`, res));
  }
  return result.data;
}
