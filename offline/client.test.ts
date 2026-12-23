// Self-checks of the framework itself against a local stub. These are NOT API results.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { LiquidApi, RateLimitedError, ServiceUnavailableError } from '../src/client.ts';
import { outputSchema } from '../src/schemas.ts';

async function stub(t: TestContext, respond: (res: ServerResponse, hit: number) => void) {
  let hits = 0;
  const server = createServer((_req, res) => respond(res, ++hits));
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const options = {
    baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    timeoutMs: 200,
    retries: 2,
    backoffMs: 1,
    rateLimitMarker: join(mkdtempSync(join(tmpdir(), 'liquid-')), 'marker.txt'),
  };
  return { options, api: new LiquidApi(options), hits: () => hits };
}

test('a transient 503 is retried', async (t) => {
  const s = await stub(t, (res, hit) => res.writeHead(hit < 3 ? 503 : 200).end('ok'));
  assert.equal((await s.api.get('/x')).attempts, 3);
});

test('a persistent outage or timeout is a service failure', async (t) => {
  const down = await stub(t, (res) => res.writeHead(503).end());
  await assert.rejects(down.api.get('/x'), ServiceUnavailableError);
  assert.equal(down.hits(), 3);
  const hung = await stub(t, () => {});
  await assert.rejects(hung.api.get('/x'), ServiceUnavailableError);
});

test('400, 404 and 500 are returned once, for the test to judge', async (t) => {
  for (const status of [400, 404, 500]) {
    const s = await stub(t, (res) => res.writeHead(status).end());
    assert.equal((await s.api.get('/x')).status, status);
    assert.equal(s.hits(), 1);
  }
});

test('429 is not retried and stops every later request, even from a new worker', async (t) => {
  const s = await stub(t, (res) => res.writeHead(429, { 'retry-after': '60' }).end());
  await assert.rejects(s.api.get('/x'), /Retry-After: 60/);
  await assert.rejects(new LiquidApi(s.options).get('/y'), RateLimitedError);
  assert.equal(s.hits(), 1);
});

test('getStable reuses a 200 but not an error', async (t) => {
  const s = await stub(t, (res, hit) => res.writeHead(hit === 1 ? 404 : 200).end());
  for (let i = 0; i < 3; i++) await s.api.getStable('/x');
  assert.equal(s.hits(), 2);
});

test('an output must be explicit or confidential, never both or neither', () => {
  const base = { scriptpubkey: '', scriptpubkey_type: 'fee' };
  const asset = 'a'.repeat(64);
  const valuecommitment = `08${asset}`;
  const ok = (extra: object) => outputSchema.safeParse({ ...base, ...extra }).success;
  assert.equal(ok({ asset, value: 0 }), true);
  assert.equal(ok({ asset, valuecommitment }), true);
  assert.equal(ok({ asset }), false, 'missing amount must not pass as zero');
  assert.equal(ok({ asset, value: 0, valuecommitment }), false);
  assert.equal(ok({ asset, valuecommitment: `02${asset}` }), false);
});
