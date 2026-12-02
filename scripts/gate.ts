/**
 * The full gate (`npm run gate`, the contract's "gate" command): the type check,
 * every test, the generated-files check and the token drift check, with exact
 * totals, and an N/A line for each check whose subject does not exist yet.
 * Read-only. The negative controls run separately (`npm run controls`).
 */
import { spawnSync } from 'node:child_process';
import { cli } from './lib/cli.ts';
import { stateOf, type GateState } from './lib/gate-state.ts';

const USAGE = `
Usage: node scripts/gate.ts [--help]

Runs, in order, and reports exact totals:
  1. typecheck  tsc on the library code, with no Node types (strictest settings)
     types-node tsc on the scripts and tests, with Node's types
  2. tests      node --test on tests/**/*.test.ts
  3. data       the generated files are up to date and every data rule passes
  4. drift      the token drift check (UNMEASURED while it is off, ADR-005)
Then N/A lines for the checks of later phases: the site build and the
browser tests (Phase 2), the placeholder release check, cfn-lint (Phase 3) and
ShellCheck (no shell scripts yet). Read-only: it changes nothing.

A step that is switched off is UNMEASURED, never PASS (GATE-1).

Exit: 0 no step failed (a step may be UNMEASURED); 1 a step failed; 2 bad input.
`;

cli(USAGE, {});

interface Step {
  name: string;
  argv: string[];
  summary: (out: string, code: number | null) => string;
}

const node = process.execPath;
const count = (out: string, key: string) => Number(new RegExp(`ℹ ${key} (\\d+)`).exec(out)?.[1] ?? NaN);

const steps: Step[] = [
  { name: 'typecheck', argv: [node, 'node_modules/typescript/bin/tsc', '-p', 'tsconfig.json'], summary: (_o, c) => (c === 0 ? 'no errors (library, no Node types)' : 'type errors') },
  { name: 'types-node', argv: [node, 'node_modules/typescript/bin/tsc', '-p', 'tsconfig.node.json'], summary: (_o, c) => (c === 0 ? 'no errors (scripts and tests)' : 'type errors') },
  {
    name: 'tests',
    argv: [node, '--test', '--test-reporter=spec', 'tests/**/*.test.ts'],
    summary: (o) => `${count(o, 'tests')} tests: ${count(o, 'pass')} pass, ${count(o, 'fail')} fail, ${count(o, 'skipped')} skipped, ${count(o, 'todo')} todo`,
  },
  { name: 'data', argv: [node, 'scripts/data/generate.ts'], summary: (o, c) => (c === 0 ? `rules pass, generated files up to date (${/(\d+) chains/.exec(o)?.[1] ?? '?'} chains)` : 'data rule or generated file failed') },
  { name: 'drift', argv: [node, 'packages/tokens/check-drift.mjs'], summary: (o) => o.trim().split('\n')[0]?.replace(/^(PASS|FAIL|UNMEASURED|DRIFT)\s+/, '') ?? '' },
];

const results: { name: string; state: GateState; summary: string }[] = [];
for (const step of steps) {
  const r = spawnSync(step.argv[0] as string, step.argv.slice(1), { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 600_000 });
  const out = (r.stdout ?? '') + (r.stderr ?? '');
  let state = stateOf(r.status, out);
  if (step.name === 'tests' && !(count(out, 'pass') > 0 && count(out, 'fail') === 0)) state = 'FAIL';
  if (state === 'FAIL') process.stdout.write(`\n--- ${step.name} output ---\n${out}\n`);
  results.push({ name: step.name, state, summary: step.summary(out, r.status) });
}

console.log('\ngate');
for (const r of results) console.log(`  ${r.state.padEnd(10)} ${r.name.padEnd(10)} ${r.summary}`);
console.log(`  ${'N/A'.padEnd(10)} build      no site until Phase 2 (astro build)`);
console.log(`  ${'N/A'.padEnd(10)} browser    no pages until Phase 2 (npm run test:e2e)`);
console.log(`  ${'N/A'.padEnd(10)} release    the placeholder check runs on the built site (Phase 2 on)`);
console.log(`  ${'N/A'.padEnd(10)} infra      no CloudFormation until Phase 3 (cfn-lint)`);
console.log(`  ${'N/A'.padEnd(10)} shell      no shell scripts yet (ShellCheck)`);
const failed = results.filter((r) => r.state === 'FAIL').length;
const unmeasured = results.filter((r) => r.state === 'UNMEASURED').map((r) => r.name);
const note = unmeasured.length > 0 ? ` (${unmeasured.length} step(s) UNMEASURED: ${unmeasured.join(', ')})` : '';
console.log(failed === 0 ? `gate: GREEN${note}` : `gate: RED (${failed} step(s) failed)${note}`);
process.exit(failed === 0 ? 0 : 1);
