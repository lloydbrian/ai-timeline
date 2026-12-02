import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildChains, graphOf, numberChains, ORDER_NOTE } from '../../src/lib/chains.ts';
import { ev2, ev3, ev4, ev5, ev6, release } from '../../src/lib/evidence.ts';
import { computeFigures } from '../../src/lib/figures.ts';
import type { ChainsData } from '../../src/lib/schema.ts';
import { clone, tinyDataset, tinyRejected, tinySeed, TODAY } from '../lib/fixture.ts';

const rules = (list: { rule: string }[]) => list.map((v) => v.rule);

test('EV-1 release: the data release for the hub holds every milestone and the verified connections only', () => {
  const data = tinyDataset();
  const out = release(data);
  assert.deepEqual(out.connections.map((c) => c.id), ['a--b', 'b--c', 'c--d'], 'd--e is rejected and left out');
  assert.deepEqual(out.connections[0], { id: 'a--b', source: 'a', target: 'b', relationship: 'successor' });
  assert.deepEqual(out.milestones.map((m) => m.slug), ['a', 'b', 'c', 'd', 'e']);
});

test('EV-2 rule: a clean dataset passes; an off-list host, a future date and an empty note each fail', () => {
  assert.deepEqual(ev2(tinyDataset(), TODAY), []);
  const offList = clone(tinyDataset());
  (offList.connections[0] as (typeof offList.connections)[number]).evidence.url = 'https://elsewhere.example/page';
  assert.deepEqual(rules(ev2(offList, TODAY)), ['EV-2']);
  const future = clone(tinyDataset());
  (future.connections[1] as (typeof future.connections)[number]).evidence.checked = '2026-12-02';
  assert.deepEqual(rules(ev2(future, TODAY)), ['EV-2']);
  const blank = clone(tinyDataset());
  (blank.connections[2] as (typeof blank.connections)[number]).evidence.note = '   ';
  assert.deepEqual(rules(ev2(blank, TODAY)), ['EV-2']);
});

test('EV-2 rule: rejected connections are not held to the allow-list', () => {
  const data = clone(tinyDataset());
  (data.connections[3] as (typeof data.connections)[number]).evidence.url = 'https://elsewhere.example/page';
  assert.deepEqual(ev2(data, TODAY), []);
});

test('EV-3 rule: a later source, a self-link, a duplicate, an unknown milestone and a wrong id each fail by their own check', () => {
  assert.deepEqual(ev3(tinyDataset()), []);
  const base = tinyDataset();
  const edge = (source: string, target: string, id = `${source}--${target}`) => ({ ...clone(base.connections[0] as (typeof base.connections)[number]), id, source, target });
  // Each case must be caught by its own check, not by another EV-3 check that happens to fire.
  const cases: [string, ReturnType<typeof edge>[], RegExp][] = [
    ['later source', [edge('d', 'a')], /^source \(2016\) is later than target \(2010\)$/],
    ['self-link', [edge('a', 'a')], /^a milestone cannot connect to itself$/],
    ['duplicate', [edge('a', 'b')], /^duplicate id$/],
    ['unknown milestone', [edge('a', 'zzz')], /^target "zzz" is not a milestone$/],
    ['wrong id', [edge('a', 'c', 'a--x')], /^id should be "a--c"$/],
  ];
  for (const [name, extra, message] of cases) {
    const data = clone(base);
    data.connections.push(...extra);
    assert.ok(ev3(data).some((v) => v.rule === 'EV-3' && message.test(v.message)), name);
  }
});

test('EV-3 two-way: two connections between the same milestones in the same year, one each way, fail', () => {
  const data = clone(tinyDataset());
  (data.milestones[1] as (typeof data.milestones)[number]).date = { year: 2010 };
  data.connections.push({ ...clone(data.connections[0] as (typeof data.connections)[number]), id: 'b--a', source: 'b', target: 'a' });
  assert.deepEqual(ev3(data).map((v) => v.message), ['two-way pair with b--a']);
});

test('EV-3 rule: the source may share the target\'s year (dates compare by year)', () => {
  const data = clone(tinyDataset());
  (data.milestones[1] as (typeof data.milestones)[number]).date = { year: 2010, month: 1 };
  (data.milestones[0] as (typeof data.milestones)[number]).date = { year: 2010, month: 12 };
  assert.deepEqual(ev3(data), []);
});

test('EV-4 rule: a rejected connection stays rejected unless reinstated with new, later evidence', () => {
  assert.deepEqual(ev4(tinyDataset(), tinyRejected()), []);
  const flipped = clone(tinyDataset());
  const c = flipped.connections[3] as (typeof flipped.connections)[number];
  c.status = 'verified';
  assert.deepEqual(rules(ev4(flipped, tinyRejected())), ['EV-4']);
  const removed = clone(tinyDataset());
  removed.connections.pop();
  assert.deepEqual(rules(ev4(removed, tinyRejected())), ['EV-4']);
  const reinstated = clone(flipped);
  const r = reinstated.connections[3] as (typeof reinstated.connections)[number];
  r.reinstated = { date: '2027-01-10', approvedIn: 'https://github.com/lloydbrian/ai-timeline/pull/1', reason: 'The page now names it.' };
  r.evidence = { url: 'https://example.org/new', note: 'Names Delta', checked: '2027-01-09', method: 'content-check', quote: 'built on Delta', pageSha256: 'a'.repeat(64) };
  assert.deepEqual(ev4(reinstated, tinyRejected()), []);
  const early = clone(reinstated);
  (early.connections[3] as (typeof early.connections)[number]).reinstated = { date: TODAY, approvedIn: 'https://github.com/lloydbrian/ai-timeline/pull/1', reason: 'x' };
  assert.deepEqual(rules(ev4(early, tinyRejected())), ['EV-4']);
});

test('EV-4 baseline: a baseline that lists a rejected connection twice fails', () => {
  const twice = [...tinyRejected(), ...tinyRejected()];
  assert.deepEqual(rules(ev4(tinyDataset(), twice)), ['EV-4']);
});

test('EV-5 whole names: the quote names the earlier milestone as a whole word, not inside another name', () => {
  const data = clone(tinyDataset());
  const m = data.milestones[0] as (typeof data.milestones)[number];
  const e = (data.connections[0] as (typeof data.connections)[number]).evidence;
  Object.assign(e, { method: 'content-check', pageSha256: 'b'.repeat(64) });
  const check = (name: string, quote: string) => {
    m.name = name;
    e.quote = quote;
    return ev5(data, tinySeed(tinyDataset())).length === 0;
  };
  assert.equal(check('BERT', 'Unlike BERT, it predicts the next token.'), true);
  assert.equal(check('BERT', 'RoBERTa improves the pretraining recipe.'), false);
  assert.equal(check('GPT-3', 'Built on GPT-3.'), true);
  assert.equal(check('GPT-3', 'GPT-3.5 was tuned further.'), false);
  assert.equal(check('GPT-4', 'GPT-4o is a newer model.'), false);
  assert.equal(check('InstructGPT / RLHF', 'Follows InstructGPT / RLHF closely.'), true);
});

test('EV-5 rule: design-phase evidence must be the seed\'s; other evidence needs a quote naming the source and a page hash', () => {
  const data = tinyDataset();
  assert.deepEqual(ev5(data, tinySeed(data)), []);
  const edited = clone(data);
  (edited.connections[0] as (typeof edited.connections)[number]).evidence.note = 'Changed';
  assert.deepEqual(rules(ev5(edited, tinySeed(data))), ['EV-5']);
  const added = clone(data);
  added.connections.push({ ...clone(data.connections[0] as (typeof data.connections)[number]), id: 'a--c', target: 'c' });
  assert.deepEqual(rules(ev5(added, tinySeed(data))), ['EV-5']);
  const checked = clone(data);
  const e = (checked.connections[0] as (typeof checked.connections)[number]).evidence;
  Object.assign(e, { method: 'content-check' });
  assert.deepEqual(rules(ev5(checked, tinySeed(data))), ['EV-5', 'EV-5']);
  Object.assign(e, { quote: 'This builds on something else entirely.', pageSha256: 'b'.repeat(64) });
  assert.deepEqual(rules(ev5(checked, tinySeed(data))), ['EV-5']);
  Object.assign(e, { quote: 'Beta extends the ALPHA approach.' });
  assert.deepEqual(ev5(checked, tinySeed(data)), []);
  (checked.milestones[0] as (typeof checked.milestones)[number]).aliases = ['A-one'];
  Object.assign(e, { quote: 'Beta extends A-one.' });
  assert.deepEqual(ev5(checked, tinySeed(data)), []);
});

function chainsOf(data: ReturnType<typeof tinyDataset>, previous: ChainsData['chains'] = []): ChainsData {
  const { nodes, edges } = graphOf(data);
  return { schemaVersion: 1, from: 'c'.repeat(64), order: ORDER_NOTE, chains: numberChains(buildChains(nodes, edges), previous) };
}

test('EV-6 retired: a retired chain is not drawn, and cannot be the default chain', () => {
  const data = tinyDataset();
  const before = chainsOf(data);
  const broken = clone(data);
  (broken.connections[0] as (typeof broken.connections)[number]).status = 'rejected';
  const after = chainsOf(broken, before.chains);
  assert.ok(after.chains.some((c) => c.status === 'retired'));
  // a > b > c > d is retired once a--b is rejected: it must not stay the default chain.
  assert.deepEqual(rules(ev6(broken, after)), ['EV-6']);
  const moved = clone(broken);
  moved.taxonomy.defaultChain = ['b', 'c', 'd'];
  assert.deepEqual(ev6(moved, after), [], 'retired chains carry no connections to check');
});

test('EV-6 rule: chains must draw verified connections, and the default chain must be a generated chain', () => {
  const data = tinyDataset();
  const file = chainsOf(data);
  assert.deepEqual(ev6(data, file), []);
  const notDefault = clone(data);
  notDefault.taxonomy.defaultChain = ['a', 'c', 'd'];
  assert.deepEqual(rules(ev6(notDefault, file)), ['EV-6']);
  const drawsRejected = clone(file);
  const first = drawsRejected.chains[0];
  assert.ok(first?.status === 'live');
  first.edges[0] = 'd--e';
  assert.deepEqual(rules(ev6(data, drawsRejected)), ['EV-6']);
});

test('EV-8 rule: the figures count milestones, categories, organizations and verified connections only', () => {
  const data = clone(tinyDataset());
  (data.milestones[4] as (typeof data.milestones)[number]).org = 'Other Lab';
  (data.connections[3] as (typeof data.connections)[number]).evidence.checked = '2026-12-31';
  const figures = computeFigures(data);
  assert.deepEqual(
    { m: figures.milestones, c: figures.categories, o: figures.organizations, s: figures.sourcedConnections, u: figures.updated },
    { m: 5, c: 1, o: 2, s: 3, u: TODAY },
    'the rejected connection is neither counted nor dated',
  );
  assert.equal(figures.line, `5 milestones · 1 categories · 2 organizations · 3 sourced connections · updated ${TODAY}`);
});
