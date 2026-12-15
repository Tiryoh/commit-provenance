import { check } from './provenance.mjs';

function ensure(ok, message) {
  if (!ok) throw Object.assign(new Error(message), { name: 'InputError' });
}

function isSha(value) {
  return typeof value === 'string' && /^[0-9a-f]{40}$/u.test(value);
}

async function listMessages(get, number, pr) {
  const count = pr.commits;
  ensure(Number.isSafeInteger(count) && count > 0, 'Missing PR commit count');
  ensure(count <= 250, 'PR exceeds the GitHub REST limit of 250 commits; check locally');
  const messages = new Map();
  for (let page = 1; messages.size < count; page++) {
    const rows = await get(`pulls/${number}/commits?per_page=100&page=${page}`);
    ensure(Array.isArray(rows) && rows.length === Math.min(100, count - messages.size),
      'Incomplete or changed PR commit list');
    for (const row of rows) {
      ensure(isSha(row?.sha) && !messages.has(row.sha) && typeof row.commit?.message === 'string',
        'Invalid or repeated PR commit');
      messages.set(row.sha, row.commit.message);
    }
  }
  ensure([...messages.keys()].at(-1) === pr.head?.sha, 'PR head changed; rerun for the latest event');
  return [...messages.values()];
}

export async function checkEvent({ action, number, pull_request: pr }, get, warnDisclosure) {
  ensure(Number.isSafeInteger(number) && number > 0 && pr && typeof pr.merged === 'boolean',
    'Expected a pull request event');
  if (action === 'closed' && !pr.merged) return null;
  ensure(typeof pr.body === 'string' || pr.body === null, 'Missing PR body');
  const body = pr.body ?? '';
  if (action === 'closed') {
    // Use the event snapshot, not an editable PR or the current base tip.
    const sha = pr.merge_commit_sha;
    ensure(isSha(sha), 'Missing merge commit SHA');
    const commit = await get(`git/commits/${sha}`);
    ensure(commit?.sha === sha && typeof commit.message === 'string', 'Invalid merge commit response');
    return check({ body, mergedMessage: commit.message, warnDisclosure });
  }
  const commits = await listMessages(get, number, pr);
  return check({ body, commits, warnDisclosure });
}
