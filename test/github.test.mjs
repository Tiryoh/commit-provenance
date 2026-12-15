import test from 'node:test';
import assert from 'node:assert/strict';
import { checkEvent } from '../scripts/github.mjs';

const line = 'Assisted-by: harness=agent/1 model=p/M';
const sha = i => i.toString(16).padStart(40, '0');
const row = i => ({ sha: sha(i), commit: { message: i === 250 ? line : '' } });
const event = commits => ({ action: 'edited', number: 5, pull_request: {
  body: null, commits, head: { sha: sha(commits) }, merged: false,
} });

test('uses all three pages up to the REST limit', async () => {
  const rows = Array.from({ length: 250 }, (_, i) => row(i + 1));
  let page = 0;
  const result = await checkEvent(event(250), async path => {
    assert.equal(path, `pulls/5/commits?per_page=100&page=${++page}`);
    return rows.splice(0, 100);
  });
  assert.deepEqual(result.errors, [`PR missing ${line}`]);
});

test('fail closed on oversized, partial, repeated, stale or failed reads', async () => {
  await assert.rejects(checkEvent(event(251), assert.fail), /250/);
  for (const rows of [[], [row(1)], [row(1), row(1)], [row(1), row(3)], [{}, {}]]) {
    await assert.rejects(checkEvent(event(2), async () => rows));
  }
  await assert.rejects(checkEvent(event(1), async () => { throw new Error('403'); }), /403/);
});

test('check the actual merge SHA against the closed event, skip unmerged PRs', async () => {
  const e = event(1);
  e.action = 'closed';
  assert.equal(await checkEvent(e, assert.fail), null);
  Object.assign(e.pull_request, { merged: true, merge_commit_sha: sha(7), body: line });
  const result = await checkEvent(e, async path => {
    assert.equal(path, `git/commits/${sha(7)}`);
    return { sha: sha(7), message: 'squashed' };
  });
  assert.deepEqual(result.errors, [`merged commit missing ${line}`]);
  await assert.rejects(checkEvent(e, async () => row(1)), /Invalid merge/);
});

test('untrusted content never enters API paths or diagnostics', async () => {
  const e = event(1);
  e.pull_request.body = '$(false)\n::error::payload\n\nAssisted-by: bad=payload';
  const result = await checkEvent(e, async path => {
    assert.equal(path, 'pulls/5/commits?per_page=100&page=1');
    return [row(1)];
  });
  assert.deepEqual(result.errors, ['PR:4: invalid Assisted-by']);
});
