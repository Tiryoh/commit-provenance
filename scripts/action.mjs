import { readFile } from 'node:fs/promises';
import { checkEvent } from './github.mjs';
import { report } from './provenance.mjs';

const env = process.env;
async function get(path) {
  if (!env.INPUT_TOKEN) throw new Error('Missing token');
  const response = await fetch(`${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}/${path}`, {
    headers: {
      Authorization: `Bearer ${env.INPUT_TOKEN}`,
      Accept: 'application/vnd.github+json',
    },
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    console.error(`GitHub API status ${response.status}`);
    throw new Error('Request failed');
  }
  return response.json();
}

try {
  const event = JSON.parse(await readFile(env.GITHUB_EVENT_PATH, 'utf8'));
  const result = await checkEvent(event, get, env['INPUT_WARN-DISCLOSURE'] === 'true');
  if (result) report(result);
  else console.log('Closed without merging; nothing to verify.');
} catch (error) {
  // JSON and network errors can contain untrusted data.
  console.error(error.name === 'InputError' ? error.message : 'Unable to read PR event or GitHub API response.');
  process.exitCode = 2;
}
