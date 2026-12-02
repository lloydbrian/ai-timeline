/**
 * Token drift check (ADR-005, D20): compares this repository's copy of the
 * family tokens (--lbt-*, both themes) with the showcase's published token file.
 *
 * While packages/tokens/drift.json says "enabled": false, the live comparison is
 * UNMEASURED: it prints that and exits 0, and never reports a pass. Tests and
 * fixtures use --upstream FILE to compare against a local file instead.
 * Once enabled (a new ADR), it fetches drift.json's "url" over https, checks the
 * file's SHA-256 against drift.json's "sha256", then compares names and values.
 *
 * Read-only: it writes nothing.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { readTokens, withPrefix } from '../../src/lib/tokens.ts';
import { readCapped, TooLarge } from '../../scripts/lib/read-capped.ts';

/** The published token file is small; anything larger is refused, never parsed. */
const MAX_BYTES = 256 * 1024;

const USAGE = `Usage: node packages/tokens/check-drift.mjs [--config FILE] [--local FILE] [--upstream FILE] [--help]

  --config FILE    the switch and source (default packages/tokens/drift.json)
  --local FILE     this repository's tokens (default packages/tokens/tokens.css)
  --upstream FILE  compare with this local file instead of the published one (tests)

Exit: 0 no drift, or UNMEASURED while the check is off; 1 drift found; 2 bad input or the source could not be read.`;

function fail(message, code = 2) {
  process.stderr.write(message + '\n');
  process.exit(code);
}

let values;
try {
  ({ values } = parseArgs({
    options: { config: { type: 'string' }, local: { type: 'string' }, upstream: { type: 'string' }, help: { type: 'boolean' } },
    strict: true,
  }));
} catch (error) {
  fail(`${error.message}\n\n${USAGE}`);
}
if (values.help) {
  process.stdout.write(USAGE + '\n');
  process.exit(0);
}

const configPath = values.config ?? 'packages/tokens/drift.json';
const localPath = values.local ?? 'packages/tokens/tokens.css';
let config;
try {
  config = JSON.parse(readFileSync(configPath, 'utf8'));
} catch (error) {
  fail(`cannot read ${configPath}: ${error.message}`);
}

function readOrFail(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    return fail(`cannot read ${path}: ${error.code ?? error.message}`);
  }
}

let upstreamText;
let source;
if (values.upstream) {
  upstreamText = readOrFail(values.upstream);
  source = values.upstream;
} else if (config.enabled !== true) {
  process.stdout.write(`UNMEASURED  token drift: the check is off (${configPath}: enabled is false). ${config.why ?? ''}\n`);
  process.exit(0);
} else {
  if (typeof config.url !== 'string' || !config.url.startsWith('https://')) fail(`${configPath}: "url" must be an https URL`);
  if (!/^[0-9a-f]{64}$/.test(config.sha256 ?? '')) fail(`${configPath}: "sha256" must be a SHA-256`);
  let bytes;
  try {
    const response = await fetch(config.url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
    if (!response.ok) fail(`fetching ${config.url} gave HTTP ${response.status}`);
    if (Number(response.headers.get('content-length') ?? 0) > MAX_BYTES) fail(`${config.url} is larger than ${MAX_BYTES} bytes`);
    bytes = await readCapped(response.body, MAX_BYTES);
  } catch (error) {
    if (error instanceof TooLarge) fail(`${config.url} is larger than ${MAX_BYTES} bytes`);
    fail(`fetching ${config.url} failed: ${error.message}`);
  }
  if (bytes.length > MAX_BYTES) fail(`${config.url} is larger than ${MAX_BYTES} bytes`);
  // The pin is over the bytes as published, before any decoding.
  const sha = createHash('sha256').update(bytes).digest('hex');
  if (sha !== config.sha256) fail(`DRIFT  the published token file changed: sha256 ${sha}, drift.json pins ${config.sha256}`, 1);
  try {
    upstreamText = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    fail(`${config.url} is not valid UTF-8`);
  }
  source = config.url;
}

const local = withPrefix(readTokens(readOrFail(localPath)), '--lbt-');
const upstream = withPrefix(readTokens(upstreamText), '--lbt-');
const problems = [];
for (const theme of ['light', 'dark']) {
  const names = new Set([...local[theme].keys(), ...upstream[theme].keys()]);
  for (const name of [...names].sort()) {
    const mine = local[theme].get(name);
    const theirs = upstream[theme].get(name);
    if (mine === undefined) problems.push(`${theme} ${name}: missing here (upstream ${theirs})`);
    else if (theirs === undefined) problems.push(`${theme} ${name}: not in the upstream file (here ${mine})`);
    else if (mine.toUpperCase() !== theirs.toUpperCase()) problems.push(`${theme} ${name}: here ${mine}, upstream ${theirs}`);
  }
}
if (problems.length > 0) {
  process.stdout.write(`DRIFT  ${problems.length} token difference(s) with ${source}:\n${problems.map((p) => '  ' + p).join('\n')}\n`);
  process.exit(1);
}
const count = local.light.size + local.dark.size;
process.stdout.write(`PASS  token drift: ${count} values equal ${source}\n`);
