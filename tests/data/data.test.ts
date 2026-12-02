/** The repository's own data, held to every rule (ADR-003). Each test name starts with the rule it proves. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { todayUtc } from '../../src/lib/dates.ts';
import { ev2, ev3, ev4, ev5, ev6 } from '../../src/lib/evidence.ts';
import { computeFigures } from '../../src/lib/figures.ts';
import { data1, data2, data3, data4, data5, data6 } from '../../src/lib/integrity.ts';
import { slug } from '../../src/lib/slug.ts';
import { buildOutputs, loadRejectedBaseline, loadSeedEvidence, renderOutputs } from '../../scripts/lib/build.ts';
import { FILES, loadChains, loadDataset, loadFigures, loadPreviousChains, loadRelease, readText } from '../../scripts/lib/repo.ts';

const data = loadDataset();
const today = todayUtc();
const show = (list: { rule: string; id: string; message: string }[]) => list.map((v) => `${v.rule} ${v.id}: ${v.message}`).join('\n');

test('DATA-0 schemas: every data file matches its schema (5.1)', () => {
  // loadDataset() parses each file with its zod schema and throws on the first mismatch.
  assert.ok(data.milestones.length > 0);
  assert.ok(loadChains().chains.length > 0);
  assert.ok(loadFigures().milestones > 0);
  assert.ok(loadRelease().connections.length > 0);
});

test('DATA-0 seed: every design-phase milestone and connection is present, connections in seed order; the counts are exact (5.1)', () => {
  const seed = JSON.parse(readFileSync(FILES.seedGraph, 'utf8')) as { nodes: { name: string }[]; edges: [string, string, string][] };
  const slugs = new Set(data.milestones.map((m) => m.slug));
  for (const n of seed.nodes) assert.ok(slugs.has(slug(n.name)), n.name);
  const seedIds = seed.edges.map(([s, t]) => `${slug(s)}--${slug(t)}`);
  assert.deepEqual(data.connections.slice(0, seedIds.length).map((c) => c.id), seedIds);
  assert.equal(seed.nodes.length, 197);
  assert.equal(seed.edges.length, 125);
  assert.equal(seed.edges.filter((e) => e[2] === 'Verified').length, 107);
  assert.equal(seed.edges.filter((e) => e[2] === 'Rejected').length, 18);
  assert.equal(data.taxonomy.categories.length, 15);
});

test('DATA-1 live data: milestone slugs and names are unique', () => assert.equal(show(data1(data)), ''));
test('DATA-2 live data: every category, type and relationship is in the taxonomy', () => assert.equal(show(data2(data)), ''));
test('DATA-3 live data: every milestone links an allowed https page, checked by today', () => assert.equal(show(data3(data, today)), ''));
test('DATA-4 live data: every published milestone still exists', () => assert.equal(show(data4(data)), ''));
test('DATA-5 live data: the taxonomy is consistent', () => assert.equal(show(data5(data)), ''));
test('DATA-6 live data: the allow-list has each host once', () => assert.equal(show(data6(data)), ''));

test('EV-2 live data: every verified connection cites an allowed https page, a note and a past check date (5.2)', () => {
  assert.equal(show(ev2(data, today)), '');
});
test('EV-3 live data: every connection joins two milestones forward in time, once, one way', () => {
  assert.equal(show(ev3(data)), '');
});
test('EV-4 live data: the 18 design-phase rejections stay rejected (5.3)', () => {
  assert.equal(loadRejectedBaseline().length, 18);
  assert.equal(show(ev4(data, loadRejectedBaseline())), '');
});
test('EV-5 live data: design-phase evidence is unchanged, and any other evidence quotes its page', () => {
  assert.equal(show(ev5(data, loadSeedEvidence())), '');
});

test('EV-6 live chains: every live chain and branch is verified, and the default chain is a live chain', () => {
  const chains = loadChains();
  assert.ok(chains.chains.length > 0, 'no verified chain');
  assert.equal(show(ev6(data, chains)), '');
});

test('EV-8 live figures: the figures line is computed from the data (5.5)', () => {
  const figures = loadFigures();
  assert.deepEqual(figures, computeFigures(data));
  // Counted again here, independently of figures.ts.
  assert.equal(figures.milestones, data.milestones.length);
  assert.equal(figures.categories, data.taxonomy.categories.length);
  assert.equal(figures.organizations, new Set(data.milestones.map((m) => m.org)).size);
  assert.equal(figures.sourcedConnections, data.connections.filter((c) => c.status === 'verified').length);
});

test('EV-1 live release: release.json holds every milestone and exactly the verified connections', () => {
  const released = loadRelease();
  assert.deepEqual(released.milestones.map((m) => m.slug), data.milestones.map((m) => m.slug));
  const verified = data.connections.filter((c) => c.status === 'verified').map((c) => c.id);
  assert.deepEqual(released.connections.map((c) => c.id), verified);
});

test('T2 live: the first 44 chain numbers are the reference\'s chains, in its order, with connection ids; no. 38 is the default chain (5.4, ADR-007)', () => {
  const reference = JSON.parse(readFileSync(FILES.referenceChains, 'utf8')) as { count: number; defaultIndex: number; chains: { chain: string[] }[] };
  const chains = loadChains().chains;
  assert.equal(reference.count, 44);
  assert.ok(chains.length >= 44, `chains.json has ${chains.length} numbers`);
  reference.chains.forEach((r, i) => {
    const c = chains[i];
    const nodes = r.chain.map(slug);
    assert.deepEqual(c?.nodes, nodes, `chain ${i}`);
    if (c?.status === 'live') assert.deepEqual(c.edges, nodes.slice(1).map((n, k) => `${nodes[k]}--${n}`), `chain ${i} connections`);
  });
  assert.equal(reference.defaultIndex, 38);
  assert.deepEqual(chains[38]?.nodes, data.taxonomy.defaultChain);
  assert.equal(chains[38]?.status, 'live');
});

test('T12 generated: chains.json, figures.json, release.json and lanes.css are exactly what the generator builds', () => {
  for (const [path, text] of renderOutputs(buildOutputs(data, loadPreviousChains()))) assert.equal(readText(path), text, `${path} is out of date: npm run data:apply`);
});

test('T12 from: chains.json records the SHA-256 of the input it was built from', () => {
  const chains = loadChains();
  assert.equal(chains.from, buildOutputs(data, chains.chains).chains.from);
});

// The oracles are written once by the import and the golden-fixture script, and never edited.
// Their hashes are fixed here so a change to one shows up as a reviewed change to this test.
const FROZEN: Record<string, string> = {
  'tests/fixtures/design-phase-evidence.json': '93daa7ef47b4bc60ebeddb2aa5cb3700fceeecff6768f3f63ab8a4391b6a70f9',
  'tests/fixtures/rejected-18.json': 'ab94c075652b066aa6ae3563401e0fcf3db138aa33ff0fd98c5c317cf314b36d',
  'tests/fixtures/seed-graph.json': '63f73a390fa014ca8150dfe62e2f795ed736cc06b9ed093dce2bc8c9fb1ab6ab',
  'tests/fixtures/reference-chains.json': 'd3df4702f4a26b3aa8f7d7f843ddb3f99de1de0386ec5df836b15884ad911574',
};

test('DATA-0 frozen: the test oracles are unchanged since they were made', () => {
  for (const [path, expected] of Object.entries(FROZEN)) {
    assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'), expected, path);
  }
});
