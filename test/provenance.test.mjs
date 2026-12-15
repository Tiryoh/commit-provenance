import test from 'node:test';
import assert from 'node:assert/strict';
import { check } from '../scripts/provenance.mjs';

const a = 'Assisted-by: harness=agent/1 model=provider/A';
const b = a.replace('/A', '/a');

test('exact union across all commits, including unassisted ones', () => {
  const commits = [a, 'human', `${a}\n${b}`];
  const result = check({ commits, body: `PR\r\n\r\n${b}\r\n${a}\r\n` });
  assert.deepEqual(result.required, [a, b]);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(check({ commits, body: a }).errors, [`PR missing ${b}`]);
  assert.deepEqual(check({ commits: ['human'], body: '' }).errors, []);
});

test('reject invalid, repeated and misplaced lines', () => {
  for (const body of [a + ' ', a.toLowerCase(), `${a}\n${a}`, `${a}\n\ntext`, `text\n${a}`]) {
    assert.ok(check({ body }).errors.length);
  }
  assert.ok(check({ commits: ['Assisted-by: bad'], body: '' }).errors.length);
});

test('preserve PR-only additions through squash alongside other trailers', () => {
  const body = `${a}\n${b}`;
  const commits = [a];
  const mergedMessage = `subject\n\n${body}\nCo-authored-by: Example`;
  assert.deepEqual(check({ commits, body, mergedMessage }).errors, []);
  assert.deepEqual(check({ body, mergedMessage: a }).errors, [`merged commit missing ${b}`]);
  assert.ok(check({ body, mergedMessage: `${body}\n\ntext` }).errors.length);
});

test('recognizes the boilerplate checkbox, not the human review checkbox', () => {
  const body = '## AI Disclosure\n<!-- instructions -->\n- [ ] I used AI tools to help create this PR\n- [x] A human has reviewed all changes in this PR';
  const warnings = text => check({ body: text, warnDisclosure: true }).warnings.length;
  assert.equal(warnings(body), 0);
  assert.equal(warnings(`${body}\n\n${a}`), 1);
  assert.equal(warnings(body.replace('[ ]', '[x]')), 1);
  assert.equal(warnings(`${body.replace('[ ]', '[x]')}\n\n${a}`), 0);
});

test('disclosure mismatches only warn when enabled', () => {
  for (const body of ['## AI Disclosure\nYes', `## AI Disclosure\nNo\n\n${a}`]) {
    assert.deepEqual(check({ body }).warnings, []);
    const result = check({ body, warnDisclosure: true });
    assert.equal(result.warnings.length, 1);
    assert.deepEqual(result.errors, []);
  }
});