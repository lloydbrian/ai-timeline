import { test } from 'node:test';
import assert from 'node:assert/strict';
import { data1, data2, data3, data4, data5, data6 } from '../../src/lib/integrity.ts';
import { appendOnlyChains, appendOnlyConnections, appendOnlyIds } from '../../src/lib/append-only.ts';
import type { ChainEntry } from '../../src/lib/schema.ts';
import { clone, tinyDataset, TODAY } from '../lib/fixture.ts';

const rules = (list: { rule: string }[]) => [...new Set(list.map((v) => v.rule))];

test('DATA-1 rule: duplicate slugs and duplicate names fail', () => {
  assert.deepEqual(data1(tinyDataset()), []);
  const dupSlug = clone(tinyDataset());
  (dupSlug.milestones[1] as (typeof dupSlug.milestones)[number]).slug = 'a';
  assert.deepEqual(rules(data1(dupSlug)), ['DATA-1']);
  const dupName = clone(tinyDataset());
  (dupName.milestones[1] as (typeof dupName.milestones)[number]).name = 'Alpha';
  assert.deepEqual(rules(data1(dupName)), ['DATA-1']);
});

test('DATA-2 rule: a category, type or relationship missing from the taxonomy fails', () => {
  assert.deepEqual(data2(tinyDataset()), []);
  for (const breakIt of [
    (d: ReturnType<typeof tinyDataset>) => { (d.milestones[0] as (typeof d.milestones)[number]).category = 'nowhere'; },
    (d: ReturnType<typeof tinyDataset>) => { (d.milestones[0] as (typeof d.milestones)[number]).type = 'Poem'; },
    (d: ReturnType<typeof tinyDataset>) => { (d.connections[0] as (typeof d.connections)[number]).relationship = 'cousin'; },
  ]) {
    const data = clone(tinyDataset());
    breakIt(data);
    assert.deepEqual(rules(data2(data)), ['DATA-2']);
  }
});

test('DATA-3 rule: a milestone link off the allow-list or checked in the future fails', () => {
  assert.deepEqual(data3(tinyDataset(), TODAY), []);
  const offList = clone(tinyDataset());
  (offList.milestones[0] as (typeof offList.milestones)[number]).url = 'https://elsewhere.example/';
  assert.deepEqual(rules(data3(offList, TODAY)), ['DATA-3']);
  const future = clone(tinyDataset());
  (future.milestones[0] as (typeof future.milestones)[number]).link.checked = '2027-01-01';
  assert.deepEqual(rules(data3(future, TODAY)), ['DATA-3']);
});

test('DATA-4 rule: a published milestone that disappears, one listed twice, or a milestone not listed, fails', () => {
  assert.deepEqual(data4(tinyDataset()), []);
  const gone = clone(tinyDataset());
  gone.milestones.pop();
  assert.deepEqual(rules(data4(gone)), ['DATA-4']);
  const twice = clone(tinyDataset());
  twice.published.milestones.push('a');
  assert.deepEqual(rules(data4(twice)), ['DATA-4']);
  const unlisted = clone(tinyDataset());
  unlisted.published.milestones.pop();
  assert.deepEqual(data4(unlisted).map((v) => v.id), ['e'], 'a new milestone is appended to published-ids.json in the same change');
});

test('DATA-5 rule: an unknown family, a stray bucket, a missing headline and a default chain naming no milestone fail', () => {
  assert.deepEqual(data5(tinyDataset()), []);
  const cases: ((d: ReturnType<typeof tinyDataset>) => void)[] = [
    (d) => { (d.taxonomy.categories[0] as (typeof d.taxonomy.categories)[number]).family = 'Elsewhere'; },
    (d) => { (d.taxonomy.eras[0] as (typeof d.taxonomy.eras)[number]).to = '2030'; },
    (d) => { delete d.taxonomy.headlines['2018']; },
    (d) => { d.taxonomy.defaultChain = ['a', 'b', 'zzz']; },
  ];
  for (const breakIt of cases) {
    const data = clone(tinyDataset());
    breakIt(data);
    assert.deepEqual(rules(data5(data)), ['DATA-5']);
  }
});

test('DATA-6 rule: a host listed twice on the allow-list fails', () => {
  assert.deepEqual(data6(tinyDataset()), []);
  const twice = clone(tinyDataset());
  twice.sources.hosts.push({ host: 'example.org', why: ['card'] });
  assert.deepEqual(rules(data6(twice)), ['DATA-6']);
});

test('CC-4 rule: connections are only appended; removing, reordering or re-pointing one fails', () => {
  const base = tinyDataset().connections;
  const grown = [...clone(base), { ...clone(base[0] as (typeof base)[number]), id: 'a--c', target: 'c' }];
  assert.deepEqual(appendOnlyConnections(base, grown), []);
  assert.deepEqual(rules(appendOnlyConnections(base, base.slice(1))), ['CC-4']);
  assert.deepEqual(rules(appendOnlyConnections(base, [...base].reverse())), ['CC-4']);
  const repointed = clone(base);
  (repointed[0] as (typeof repointed)[number]).target = 'c';
  assert.deepEqual(rules(appendOnlyConnections(base, repointed)), ['CC-4']);
  const backfilled = clone(base);
  Object.assign((backfilled[0] as (typeof backfilled)[number]).evidence, { method: 'content-check', quote: 'q', pageSha256: 'a'.repeat(64) });
  assert.deepEqual(appendOnlyConnections(base, backfilled), [], 'evidence may be backfilled');
});

test('DATA-4 append-only: published ids are only appended', () => {
  assert.deepEqual(appendOnlyIds(['a', 'b'], ['a', 'b', 'c']), []);
  assert.deepEqual(rules(appendOnlyIds(['a', 'b'], ['b', 'a'])), ['DATA-4']);
  assert.deepEqual(rules(appendOnlyIds(['a', 'b'], ['a'])), ['DATA-4']);
});

test('CC-4 evidence: design-phase evidence is not edited, a relationship changes only with new evidence, and a rejected connection is verified again only with new evidence (and a newer reinstatement when it had one)', () => {
  const base = tinyDataset().connections;
  const edited = clone(base);
  (edited[0] as (typeof edited)[number]).evidence.note = 'A better paraphrase';
  assert.deepEqual(appendOnlyConnections(base, edited).map((v) => v.message), ['design-phase evidence was edited; replace it with new evidence (a quote and the page hash) instead']);
  const redated = clone(base);
  (redated[0] as (typeof redated)[number]).evidence.checked = '2027-01-01';
  assert.equal(appendOnlyConnections(base, redated).length, 1, 'even the check date of design-phase evidence is fixed');
  const relabelled = clone(base);
  (relabelled[1] as (typeof relabelled)[number]).relationship = 'method';
  assert.match(appendOnlyConnections(base, relabelled)[0]?.message ?? '', /relationship changed from "successor" to "method"/);
  const restated = clone(relabelled);
  Object.assign((restated[1] as (typeof restated)[number]).evidence, { method: 'content-check', quote: 'q', pageSha256: 'a'.repeat(64), checked: '2027-01-01' });
  assert.deepEqual(appendOnlyConnections(base, restated), [], 'a relationship may change with new evidence that states it');
  const redatedOnly = clone(restated);
  Object.assign(redatedOnly[1] as (typeof redatedOnly)[number], { relationship: 'successor' });
  (redatedOnly[1] as (typeof redatedOnly)[number]).evidence.checked = '2027-02-01';
  assert.match(appendOnlyConnections(restated, redatedOnly)[0]?.message ?? '', /relationship changed from "method" to "successor" without new evidence/, 'a new check date is not new evidence');
  const flipped = clone(base);
  (flipped[3] as (typeof flipped)[number]).status = 'verified';
  assert.match(appendOnlyConnections(base, flipped)[0]?.message ?? '', /rejected on main and is now verified without new evidence/);
  const dropped = clone(base);
  (dropped[0] as (typeof dropped)[number]).status = 'rejected';
  assert.deepEqual(appendOnlyConnections(base, dropped), [], 'a connection may be rejected when its page stops stating it');
  // A connection outside the 18 that was rejected can be verified again, on new evidence (it carries no reinstatement record: EV-4).
  const back = clone(dropped);
  Object.assign((back[0] as (typeof back)[number]), { status: 'verified' });
  assert.match(appendOnlyConnections(dropped, back)[0]?.message ?? '', /without new evidence/, 'not on the evidence that was rejected');
  Object.assign((back[0] as (typeof back)[number]).evidence, { method: 'content-check', quote: 'q2', pageSha256: 'b'.repeat(64), checked: '2027-03-01' });
  assert.deepEqual(appendOnlyConnections(dropped, back), [], 'verified again on new evidence');
  // A design-phase rejection that was reinstated, then rejected again, needs new evidence and a newer reinstatement.
  const again = clone(base);
  Object.assign(again[3] as (typeof again)[number], {
    evidence: { url: 'https://example.org/a', note: 'n', checked: '2027-01-02', method: 'content-check', quote: 'q3', pageSha256: 'c'.repeat(64) },
    reinstated: { date: '2027-01-02', approvedIn: 'https://github.com/lloydbrian/ai-timeline/pull/1', reason: 'the page states it' },
  });
  const reworded = clone(again);
  Object.assign(reworded[3] as (typeof reworded)[number], { status: 'verified', reinstated: { ...(again[3] as (typeof again)[number]).reinstated, reason: 'the page states it again' } });
  assert.match(appendOnlyConnections(again, reworded)[0]?.message ?? '', /without new evidence/, 'a reworded record is not new evidence');
  Object.assign((reworded[3] as (typeof reworded)[number]).evidence, { quote: 'q4', pageSha256: 'd'.repeat(64), checked: '2027-04-01' });
  assert.match(appendOnlyConnections(again, reworded)[0]?.message ?? '', /needs a new reinstatement record dated after/);
  Object.assign(reworded[3] as (typeof reworded)[number], { reinstated: { date: '2027-04-01', approvedIn: 'https://github.com/lloydbrian/ai-timeline/pull/2', reason: 'a new page states it' } });
  assert.deepEqual(appendOnlyConnections(again, reworded), [], 'new evidence and a newer reinstatement');
});

test('CC-4 chains: a chain number always names the same milestones, and is never dropped', () => {
  const base: ChainEntry[] = [
    { index: 0, status: 'live', nodes: ['a', 'b', 'c'], edges: ['a--b', 'b--c'], ctx: [], years: [2010, 2012, 2014] },
    { index: 1, status: 'live', nodes: ['b', 'c', 'd'], edges: ['b--c', 'c--d'], ctx: [], years: [2012, 2014, 2016] },
  ];
  const retired: ChainEntry[] = [{ index: 0, status: 'retired', nodes: ['a', 'b', 'c'] }, clone(base[1] as ChainEntry)];
  assert.deepEqual(appendOnlyChains(base, [...retired, { index: 2, status: 'retired', nodes: ['x', 'y', 'z'] }]), [], 'retiring and adding are allowed');
  assert.deepEqual(rules(appendOnlyChains(base, [base[1] as ChainEntry, base[0] as ChainEntry])), ['CC-4'], 'renumbered');
  assert.deepEqual(rules(appendOnlyChains(base, base.slice(0, 1))), ['CC-4'], 'dropped');
});
