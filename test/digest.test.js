import { test } from 'node:test';
import assert from 'node:assert/strict';
import { digestWindow } from '../server/lib/digest.js';

test('daily digest uses the complete previous day in IST', () => {
  process.env.TZ = 'UTC';

  const now = new Date('2026-12-23T03:30:00.000Z');
  const result = digestWindow(now);

  assert.equal(result.ymd, '2026-12-22');
  assert.equal(result.start.toISOString(), '2026-12-21T18:30:00.000Z');
  assert.equal(result.end.toISOString(), '2026-12-22T18:29:59.999Z');
});
