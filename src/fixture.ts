import { test as base } from '@playwright/test';
import { LiquidApi } from './client.ts';

/** One client per worker, so immutable lookups are fetched once. */
export const test = base.extend<object, { api: LiquidApi }>({
  api: [async ({}, use) => use(new LiquidApi()), { scope: 'worker' }],
});

export { expect } from '@playwright/test';
