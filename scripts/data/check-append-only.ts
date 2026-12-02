/**
 * CC-4, ADR-003 and ADR-007: compares this tree with the base branch (read with
 * `git show`, read-only) or with a directory holding a base copy (tests):
 *
 * - data/connections.json, data/published-ids.json and the chain numbers in
 *   data/generated/chains.json are only appended to (src/lib/append-only.ts);
 * - the design-phase baselines in tests/fixtures/ are byte-for-byte the base's.
 *   Their hashes are pinned in tests/data/data.test.ts, but a pull request could
 *   change a fixture and its pinned hash together; this check compares them with
 *   main, which a pull request cannot change.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as z from 'zod';
import { cli, refuse } from '../lib/cli.ts';
import { FILES, loadChains, loadDataset, readText } from '../lib/repo.ts';
import { appendOnlyChains, appendOnlyConnections, appendOnlyIds } from '../../src/lib/append-only.ts';
import type { Violation } from '../../src/lib/evidence.ts';
import { ChainsFile, ConnectionsFile, PublishedIdsFile } from '../../src/lib/schema.ts';

const USAGE = `
Usage: node scripts/data/check-append-only.ts (--base-ref REF | --base-dir DIR) [--help]

  --base-ref REF  compare with the files at a git ref or commit, e.g. origin/main (read with git show)
  --base-dir DIR  compare with the files under DIR (for tests)

Checks that every connection, published id and chain number on the base is still
there, in the same place, meaning the same thing; that new ones are only added at
the end; and that the design-phase baselines (tests/fixtures/) are unchanged.
Read-only. A file the base does not have yet is not compared (N/A).

Exit: 0 append-only, or N/A; 1 a rule is broken, or a file here cannot be read;
      2 bad input (options, an unknown ref, or a base file that is not valid).
`;

/** The design-phase oracles: never edited after the import (tests/data/data.test.ts, FROZEN). */
const BASELINES = [FILES.seedEvidence, FILES.rejected, FILES.seedGraph, FILES.referenceChains];

const options = cli(USAGE, { 'base-ref': { type: 'string' }, 'base-dir': { type: 'string' } });
const ref = options['base-ref'];
const dir = options['base-dir'];
if ((ref === undefined) === (dir === undefined)) refuse('give exactly one of --base-ref and --base-dir');
if (ref !== undefined && !/^[A-Za-z0-9._/][A-Za-z0-9._/-]*$/.test(ref)) refuse(`"${ref}" is not a plain git ref`);
if (ref !== undefined) {
  const r = spawnSync('git', ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { encoding: 'utf8' });
  if (r.error) refuse(`git could not be run: ${r.error.message}`);
  if (r.status !== 0) refuse(`"${ref}" is not a commit in this repository (fetch it first)`);
}
if (dir !== undefined && !existsSync(dir)) refuse(`--base-dir "${dir}" does not exist`);

/** The base's text of a file, or null when the base does not have it. */
function readBaseText(path: string): string | null {
  if (dir !== undefined) {
    const full = join(dir, path);
    return existsSync(full) ? readFileSync(full, 'utf8') : null;
  }
  // Exit status, not git's (translated) messages, says whether the path exists.
  if (spawnSync('git', ['cat-file', '-e', `${ref}:${path}`]).status !== 0) return null;
  const r = spawnSync('git', ['show', `${ref}:${path}`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) refuse(`git show ${ref}:${path} failed`);
  return r.stdout;
}

function readBase<T extends z.ZodType>(schema: T, path: string): z.infer<T> | null {
  const text = readBaseText(path);
  if (text === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    refuse(`the base ${path} is not valid JSON: ${(error as Error).message}`);
  }
  const result = schema.safeParse(value);
  if (!result.success) refuse(`the base ${path} does not match its schema:\n${z.prettifyError(result.error)}`);
  return result.data;
}

const baseConnections = readBase(ConnectionsFile, FILES.connections);
const basePublished = readBase(PublishedIdsFile, FILES.published);
const baseChains = readBase(ChainsFile, FILES.chains);

let current;
let chains;
try {
  current = loadDataset();
  chains = loadChains();
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}

const violations: Violation[] = [];
const compared: string[] = [];
if (baseConnections) {
  violations.push(...appendOnlyConnections(baseConnections.connections, current.connections));
  compared.push(`${current.connections.length} connections`);
}
if (basePublished) {
  violations.push(...appendOnlyIds(basePublished.milestones, current.published.milestones));
  compared.push(`${current.published.milestones.length} published ids`);
}
if (baseChains) {
  violations.push(...appendOnlyChains(baseChains.chains, chains.chains));
  compared.push(`${chains.chains.length} chain numbers`);
}
for (const path of BASELINES) {
  const base = readBaseText(path);
  if (base === null) continue;
  if (readText(path) !== base) violations.push({ rule: 'CC-4', id: path, message: 'a design-phase baseline changed; it is never edited (ADR-003)' });
  compared.push(path.replace('tests/fixtures/', ''));
}

const against = ref ?? dir;
if (violations.length > 0) {
  for (const v of violations) console.error(`  ${v.rule}  ${v.id}: ${v.message}`);
  console.error(`FAIL  ${violations.length} append-only violation(s) against ${against}`);
  process.exit(1);
}
if (compared.length === 0) {
  console.log(`N/A  append-only: ${against} has none of these files yet (the first import); nothing to compare.`);
} else {
  console.log(`PASS  append-only against ${against}: ${compared.join(', ')}`);
}
