/** The token drift check (ADR-005): off until the showcase publishes; fails on any difference. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { readCapped, TooLarge } from '../../scripts/lib/read-capped.ts';

const F = 'tests/fixtures/drift';
function drift(...args: string[]) {
  const r = spawnSync(process.execPath, ['packages/tokens/check-drift.mjs', ...args], { encoding: 'utf8' });
  return { code: r.status, out: (r.stdout ?? '') + (r.stderr ?? '') };
}

test('TOK-3 off: while drift.json says enabled false, the check reports UNMEASURED and never PASS (5.7)', () => {
  const config = JSON.parse(readFileSync('packages/tokens/drift.json', 'utf8')) as { enabled: boolean };
  assert.equal(config.enabled, false);
  const r = drift();
  assert.equal(r.code, 0);
  assert.match(r.out, /^UNMEASURED/);
  assert.doesNotMatch(r.out, /PASS/);
});

test('TOK-3 same: an identical upstream file passes', () => {
  const r = drift('--upstream', `${F}/upstream-same.css`);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^PASS {2}token drift: 42 values/);
});

test('TOK-3 changed: one changed value fails and names the token (5.7)', () => {
  const r = drift('--upstream', `${F}/upstream-changed.css`);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /dark --lbt-accent: here #7FD8DE, upstream #7FD8DF/);
});

test('TOK-3 missing: a token missing upstream fails', () => {
  const r = drift('--upstream', `${F}/upstream-missing.css`);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /--lbt-hair: not in the upstream file/);
});

test('TOK-3 refuses: a non-https source and an unknown option exit 2', () => {
  assert.equal(drift('--config', `${F}/enabled-bad-url.json`).code, 2);
  assert.equal(drift('--bogus').code, 2);
  assert.equal(drift('--help').code, 0);
});

test('TOK-3 size: a body over the limit is refused as soon as it passes the limit, and the download is cancelled', async () => {
  let pulled = 0;
  let cancelled = false;
  const large = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulled += 1;
      if (pulled > 64) controller.close();
      else controller.enqueue(new Uint8Array(1024));
    },
    cancel() {
      cancelled = true;
    },
  });
  await assert.rejects(readCapped(large, 4096), TooLarge);
  assert.ok(pulled <= 6, `read ${pulled} KiB of a 64 KiB body with a 4 KiB limit`);
  assert.ok(cancelled, 'the rest of the download is cancelled');
  const small = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array([1, 2]));
      controller.enqueue(new Uint8Array([3]));
      controller.close();
    },
  });
  assert.deepEqual([...(await readCapped(small, 4096))], [1, 2, 3]);
});
