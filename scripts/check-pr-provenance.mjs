#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { readCommits } from './check-commit-provenance.mjs';
import { check, report } from './provenance.mjs';

try {
  const { values } = parseArgs({ options: {
    body: { type: 'string' },
    range: { type: 'string' },
    'merged-message': { type: 'string' },
    'warn-disclosure': { type: 'boolean' },
  } });
  const file = values['merged-message'];
  if (!values.body || (!values.range && !file) || values.range?.startsWith('-')) {
    throw new Error('Expected a body and a range or merged message');
  }
  const commits = values.range ? readCommits(values.range).map(c => c.message) : [];
  if (values.range && !commits.length) throw new Error('Empty commit range');
  report(check({
    body: await readFile(values.body, 'utf8'), commits,
    mergedMessage: file ? await readFile(file, 'utf8') : undefined,
    warnDisclosure: values['warn-disclosure'],
  }));
} catch (error) {
  console.error(error.message);
  console.error('Usage: check-pr-provenance --body FILE [--range BASE..HEAD] [--merged-message FILE] [--warn-disclosure]');
  process.exitCode = 2;
}