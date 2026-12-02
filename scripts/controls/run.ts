/**
 * Negative controls (`npm run controls`, the contract's "mutation" command, ADR-008):
 * a test that has never failed proves nothing. For each rule, this breaks the code
 * or the data on purpose, in a throwaway copy of the repository, and checks that
 * the named test passes before the change and fails after it.
 *
 * - Each change is an exact replacement that must match its file exactly once; an
 *   anchor that matches zero times or twice is reported, never guessed. Anchors
 *   avoid values that routine updates change (data counts, pinned SHAs).
 * - A control is proven only when the named test itself is reported failing (or,
 *   for a command, it fails with the expected error). A timeout, a crash of the
 *   whole test file or a test that did not run is reported, never counted.
 * - After each control the changed files are restored and checked byte for byte.
 * - The copy holds what git would commit (scripts/lib/repo-files.ts): no ignored
 *   file and no real .env file is ever copied. An interrupt (Ctrl-C, SIGTERM,
 *   SIGHUP) stops the running check, removes the copy and exits 128+n.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { cli, refuse } from '../lib/cli.ts';
import { namePattern, outcomeOf, type ControlState } from '../lib/control-outcome.ts';
import { ROOT } from '../lib/repo.ts';
import { isEnvFile, repoFiles } from '../lib/repo-files.ts';

const USAGE = `
Usage: node scripts/controls/run.ts [--only ID] [--list] [--help]

Runs every negative control: for each, the named test (or command) must pass on
an unchanged copy of the repository, then fail once the control's change is made.
The copy is made in the system's temporary folder (real .env files are never
copied) and removed afterwards; the repository itself is never changed.

  --only ID   run one control (see --list)
  --list      list the controls and exit

Exit: 0 every control proven; 1 a control was not proven (an anchor missed, the
baseline failed, the check errored or timed out, or the broken rule's test still
passed); 2 bad input.
`;

interface Change {
  file: string;
  find: string;
  replace: string;
}

interface Control {
  id: string;
  rule: string;
  changes: Change[];
  /** A test file and the start of a test's name; or a command (argv) that must fail with `expect` in its output. */
  test?: [string, string];
  command?: string[];
  expect?: RegExp;
}

const TSC = ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.json'];
const TSC_NODE = ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.node.json'];
const TS_ERROR = /error TS\d+/;

/** A control with one change. */
function one(id: string, rule: string, file: string, find: string, replace: string, test: [string, string]): Control {
  return { id, rule, changes: [{ file, find, replace }], test };
}

const DATA = 'tests/data/data.test.ts';
const CHAINS = 'tests/unit/chains.test.ts';
const EVIDENCE = 'tests/unit/evidence.test.ts';
const INTEGRITY = 'tests/unit/integrity.test.ts';
const SMALL = 'tests/unit/small.test.ts';
const SCHEMA = 'tests/unit/schema.test.ts';
const TOKENS = 'tests/tokens/tokens.test.ts';
const SCRIPTS = 'tests/scripts/scripts.test.ts';
const HYGIENE = 'tests/repo/hygiene.test.ts';
const CI = '.github/workflows/ci.yml';
// Built from pieces, so this file never matches the hygiene patterns it tests.
const FAKE_ACCOUNT = '1234' + '5678' + '9012';
const FAKE_KEY = 'AK' + 'IA' + 'ABCDEFGHIJKLMNOP';

const CONTROLS: Control[] = [
  // The thread's chains (ADR-003, ADR-007; T1 to T13)
  one('chains-verified-only', 'T1, EV-1', 'src/lib/chains.ts', 'if (!edge.verified) continue;', '', [CHAINS, 'T1 verified only']),
  one('chains-span', 'T2', 'src/lib/chains.ts', 'export const MIN_SPAN_YEARS = 3;', 'export const MIN_SPAN_YEARS = 2;', [CHAINS, 'T2 golden']),
  one('chains-order', 'T2', 'src/lib/chains.ts', '.sort((a, b) => utf16(node(a).name, node(b).name))', '.sort((a, b) => utf16(a, b))', [CHAINS, 'T2 order']),
  one('chains-context', 'T3', 'src/lib/chains.ts', 'export const MAX_CONTEXT = 5;', 'export const MAX_CONTEXT = 6;', [CHAINS, 'T3 background']),
  one('chains-live-reference', 'T2 (live)', 'data/generated/chains.json', '"index": 38,\n      "status": "live",\n      "nodes": [\n        "transformer",', '"index": 38,\n      "status": "live",\n      "nodes": [\n        "bert",', [DATA, 'T2 live']),
  one('chains-generated', 'T12', 'data/generated/chains.json', '"order": "Numbers are append-only', '"order": "Numbers are not append-only', [DATA, 'T12 generated']),
  one('chains-input', 'T12', 'src/lib/chains.ts', 'edges: edges.filter((e) => e.verified).map((e) => [e.id, e.source, e.target]),', 'edges: [],', [CHAINS, 'T12 input']),
  one('chains-numbers-retire', 'T13', 'src/lib/chains.ts', "out.push(now ? live(i, now) : { index: i, status: 'retired', nodes: [...p.nodes] });", 'if (now) out.push(live(out.length, now));', [CHAINS, 'T12 numbers']),
  one('chains-numbers-keep', 'T13', 'src/lib/chains.ts', '    const k = key(c.nodes);\n    if (numbered.has(k)) continue;\n', '    const k = key(c.nodes);\n', [CHAINS, 'T12 numbers']),
  // The evidence rule (ADR-003)
  one('evidence-release', 'EV-1', 'src/lib/evidence.ts', 'connections: releaseConnections(data.connections).map(', 'connections: data.connections.map(', [EVIDENCE, 'EV-1 release']),
  // Re-anchor when imagenet--alexnet's design-phase evidence is replaced by the content check (Phase 4): the anchor then misses, never passes.
  one('evidence-host', 'EV-2', 'data/connections.json', '"url": "https://proceedings.neurips.cc/paper/2012/hash/c399862d3b9d6b76c8436e924a68c45b-Abstract.html",\n        "note": "Trained on the LSVRC-2010', '"url": "https://not-on-the-allow-list.example/paper",\n        "note": "Trained on the LSVRC-2010', [DATA, 'EV-2 live data']),
  one('evidence-direction', 'EV-3', 'data/connections.json', '"id": "imagenet--alexnet",\n      "source": "imagenet",\n      "target": "alexnet",', '"id": "alexnet--imagenet",\n      "source": "alexnet",\n      "target": "imagenet",', [DATA, 'EV-3 live data']),
  one('evidence-id-format', 'EV-3', 'src/lib/evidence.ts', 'if (c.id !== `${c.source}--${c.target}`) v(', 'if (false) v(', [EVIDENCE, 'EV-3 rule: a later source']),
  one('evidence-duplicate', 'EV-3', 'src/lib/evidence.ts', "if (ids.has(c.id)) v('duplicate id');", "if (false) v('duplicate id');", [EVIDENCE, 'EV-3 rule: a later source']),
  one('evidence-self-link', 'EV-3', 'src/lib/evidence.ts', "if (c.source === c.target) v('a milestone cannot connect to itself');", "if (false) v('a milestone cannot connect to itself');", [EVIDENCE, 'EV-3 rule: a later source']),
  one('evidence-unknown-milestone', 'EV-3', 'src/lib/evidence.ts', 'if (to === undefined) v(`target "${c.target}" is not a milestone`);', '', [EVIDENCE, 'EV-3 rule: a later source']),
  one('evidence-two-way', 'EV-3', 'src/lib/evidence.ts', 'if (c.source < c.target && pairs.has(`${c.target}>${c.source}`)) {', 'if (false) {', [EVIDENCE, 'EV-3 two-way']),
  one('evidence-rejected', 'EV-4', 'data/connections.json', '"target": "autogpt",\n      "relationship": "method",\n      "status": "rejected",', '"target": "autogpt",\n      "relationship": "method",\n      "status": "verified",', [DATA, 'EV-4 live data']),
  one('evidence-baseline-twice', 'EV-4', 'tests/fixtures/rejected-18.json', '"id": "react--autogpt",', '"id": "gpt-3--gpt-j",', [DATA, 'EV-4 live data']),
  // A rejected connection's note: the content check never replaces it, so this anchor outlives the quote backfill.
  one('evidence-seed-changed', 'EV-5', 'data/connections.json', '"note": "o1 announcement does not mention process supervision"', '"note": "o1 announcement does not mention it"', [DATA, 'EV-5 live data']),
  one('evidence-whole-names', 'EV-5', 'src/lib/evidence.ts', 'return new RegExp(`(^|[^a-z0-9])${escaped}(?![a-z0-9]|\\\\.[0-9])`).test(normalise(text));', 'return normalise(text).includes(normalise(name));', [EVIDENCE, 'EV-5 whole names']),
  one('evidence-default-chain', 'EV-6', 'data/taxonomy.json', '"instructgpt-rlhf"', '"bert"', [DATA, 'EV-6 live chains']),
  one('evidence-default-retired', 'EV-6', 'src/lib/evidence.ts', 'if (!findChain(live, data.taxonomy.defaultChain)) {', 'if (!findChain(chains.chains, data.taxonomy.defaultChain)) {', [EVIDENCE, 'EV-6 retired']),
  one('evidence-figures', 'EV-8', 'data/generated/figures.json', '"sourcedConnections": ', '"sourcedConnections": 1', [DATA, 'EV-8 live figures']),
  one('evidence-figures-rule', 'EV-8', 'src/lib/figures.ts', "const verified = data.connections.filter((c) => c.status === 'verified');", 'const verified = data.connections;', [EVIDENCE, 'EV-8 rule']),
  // Data integrity
  one('data-schema-strict', 'DATA-0', 'src/lib/schema.ts', 'export const Milestone = z.strictObject({', 'export const Milestone = z.object({', [SCHEMA, 'DATA-0 schema rule']),
  one('data-schema-numbers', 'DATA-0', 'src/lib/schema.ts', ".refine((list) => list.every((c, i) => c.index === i), 'chain numbers run 0, 1, 2 and so on, in order')", '', [SCHEMA, 'DATA-0 schema rule']),
  one('data-frozen-oracle', 'DATA-0', 'tests/fixtures/rejected-18.json', '"id": "react--autogpt",', '"id": "react--autogpt-x",', [DATA, 'DATA-0 frozen']),
  one('data-duplicate-slug', 'DATA-1', 'data/milestones.json', '"slug": "alexnet",', '"slug": "imagenet",', [DATA, 'DATA-1 live data']),
  one('data-published-gone', 'DATA-4', 'data/published-ids.json', '"alexnet",', '"alexnet",\n    "no-such-milestone",', [DATA, 'DATA-4 live data']),
  one('data-published-missing', 'DATA-4', 'src/lib/integrity.ts', 'if (!seen.has(m.slug)) out.push(', 'if (false) out.push(', [INTEGRITY, 'DATA-4 rule']),
  // Append-only (CC-4, ADR-003, ADR-007)
  one('append-only', 'CC-4', 'src/lib/append-only.ts', '  base.forEach((b, i) => {\n    const c = current[i];\n    const v =', '  base.slice(0, 0).forEach((b, i) => {\n    const c = current[i];\n    const v =', [INTEGRITY, 'CC-4 rule']),
  one('append-only-seed-evidence', 'CC-4', 'src/lib/append-only.ts', "if (b.evidence.method === 'design-phase' && c.evidence.method === 'design-phase' && !same(c.evidence, b.evidence)) {", 'if (false) {', [INTEGRITY, 'CC-4 evidence']),
  one('append-only-relationship', 'CC-4', 'src/lib/append-only.ts', 'if (c.relationship !== b.relationship && !restated(b, c)) {', 'if (false) {', [INTEGRITY, 'CC-4 evidence']),
  one('append-only-restated', 'CC-4', 'src/lib/append-only.ts', '(c.evidence.quote !== b.evidence.quote || c.evidence.pageSha256 !== b.evidence.pageSha256)', '!same(c.evidence, b.evidence)', [INTEGRITY, 'CC-4 evidence']),
  one('append-only-rejected-evidence', 'CC-4', 'src/lib/append-only.ts', "if (b.status === 'rejected' && c.status === 'verified' && !restated(b, c)) {", 'if (false) {', [INTEGRITY, 'CC-4 evidence']),
  one('append-only-reinstated-again', 'CC-4', 'src/lib/append-only.ts', "&& b.reinstated && !(c.reinstated && c.reinstated.date > b.reinstated.date)) {", '&& false) {', [INTEGRITY, 'CC-4 evidence']),
  one('append-only-chains', 'CC-4 (ADR-007)', 'src/lib/append-only.ts', 'else if (c.index !== b.index || !same(c.nodes, b.nodes)) {', 'else if (false) {', [INTEGRITY, 'CC-4 chains']),
  one('append-only-baselines', 'CC-4', 'scripts/data/check-append-only.ts', 'if (readText(path) !== base) violations.push(', 'if (false) violations.push(', [SCRIPTS, 'SCRIPT-5 append-only']),
  // Tokens (ADR-005, ADR-006)
  one('tokens-value', 'TOK-1', 'packages/tokens/tokens.css', '--lbt-accent:#7FD8DE;', '--lbt-accent:#7FD8DF;', [TOKENS, 'TOK-1 values']),
  one('tokens-contrast', 'TOK-2', 'packages/tokens/app.css', '--app-ok:#047857;', '--app-ok:#34A853;', [TOKENS, 'TOK-2 contrast']),
  one('tokens-pair-count', 'TOK-2', 'packages/tokens/pairs.tsv', 'card-date-light\t', '# card-date-light\t', [TOKENS, 'TOK-2 contrast']),
  one('tokens-d11', 'TOK-2 (D11)', 'src/lib/contrast.ts', 'if (contrast(fg, parseHex(toHex(shade))) >= min) return toHex(shade);', 'return toHex(bg);', [TOKENS, 'TOK-2 D11']),
  one('tokens-drift', 'TOK-3', 'packages/tokens/check-drift.mjs', 'else if (mine.toUpperCase() !== theirs.toUpperCase()) problems.push(', 'else if (false) problems.push(', ['tests/tokens/drift.test.ts', 'TOK-3 changed']),
  // Small rules, scripts and the gate
  one('dates-newest', 'D14', 'src/lib/dates.ts', 'return (b.month ?? 0) - (a.month ?? 0);', 'return (b.month ?? 13) - (a.month ?? 13);', [SMALL, 'dates: newest first']),
  one('placeholders', 'D16', 'src/lib/placeholders.ts', '/\\[[A-Z][A-Z0-9_]{2,}\\]/g,', '/\\[[A-Z][A-Z0-9_]{20,}\\]/g,', [SMALL, 'placeholders: deploy-time']),
  one('control-verdict', 'CTRL-1', 'scripts/lib/control-outcome.ts', "if (run.status === 1 && failed) return { state: 'fail', detail };", "if (run.status === 1 && fail > 0) return { state: 'fail', detail };", [SMALL, 'CTRL-1 verdicts']),
  one('control-timeout', 'CTRL-1', 'scripts/lib/control-outcome.ts', "if (run.timedOut) return { state: 'error', detail: 'timed out' };", "if (run.timedOut) return { state: 'fail', detail: 'timed out' };", [SMALL, 'CTRL-1 verdicts']),
  one('reference-own-global', 'SCRIPT-7', 'scripts/data/reference-chains.ts', 'vm.createContext(vm.constants.DONT_CONTEXTIFY, {', 'vm.createContext({}, {', [SCRIPTS, 'SCRIPT-7 reference']),
  one('reference-microtasks', 'SCRIPT-7', 'scripts/data/reference-chains.ts', "{ microtaskMode: 'afterEvaluate' }", '{}', [SCRIPTS, 'SCRIPT-7 reference']),
  one('reference-errors-inside', 'SCRIPT-7', 'scripts/data/reference-chains.ts', '(0, eval)(${JSON.stringify(script)}); } catch (e) { throw ${FAILED}; }', '(0, eval)(${JSON.stringify(script)}); } catch (e) { throw e; }', [SCRIPTS, 'SCRIPT-7 reference']),
  one('reference-timeout-message', 'SCRIPT-7', 'scripts/data/reference-chains.ts', "const timedOut = code === 'ERR_SCRIPT_EXECUTION_TIMEOUT';", 'const timedOut = false;', [SCRIPTS, 'SCRIPT-7 reference']),
  one('control-cancelled', 'CTRL-1', 'scripts/lib/control-outcome.ts', "if (cancelled > 0) return { state: 'error',", "if (false) return { state: 'error',", [SMALL, 'CTRL-1 verdicts']),
  one('control-interrupt-handled', 'SCRIPT-6', 'scripts/controls/run.ts', 'for (const [signal, number] of Object.entries(' + 'SIGNALS)) {', 'for (const [signal, number] of Object.entries({})) {', [SCRIPTS, 'SCRIPT-6 controls']),
  one('control-interrupt-cleanup', 'SCRIPT-6', 'scripts/controls/run.ts', "    cleanUp();\n    console.error(`controls: stopped by", "    console.error(`controls: stopped by", [SCRIPTS, 'SCRIPT-6 controls']),
  one('control-interrupt-exit', 'SCRIPT-6', 'scripts/controls/run.ts', '    process.exit(128 + ' + 'number);', '    void number;', [SCRIPTS, 'SCRIPT-6 controls']),
  one('gate-unmeasured', 'GATE-1', 'scripts/lib/gate-state.ts', "return /^UNMEASURED\\b/m.test(out) ? 'UNMEASURED' : 'PASS';", "return 'PASS';", [SMALL, 'GATE-1 states']),
  one('generate-dry-run', 'SCRIPT-2', 'scripts/data/generate.ts', '} else if (options.apply) {', '} else if (true) {', [SCRIPTS, 'SCRIPT-2 generate: the default is a check']),
  one('drift-size-cap', 'TOK-3', 'scripts/lib/read-capped.ts', '    if (size > limit) {', '    if (false) {', ['tests/tokens/drift.test.ts', 'TOK-3 size']),
  one('import-invalid-value', 'SCRIPT-3', 'scripts/data/import-seed.ts', '  if (!result.success) refuse(`the seed would make an invalid', '  if (!result.success) throw result.error; refuse(`the seed would make an invalid', [SCRIPTS, 'SCRIPT-3 import']),
  one('import-bad-date', 'SCRIPT-3', 'scripts/data/import-seed.ts', '  } catch {\n    refuse(`"${n.name}": "${n.when}"', '  } catch (error) {\n    throw error;\n    refuse(`"${n.name}": "${n.when}"', [SCRIPTS, 'SCRIPT-3 import']),
  one('import-bad-url', 'SCRIPT-3', 'scripts/data/import-seed.ts', '  } catch {\n    refuse(`"${url}" in the seed', '  } catch (error) {\n    throw error;\n    refuse(`"${url}" in the seed', [SCRIPTS, 'SCRIPT-3 import']),
  one('import-never-overwrites', 'SCRIPT-3', 'scripts/data/import-seed.ts', 'differs.push(path);', 'writeText(path, text, ROOT);', [SCRIPTS, 'SCRIPT-3 import']),
  { id: 'typecheck', rule: 'TS', changes: [{ file: 'src/lib/slug.ts', find: 'export function slug(name: string): string {', replace: 'export function slug(name: number): string {' }], command: [process.execPath, ...TSC], expect: TS_ERROR },
  { id: 'typecheck-pure-library', rule: 'TS (library)', changes: [{ file: 'src/lib/slug.ts', find: '/**\n * The slug rule of the approved design', replace: "export { readFileSync } from 'node:fs';\n/**\n * The slug rule of the approved design" }], command: [process.execPath, ...TSC], expect: TS_ERROR },
  { id: 'typecheck-scripts', rule: 'TS (scripts)', changes: [{ file: 'scripts/data/generate.ts', find: "if (options.apply && options.check) refuse('give --check or --apply, not both');", replace: "if (options.apply && options.check) refuse('give --check or --apply, not both');\nexport const wrong: number = options.apply;" }], command: [process.execPath, ...TSC_NODE], expect: TS_ERROR },
  // Repository hygiene and CI (public repository)
  one('hygiene-email', 'HYG-1', 'src/lib/slug.ts', '/** A slug as stored in the data', '/** Ask someone' + '@' + 'example.com. A slug as stored in the data', [HYGIENE, 'HYG-1']),
  one('hygiene-home-path', 'HYG-2', 'src/lib/dates.ts', '/** Milestone dates:', '/** See /' + 'Users/someone/notes. Milestone dates:', [HYGIENE, 'HYG-2']),
  one('hygiene-account-id', 'HYG-3', 'src/lib/dates.ts', '/** Milestone dates:', `/** Account ${FAKE_ACCOUNT}. Milestone dates:`, [HYGIENE, 'HYG-3']),
  one('hygiene-key', 'HYG-4', 'src/lib/dates.ts', '/** Milestone dates:', `/** Key ${FAKE_KEY}. Milestone dates:`, [HYGIENE, 'HYG-4']),
  one('hygiene-gitignore', 'HYG-5', '.gitignore', 'tmp/\n', '', [HYGIENE, 'HYG-5']),
  one('licence', 'LIC-1', 'package.json', '"license": "MIT OR Apache-2.0",', '"license": "MIT",', [HYGIENE, 'LIC-1']),
  one('workflow-permissions', 'WF-1', CI, 'permissions:\n  contents: read\n', 'permissions:\n  contents: write\n', [HYGIENE, 'WF-1']),
  one('workflow-target', 'WF-2', CI, '  pull_request:\n', '  pull_request_target:\n', [HYGIENE, 'WF-2']),
  one('workflow-pin', 'WF-3', CI, 'uses: actions/checkout@', 'uses: actions/checkout@v7 #', [HYGIENE, 'WF-3']),
  one('workflow-secrets', 'WF-4', CI, '      - run: npm ci\n', '      - run: npm ci\n        env:\n          X: ${{ secrets.OTHER_TOKEN }}\n', [HYGIENE, 'WF-4']),
  one('workflow-injection', 'WF-5', CI, '      - run: npm run gate\n', '      - run: npm run gate -- ${{ github.head_ref }}\n', [HYGIENE, 'WF-5']),
];

const options = cli(USAGE, { only: { type: 'string' }, list: { type: 'boolean' } });
if (options.list) {
  for (const c of CONTROLS) console.log(`${c.id.padEnd(28)} ${c.rule.padEnd(15)} ${c.changes.map((x) => x.file).join(', ')}`);
  process.exit(0);
}
const selected = options.only ? CONTROLS.filter((c) => c.id === options.only) : CONTROLS;
if (selected.length === 0) refuse(`no control named "${options.only}" (see --list)`);

// The handlers are in place before the temporary copy exists, so no interrupt can
// leave it behind. The checks run as child processes the loop awaits, so a handler
// runs as soon as its signal arrives, not after the last control.
let box = '';
const cleanUp = () => {
  if (box) rmSync(box, { recursive: true, force: true });
};
let running: ChildProcess | undefined;
/** Each check runs in a process group of its own (node --test starts a process per file); this stops all of it. */
function stop(child: ChildProcess): void {
  try {
    process.kill(-(child.pid as number), 'SIGKILL');
  } catch {
    child.kill('SIGKILL');
  }
}
const SIGNALS = { SIGHUP: 1, SIGINT: 2, SIGTERM: 15 } as const;
for (const [signal, number] of Object.entries(SIGNALS)) {
  process.on(signal, () => {
    if (running) stop(running);
    cleanUp();
    console.error(`controls: stopped by ${signal}; the temporary copy was removed`);
    process.exit(128 + number);
  });
}

box = mkdtempSync(join(tmpdir(), 'ai-timeline-controls-'));

interface Outcome {
  state: ControlState;
  detail: string;
  out: string;
}

const LIMIT_MS = 120_000;

function runCheck(c: Control): Promise<Outcome> {
  const argv = c.test
    ? [process.execPath, '--test', '--test-reporter=spec', `--test-name-pattern=${namePattern(c.test[1])}`, c.test[0]]
    : (c.command as string[]);
  const check: { test?: string; expect?: RegExp } = {};
  if (c.test) check.test = c.test[1];
  if (c.expect) check.expect = c.expect;
  return new Promise((resolve) => {
    const child = spawn(argv[0] as string, argv.slice(1), { cwd: box, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    running = child;
    let out = '';
    let timedOut = false;
    let settled = false;
    child.stdout.setEncoding('utf8').on('data', (d: string) => (out += d));
    child.stderr.setEncoding('utf8').on('data', (d: string) => (out += d));
    const timer = setTimeout(() => {
      timedOut = true;
      stop(child);
    }, LIMIT_MS);
    const finish = (status: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      running = undefined;
      resolve({ ...outcomeOf({ status, timedOut, out }, check), out });
    };
    child.on('error', (error) => {
      out += `\ncould not start the check: ${(error as NodeJS.ErrnoException).code ?? 'error'}`;
      finish(null);
    });
    child.on('close', (status, signal) => finish(signal ? null : status));
  });
}

function tail(text: string, lines = 15): string {
  return text.trimEnd().split('\n').slice(-lines).map((l) => `        ${l}`).join('\n');
}

let proven = 0;
try {
  for (const file of repoFiles(ROOT)) {
    if (isEnvFile(basename(file))) continue;
    mkdirSync(dirname(join(box, file)), { recursive: true });
    copyFileSync(join(ROOT, file), join(box, file));
  }
  symlinkSync(join(ROOT, 'node_modules'), join(box, 'node_modules'), 'dir');
  const baselines = new Map<string, Outcome>();
  for (const c of selected) {
    const originals = c.changes.map((x) => ({ ...x, path: join(box, x.file), text: readFileSync(join(box, x.file), 'utf8') }));
    const miss = originals.find((x) => x.text.split(x.find).length - 1 !== 1);
    let verdict: string;
    let ok = false;
    let shown = '';
    if (miss) verdict = `ANCHOR MISS in ${miss.file} (matches ${miss.text.split(miss.find).length - 1} times)`;
    else {
      const key = c.test ? c.test.join(' › ') : (c.command ?? []).join(' ');
      const before = baselines.get(key) ?? (await runCheck(c));
      baselines.set(key, before);
      if (before.state !== 'pass') {
        verdict = `BASELINE ${before.state.toUpperCase()} (${before.detail}): the check does not pass before the change`;
        shown = before.out;
      } else {
        for (const x of originals) writeFileSync(x.path, x.text.replace(x.find, x.replace));
        const after = await runCheck(c);
        for (const x of originals) writeFileSync(x.path, x.text);
        const restored = originals.every((x) => readFileSync(x.path, 'utf8') === x.text);
        if (!restored) verdict = 'NOT RESTORED: a changed file could not be put back';
        else if (after.state === 'pass') verdict = `NOT PROVEN (${after.detail}): the check still passes with the rule broken`;
        else if (after.state === 'error') {
          verdict = `NOT PROVEN (${after.detail})`;
          shown = after.out;
        } else {
          verdict = `PROVEN (before: ${before.detail}; after: ${after.detail}; restored)`;
          ok = true;
          proven += 1;
        }
      }
    }
    const target = c.test ? `${c.test[0]} › ${c.test[1]}` : c.command?.slice(1).join(' ');
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${c.id.padEnd(28)} ${c.rule.padEnd(15)} ${target}\n      ${verdict}`);
    if (shown) console.log(tail(shown));
  }
} finally {
  cleanUp();
}
console.log(`controls: ${proven} of ${selected.length} proven`);
process.exit(proven === selected.length ? 0 : 1);
