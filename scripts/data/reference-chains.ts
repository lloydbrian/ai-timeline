/**
 * Makes the golden fixtures for the chain builder (ADR-003, T2): runs the
 * approved design's own reference implementation (lineage-hero.js) on the
 * reference page's own data, and records the chains it produces, in its order.
 * tests/unit/chains.test.ts then holds src/lib/chains.ts to exactly that list.
 *
 * The reference script comes from the operator's design package. node:vm is not
 * a security boundary, so run this only on the design package's own files. To
 * limit what the script can reach, it runs in a fresh global of its own
 * (vm.constants.DONT_CONTEXTIFY) that holds no object of this process: the data
 * goes in as a string literal, the stubs are made inside, and the result comes
 * back as JSON text. Promise jobs run inside the same 5-second limit
 * (microtaskMode). The script's own errors are caught inside the context, so
 * only a fixed string ever leaves it: Node reads a thrown object's stack outside
 * the time limit, and a getter there could hang this process. Once the fixtures
 * exist, a script whose SHA-256 differs from the one recorded is not run.
 *
 * What remains: a promise job that rejects with a hostile object is handled by
 * Node outside the context. That is why this runs only on the operator's own,
 * pinned files (docs/security/THREAT-MODEL.md, TH-10).
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { types } from 'node:util';
import vm from 'node:vm';
import { cli, refuse } from '../lib/cli.ts';
import { FILES, exists, readText, stableJson, writeText } from '../lib/repo.ts';

const USAGE = `
Usage: node scripts/data/reference-chains.ts --reference FILE --page FILE [--apply] [--help]

  --reference FILE  the design package's lineage-hero.js
  --page FILE       a reference page holding <script type="application/json" id="lineage-data">
                    (hub.html or ai.html)

Writes ${FILES.seedGraph} (the page's milestones and connections) and
${FILES.referenceChains} (the reference's chains, in its order).
Without --apply it is a dry run. If any file exists and differs, nothing is
written (exit 1): the fixtures are never edited.
Exit: 0 done; 1 a file differs, the reference script is not the one recorded,
      failed, ran past 5 seconds, or produced no chains; 2 bad input (a file
      that cannot be read or parsed).
`;

const DEFAULT_CHAIN = ['Transformer', 'GPT-2', 'GPT-3', 'InstructGPT / RLHF'];

const options = cli(USAGE, { reference: { type: 'string' }, page: { type: 'string' }, apply: { type: 'boolean' } });
if (!options.reference || !options.page) refuse('--reference and --page are both required');

const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
function read(path: string): string {
  try {
    return readFileSync(resolve(path), 'utf8');
  } catch (error) {
    refuse(`cannot read ${basename(path)}: ${(error as NodeJS.ErrnoException).code ?? 'unreadable'}`);
  }
}
const script = read(options.reference);
const page = read(options.page);
const block = /<script type="application\/json" id="lineage-data">([\s\S]*?)<\/script>/.exec(page);
if (!block) refuse(`${basename(options.page)} has no lineage-data block`);
const dataText = block[1] as string;
let data: { nodes: { name: string; year: number }[]; edges: [string, string, string][] };
try {
  data = JSON.parse(dataText) as typeof data;
} catch {
  refuse(`the lineage-data block of ${basename(options.page)} is not valid JSON`);
}

if (exists(FILES.referenceChains)) {
  const recorded = (JSON.parse(readText(FILES.referenceChains)) as { lineageHeroSha256?: string }).lineageHeroSha256;
  if (recorded !== sha256(script)) {
    console.error(`${basename(options.reference)} (sha256 ${sha256(script)}) is not the script that made the fixtures (${recorded}); it was not run.`);
    process.exit(1);
  }
}

// Everything the script sees is made inside the context, from text. The reference's
// init() finds no #lineage-data element and returns, leaving its API on window.
const context = vm.createContext(vm.constants.DONT_CONTEXTIFY, { microtaskMode: 'afterEvaluate' });
const LIMIT = { timeout: 5000 };
function inContext(code: string): unknown {
  try {
    return vm.runInContext(code, context, LIMIT);
  } catch (error) {
    // The time limit's error is made inside the context. Only its own "code" data
    // property is read, never through a proxy or a getter, so none of the script's code runs.
    const code = typeof error === 'object' && error !== null && !types.isProxy(error) ? Object.getOwnPropertyDescriptor(error, 'code')?.value : undefined;
    const timedOut = code === 'ERR_SCRIPT_EXECUTION_TIMEOUT';
    console.error(`The reference script ${timedOut ? 'ran past 5 seconds' : 'failed'}; no fixture was written.`);
    process.exit(1);
  }
}
inContext(
  `var dataText = ${JSON.stringify(dataText)};` +
  'var window = {}; var location = { search: "" };' +
  'var document = { readyState: "complete", getElementById: function () { return null; }, querySelectorAll: function () { return []; }, addEventListener: function () {} };' +
  'function URLSearchParams() { this.get = function () { return null; }; this.has = function () { return false; }; }',
);
// An indirect eval runs the script at global scope, as a script of its own would.
const FAILED = '"the reference script failed"';
inContext(`try { (0, eval)(${JSON.stringify(script)}); } catch (e) { throw ${FAILED}; }`);
const result = inContext(
  '(function () { try { return window.LineageHero ? JSON.stringify(window.LineageHero.buildChains(JSON.parse(dataText))) : ""; }' +
  ` catch (e) { throw ${FAILED}; } })()`,
);
if (typeof result !== 'string' || result === '') refuse('the reference script did not define window.LineageHero');
const chains = JSON.parse(result) as { chain: string[]; ctx: [number, number][] }[];
if (chains.length === 0) {
  console.error('The reference produced no chains.');
  process.exit(1);
}
const defaultIndex = chains.findIndex((c) => c.chain.join('|') === DEFAULT_CHAIN.join('|'));

const outputs: [string, unknown][] = [
  [FILES.seedGraph, {
    schemaVersion: 1,
    about: 'The lineage-data block of the approved reference pages (design package, 2026-12-01): the chain builder\'s fixed input for the golden test.',
    pageSha256: sha256(page),
    dataSha256: sha256(dataText),
    nodes: data.nodes,
    edges: data.edges,
  }],
  [FILES.referenceChains, {
    schemaVersion: 1,
    about: 'The chains produced by the reference lineage-hero.js from seed-graph.json, in its order. Never edited.',
    lineageHeroSha256: sha256(script),
    dataSha256: sha256(dataText),
    count: chains.length,
    defaultIndex,
    chains: chains.map((c) => ({ chain: c.chain, ctx: c.ctx })),
  }],
];

console.log(`Reference lineage-hero.js sha256 ${sha256(script)}`);
console.log(`Reference data: ${data.nodes.length} milestones, ${data.edges.length} connections; ${chains.length} chains; the default chain is no. ${defaultIndex}.`);
// First compare every file; only when none differs is anything written.
const differs: string[] = [];
const missing: [string, string][] = [];
for (const [path, value] of outputs) {
  const text = stableJson(value);
  if (!exists(path)) missing.push([path, text]);
  else if (readText(path) === text) console.log(`  unchanged  ${path}`);
  else {
    differs.push(path);
    console.log(`  DIFFERS    ${path}  (exists with other content; never overwritten)`);
  }
}
if (differs.length > 0) {
  console.error(`${differs.length} file(s) differ; nothing was written.`);
  process.exit(1);
}
for (const [path, text] of missing) {
  if (options.apply) {
    writeText(path, text);
    console.log(`  written    ${path}`);
  } else console.log(`  would write ${path}`);
}
if (!options.apply) console.log('Dry run: nothing was written. Run again with --apply to write.');
