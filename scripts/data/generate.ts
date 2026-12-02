/**
 * Builds the generated files from data/ (ADR-003, ADR-005, ADR-007): the thread's
 * chains, numbered append-only; the figures line; the data release; and the lane
 * and era colour classes. Refuses to build from data that breaks a rule, from data
 * with no verified chain, or when the default chain is not one of the live chains.
 */
import { cli, refuse } from '../lib/cli.ts';
import { buildOutputs, ev6, renderOutputs, validate } from '../lib/build.ts';
import { exists, loadDataset, loadPreviousChains, readText, writeText } from '../lib/repo.ts';
import { liveChains } from '../../src/lib/chains.ts';
import type { Violation } from '../../src/lib/evidence.ts';

const USAGE = `
Usage: node scripts/data/generate.ts [--check | --apply] [--help]

Checks every data rule (DATA-1 to DATA-6, EV-2 to EV-6), then builds
data/generated/chains.json, data/generated/figures.json,
data/generated/release.json and packages/tokens/generated/lanes.css from data/.
Chain numbers already in chains.json are kept (ADR-007).

  --check  report each generated file as up to date or out of date and write
           nothing (the default; the flag only makes it explicit, ADR-003)
  --apply  write the files that are out of date

Generated files are never edited by hand.

Exit: 0 every rule passes and the files are up to date (or were written);
      1 a rule fails, there is no verified chain, or a file is out of date; 2 bad input.
`;

const options = cli(USAGE, { apply: { type: 'boolean' }, check: { type: 'boolean' } });
if (options.apply && options.check) refuse('give --check or --apply, not both');

function report(violations: Violation[]): void {
  for (const v of violations) console.error(`  ${v.rule}  ${v.id}: ${v.message}`);
}

let data;
let previous;
try {
  data = loadDataset();
  previous = loadPreviousChains();
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}

const violations = validate(data);
if (violations.length > 0) {
  console.error(`The data breaks ${violations.length} rule(s); nothing was generated:`);
  report(violations);
  process.exit(1);
}

let outputs;
try {
  outputs = buildOutputs(data, previous);
} catch (error) {
  console.error(`The chain numbers cannot be carried forward (ADR-007): ${(error as Error).message}`);
  process.exit(1);
}
const live = liveChains(outputs.chains.chains).length;
if (live === 0) {
  console.error('No verified chain: the thread would have nothing it can source. Nothing was generated (ADR-003).');
  process.exit(1);
}
const chainViolations = ev6(data, outputs.chains);
if (chainViolations.length > 0) {
  console.error('The generated chains break EV-6; nothing was generated:');
  report(chainViolations);
  process.exit(1);
}

let stale = 0;
for (const [path, text] of renderOutputs(outputs)) {
  const current = exists(path) ? readText(path) : null;
  if (current === text) {
    console.log(`  up to date   ${path}`);
  } else if (options.apply) {
    writeText(path, text);
    console.log(`  written      ${path}`);
  } else {
    stale += 1;
    console.log(`  OUT OF DATE  ${path}${current === null ? ' (missing)' : ''}`);
  }
}
const retired = outputs.chains.chains.length - live;
console.log(
  `Rules: every data rule passes. ${live} chains${retired > 0 ? ` (and ${retired} retired numbers)` : ''}; ` +
  `figures: ${outputs.figures.line}.`,
);
if (stale > 0) {
  console.error(`${stale} generated file(s) are out of date. Run: npm run data:apply`);
  process.exit(1);
}
