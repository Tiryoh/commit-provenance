#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const TRAILER_KEY = 'Assisted-by';
export const TRAILER_FORMAT =
  'Assisted-by: harness=<harness-id>/<version> model=<provider>/<model-id>';

const FIELD_PATTERN = /^([a-z][a-z0-9-]*)=(\S+)$/u;
const KEY_LIKE_PATTERN = /^(assisted[-\s]?by)\s*:/iu;
const HARNESS_ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;
const VERSION_PATTERN =
  /^(?:unknown|v?[0-9]+(?:\.[0-9]+)*(?:[-+][0-9A-Za-z.-]+)?)$/u;
const MODEL_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._+/:#@-]*$/u;
const REQUIRED_FIELDS = ['harness', 'model'];
const ALLOWED_FIELDS = new Set(REQUIRED_FIELDS);

function isRecord(value) {
  return typeof value === 'object' && value !== null;
}

function validateId(value, label, errors) {
  if (!HARNESS_ID_PATTERN.test(value)) {
    errors.push(`${label} "${value}" must be lowercase kebab-case`);
  }
}

function parseHarness(value, errors) {
  const parts = value.split('/');
  if (parts.length !== 2) {
    errors.push('"harness" must be written as <harness-id>/<version>');
    return null;
  }
  const [id, version] = parts;
  validateId(id, 'harness-id', errors);
  if (!VERSION_PATTERN.test(version)) {
    errors.push(
      `harness version "${version}" must be a numeric version or "unknown"`,
    );
  }
  return { id, version };
}

function parseModel(value, errors) {
  const separator = value.indexOf('/');
  if (separator <= 0 || separator === value.length - 1) {
    errors.push('"model" must be written as <provider>/<model-id>');
    return null;
  }
  const provider = value.slice(0, separator);
  const id = value.slice(separator + 1);
  validateId(provider, 'provider', errors);
  if (!MODEL_ID_PATTERN.test(id)) {
    errors.push(
      `model-id "${id}" must start with an alphanumeric character and use only alphanumerics or / . : + # @ - _`,
    );
  }
  return { provider, id };
}

/**
 * Validates one `Assisted-by:` line, including the key.
 * Returns collected messages instead of throwing so that callers can add
 * line numbers and continue scanning the rest of the message.
 */
export function parseAssistedByLine(line) {
  const errors = [];
  const keyMatch = KEY_LIKE_PATTERN.exec(line);
  if (keyMatch === null || !line.startsWith(`${TRAILER_KEY}:`)) {
    return {
      errors: [`write the key exactly as "${TRAILER_KEY}:"`],
      provenance: null,
    };
  }

  const rawValue = line.slice(TRAILER_KEY.length + 1);
  const value = rawValue.trimEnd();
  if (value !== rawValue) {
    errors.push('the value must not end with whitespace');
  }
  if (!value.startsWith(' ') || value.startsWith('  ')) {
    errors.push(
      `"${TRAILER_KEY}:" must be followed by exactly one space and the fields`,
    );
  }

  const body = value.trim();
  if (body === '') {
    errors.push(`the value is empty; expected "${TRAILER_FORMAT}"`);
    return { errors, provenance: null };
  }
  if (/ {2,}/u.test(body)) {
    errors.push('fields must be separated by a single space');
  }

  const fields = new Map();
  const keys = [];
  for (const token of body.split(/ +/u)) {
    const match = FIELD_PATTERN.exec(token);
    if (match === null) {
      errors.push(`field "${token}" must be written as <key>=<value>`);
      continue;
    }
    const [, key, fieldValue] = match;
    if (!ALLOWED_FIELDS.has(key)) {
      errors.push(`unknown field "${key}"`);
      continue;
    }
    if (fields.has(key)) {
      errors.push(`field "${key}" is repeated`);
      continue;
    }
    fields.set(key, fieldValue);
    keys.push(key);
  }

  for (const key of REQUIRED_FIELDS) {
    if (!fields.has(key)) errors.push(`field "${key}" is required`);
  }
  if (keys.length > 0 && keys[0] !== 'harness') {
    errors.push('"harness" must be the first field');
  }
  if (keys.length > 1 && keys[1] !== 'model') {
    errors.push('"model" must be the second field');
  }

  const harnessValue = fields.get('harness');
  const modelValue = fields.get('model');
  const harness =
    harnessValue === undefined ? null : parseHarness(harnessValue, errors);
  const model =
    modelValue === undefined ? null : parseModel(modelValue, errors);

  if (errors.length > 0 || harness === null || model === null) {
    return { errors, provenance: null };
  }
  return { errors, provenance: { harness, model } };
}

/**
 * Validates every provenance trailer in a commit message.
 * Trailers must start at the beginning of a line, matching how git parses
 * trailer blocks. Comment lines from commit templates are ignored.
 */
export function validateCommitMessage(message) {
  const errors = [];
  const seen = new Set();
  for (const [index, rawLine] of message.split('\n').entries()) {
    const line = rawLine.replace(/\r$/u, '');
    if (line.startsWith('#')) continue;
    if (KEY_LIKE_PATTERN.exec(line) === null) continue;

    const lineNumber = index + 1;
    const result = parseAssistedByLine(line);
    for (const message of result.errors) {
      errors.push({ line: lineNumber, message });
    }
    if (result.provenance === null) continue;

    const normalized = line.slice(TRAILER_KEY.length + 1).trim();
    if (seen.has(normalized)) {
      errors.push({
        line: lineNumber,
        message: 'duplicate of an earlier Assisted-by line',
      });
      continue;
    }
    seen.add(normalized);
  }
  return errors;
}

export function readCommits(range) {
  const output = execFileSync(
    'git',
    ['log', '--format=%x00%H%n%B', '--no-color', range],
    { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 },
  );
  return output
    .split('\0')
    .slice(1)
    .map((record) => record.replace(/\n+$/u, ''))
    .filter((record) => record !== '')
    .map((record) => {
      const newline = record.indexOf('\n');
      if (newline === -1) return { hash: record, message: '' };
      return {
        hash: record.slice(0, newline),
        message: record.slice(newline + 1),
      };
    });
}

function printUsage() {
  console.error(
    [
      'Usage:',
      '  node scripts/check-commit-provenance.mjs --message <path>',
      '  node scripts/check-commit-provenance.mjs [--range <rev-range>]',
      '',
      `Format: ${TRAILER_FORMAT}`,
      'See commit-provenance.md for the full rule.',
    ].join('\n'),
  );
}

function parseArguments(argv) {
  const options = { messagePath: undefined, range: 'HEAD^!' };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--help' || argument === '-h') return null;
    if (argument === '--message' || argument === '--range') {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith('-')) {
        console.error(`${argument} requires a value`);
        return null;
      }
      index += 1;
      if (argument === '--message') options.messagePath = value;
      else options.range = value;
      continue;
    }
    console.error(`Unknown argument: ${argument}`);
    return null;
  }
  return options;
}

function gitErrorDetail(error) {
  if (isRecord(error) && typeof error.stderr === 'string') {
    const detail = error.stderr.trim();
    if (detail !== '') return detail;
  }
  return error instanceof Error ? error.message : String(error);
}

async function main(argv) {
  const options = parseArguments(argv);
  if (options === null) {
    printUsage();
    process.exitCode = 2;
    return;
  }

  let targets;
  try {
    if (options.messagePath !== undefined) {
      targets = [
        {
          label: options.messagePath,
          message: await readFile(options.messagePath, 'utf8'),
        },
      ];
    } else {
      targets = readCommits(options.range).map((commit) => ({
        label: `commit ${commit.hash.slice(0, 7)}`,
        message: commit.message,
      }));
    }
  } catch (error) {
    console.error(`commit-provenance: ${gitErrorDetail(error)}`);
    process.exitCode = 2;
    return;
  }

  let failures = 0;
  for (const target of targets) {
    for (const error of validateCommitMessage(target.message)) {
      console.error(`${target.label}:${error.line}: ${error.message}`);
      failures += 1;
    }
  }

  if (failures > 0) {
    console.error(
      `\n${failures} provenance error(s). See commit-provenance.md.`,
    );
    process.exitCode = 1;
    return;
  }
  console.log(
    `Checked ${targets.length} commit message(s); no Assisted-by problems.`,
  );
}

if (
  process.argv[1] !== undefined &&
  // npm/prek install the bin as a symlink, so compare the resolved real path.
  import.meta.url === pathToFileURL(realpathSync(resolve(process.argv[1]))).href
) {
  await main(process.argv.slice(2));
}
