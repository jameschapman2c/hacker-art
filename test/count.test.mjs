import assert from 'node:assert/strict';
import { test } from 'node:test';
import { repoCount, waitUntilCounted } from '../lib/count.mjs';

const response = (entries) => ({
  data: { user: { contributionsCollection: { commitContributionsByRepository: entries.map(([name, n]) => ({ repository: { nameWithOwner: name }, contributions: { totalCount: n } })) } } },
});

test('repoCount reads the art repository, ignoring case, and 0 when GitHub has not counted it', () => {
  const r = response([['someone/code', 4], ['Someone/Art', 999]]);
  assert.equal(repoCount(r, 'someone/art'), 999);
  assert.equal(repoCount(response([['someone/code', 4]]), 'someone/art'), 0);
});

// A fake clock: each sleep moves time forward, and the count follows a script of polls.
function fake(counts) {
  let t = 0;
  const polls = [];
  return {
    count: () => counts[Math.min(polls.push(t) - 1, counts.length - 1)],
    sleep: (ms) => { t += ms; },
    now: () => t,
    polls,
  };
}

test('waitUntilCounted returns once GitHub reaches the expected count', () => {
  const f = fake([0, 500, 999, 1253]);
  const lines = [];
  const counted = waitUntilCounted({ ...f, expected: 1253, timeoutMs: 15 * 60000, intervalMs: 30000, log: (l) => lines.push(l) });
  assert.equal(counted, 1253);
  assert.deepEqual(f.polls, [0, 30000, 60000, 90000]);
  assert.equal(lines.at(-1), 'waiting   GitHub has counted 999 of 1253 art commits');
});

test('waitUntilCounted stops with exit 4 when GitHub stays short past the timeout', () => {
  const f = fake([999]);
  assert.throws(
    () => waitUntilCounted({ ...f, expected: 1253, timeoutMs: 15 * 60000, intervalMs: 30000 }),
    (error) => error.exitCode === 4 && /counted 999 of 1253 art commits after 15 minutes; nothing more pushed/.test(error.message),
  );
  assert.equal(f.polls.length, 31, 'polls every 30 seconds for 15 minutes, then once more at the deadline');
});

test('waitUntilCounted does not sleep when the count is already there', () => {
  const f = fake([10]);
  assert.equal(waitUntilCounted({ ...f, expected: 10, timeoutMs: 0, intervalMs: 30000 }), 10);
  assert.equal(f.polls.length, 1);
});
