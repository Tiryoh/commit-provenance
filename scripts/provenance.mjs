import { validateCommitMessage } from './check-commit-provenance.mjs';

// Never echo arbitrary message text (including workflow commands) to CI.
function collect(message, label, errors, footerOnly = false) {
  for (const error of validateCommitMessage(message)) {
    const kind = error.message.startsWith('duplicate') ? 'duplicate' : 'invalid';
    errors.push(`${label}:${error.line}: ${kind} Assisted-by`);
  }
  const lines = message.split(/\r?\n/u);
  let start = lines.length;
  while (start && !lines[start - 1].trim()) start--;
  while (start && /^[A-Za-z0-9-]+: .+/u.test(lines[start - 1])) start--;
  const separated = start === 0 || !lines[start - 1].trim();
  const result = new Set();
  for (const [i, line] of lines.entries()) {
    if (!line.startsWith('Assisted-by:')) continue;
    if (footerOnly && (i < start || !separated)) {
      errors.push(`${label}:${i + 1}: expected Assisted-by in final trailer block`);
    } else {
      result.add(line);
    }
  }
  return result;
}

function requireLines(required, actual, target, errors) {
  for (const line of required) {
    if (!actual.has(line)) errors.push(`${target} missing ${line}`);
  }
}

export function check({ body, commits = [], mergedMessage, warnDisclosure = false }) {
  const errors = [];
  const warnings = [];
  const required = new Set();
  for (const [i, message] of commits.entries()) {
    for (const line of collect(message, `commit ${i + 1}`, errors)) required.add(line);
  }
  const declared = collect(body, 'PR', errors, true);
  const merged = mergedMessage === undefined ? null : collect(mergedMessage, 'merged commit', errors, true);
  // Only validated lines may appear in diagnostics.
  if (!errors.length) {
    requireLines(required, declared, 'PR', errors);
    if (merged) requireLines(declared, merged, 'merged commit', errors);
  }
  if (warnDisclosure) {
    const section = body.replace(/<!--[\s\S]*?-->/gu, '').split(/^#+[ \t]+AI Disclosure[ \t]*\r?$/imu)[1];
    const text = section?.split(/^#+[ \t]/mu)[0].trim() ?? '';
    const box = /^- \[([ x])\] I used AI tools to help create this PR[ \t]*\r?$/imu.exec(text);
    const answer = box ? (box[1] === ' ' ? 'no' : 'yes') : /^(yes|no)\b/iu.exec(text)?.[1];
    if (answer && (answer.toLowerCase() === 'yes') !== (declared.size > 0)) {
      warnings.push('AI Disclosure disagrees with PR Assisted-by lines');
    }
  }
  return { errors: [...new Set(errors)], warnings, required: [...required] };
}

export function report(result) {
  for (const warning of result.warnings) console.warn(`::warning::${warning}`);
  for (const error of result.errors) console.error(`provenance: ${error}`);
  if (result.errors.length) process.exitCode = 1;
  else console.log('PR provenance check passed.');
}