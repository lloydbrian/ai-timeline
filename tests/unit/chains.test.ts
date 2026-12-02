import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildChains, canonicalInput, findChain, numberChains, type Chain, type GraphEdge, type GraphNode } from '../../src/lib/chains.ts';
import type { ChainEntry } from '../../src/lib/schema.ts';
import { slug } from '../../src/lib/slug.ts';

interface SeedGraph {
  nodes: { name: string; year: number }[];
  edges: [string, string, string][];
}
interface Reference {
  count: number;
  defaultIndex: number;
  chains: { chain: string[]; ctx: [number, number][] }[];
}

const seed = JSON.parse(readFileSync('tests/fixtures/seed-graph.json', 'utf8')) as SeedGraph;
const reference = JSON.parse(readFileSync('tests/fixtures/reference-chains.json', 'utf8')) as Reference;

/** The reference page's data, as the builder's input (ids are slugs, as in data/). */
function seedGraph(flip?: (status: string) => string): { nodes: GraphNode[]; edges: GraphEdge[] } {
  return {
    nodes: seed.nodes.map((n) => ({ id: slug(n.name), name: n.name, year: n.year })),
    edges: seed.edges.map(([s, t, status]) => ({
      id: `${slug(s)}--${slug(t)}`,
      source: slug(s),
      target: slug(t),
      verified: (flip ? flip(status) : status) === 'Verified',
    })),
  };
}

const nameOf = new Map(seed.nodes.map((n) => [slug(n.name), n.name]));
const verifiedIds = new Set(seedGraph().edges.filter((e) => e.verified).map((e) => e.id));
const chains = (() => {
  const g = seedGraph();
  return buildChains(g.nodes, g.edges);
})();

test('T2 golden: the builder gives the reference implementation\'s 44 chains, in its order, with its background branches (5.4)', () => {
  assert.equal(reference.count, 44);
  assert.equal(chains.length, reference.chains.length);
  chains.forEach((chain, i) => {
    const expected = reference.chains[i];
    assert.ok(expected);
    assert.deepEqual(chain.nodes.map((id) => nameOf.get(id)), expected.chain, `chain ${i}`);
    assert.deepEqual(chain.ctx.map(([n, d]) => [n, d]), expected.ctx, `chain ${i} background`);
  });
});

test('T2 default: chain 38 is Transformer > GPT-2 > GPT-3 > InstructGPT / RLHF, as on the approved screenshots', () => {
  assert.equal(reference.defaultIndex, 38);
  const found = findChain(chains, ['transformer', 'gpt-2', 'gpt-3', 'instructgpt-rlhf']);
  assert.equal(found?.index, 38);
});

test('T1 verified only: rejected connections never appear in a chain or a background branch', () => {
  for (const chain of chains) {
    for (const id of [...chain.edges, ...chain.ctx.map((b) => b[2])]) assert.ok(verifiedIds.has(id), `${id} in chain ${chain.index}`);
  }
});

test('T1 rejected: a rejected connection that would make a chain or a branch is never followed', () => {
  const rejectedOnly = seedGraph(() => 'Rejected');
  assert.equal(buildChains(rejectedOnly.nodes, rejectedOnly.edges).length, 0);
  // a > b > d is a chain; b > c is rejected, and would otherwise make a > b > c a chain and a branch of a > b > d.
  const nodes: GraphNode[] = [
    { id: 'a', name: 'A', year: 2010 },
    { id: 'b', name: 'B', year: 2012 },
    { id: 'c', name: 'C', year: 2014 },
    { id: 'd', name: 'D', year: 2014 },
  ];
  const edges: GraphEdge[] = [
    { id: 'a--b', source: 'a', target: 'b', verified: true },
    { id: 'b--c', source: 'b', target: 'c', verified: false },
    { id: 'b--d', source: 'b', target: 'd', verified: true },
  ];
  const built = buildChains(nodes, edges);
  assert.deepEqual(built.map((c) => c.nodes), [['a', 'b', 'd']]);
  assert.deepEqual(built[0]?.ctx, [], 'the rejected connection is not a background branch');
});

test('T2 shape: every chain is 3 to 4 milestones, follows connections forward, and spans at least 3 years', () => {
  const edges = new Map(seedGraph().edges.filter((e) => e.verified).map((e) => [e.id, e]));
  for (const chain of chains) {
    assert.ok(chain.nodes.length >= 3 && chain.nodes.length <= 4, `chain ${chain.index} length`);
    assert.equal(chain.edges.length, chain.nodes.length - 1);
    chain.edges.forEach((id, i) => {
      const edge = edges.get(id);
      assert.ok(edge, id);
      assert.equal(edge.source, chain.nodes[i]);
      assert.equal(edge.target, chain.nodes[i + 1]);
    });
    const years = chain.years;
    assert.ok((years[years.length - 1] as number) - (years[0] as number) >= 3, `chain ${chain.index} span`);
    assert.equal(new Set(chain.nodes).size, chain.nodes.length, `chain ${chain.index} repeats a milestone`);
  }
});

test('T3 background: at most 5 branches, each a verified connection of a chain milestone to one outside it', () => {
  const edges = new Map(seedGraph().edges.filter((e) => e.verified).map((e) => [e.id, e]));
  for (const chain of chains) {
    // The contract's number (T3), not the builder's constant: a test must not move with the code it checks.
    assert.ok(chain.ctx.length <= 5, `chain ${chain.index} has ${chain.ctx.length}`);
    for (const [i, direction, id] of chain.ctx) {
      const edge = edges.get(id);
      assert.ok(edge, id);
      const at = chain.nodes[i];
      if (direction === 1) assert.ok(edge.source === at && !chain.nodes.includes(edge.target));
      else assert.ok(edge.target === at && !chain.nodes.includes(edge.source));
    }
  }
});

test('T2 order: sources are taken in UTF-16 order of names, not of slugs', () => {
  // "RT-1" sorts before "ReAct" by name (T < e) but after it by slug (rt-1 > react).
  const nodes: GraphNode[] = [
    { id: 'react', name: 'ReAct', year: 2010 },
    { id: 'rt-1', name: 'RT-1', year: 2010 },
    { id: 'x', name: 'X', year: 2012 },
    { id: 'y', name: 'Y', year: 2014 },
  ];
  const edges: GraphEdge[] = [
    { id: 'react--x', source: 'react', target: 'x', verified: true },
    { id: 'rt-1--x', source: 'rt-1', target: 'x', verified: true },
    { id: 'x--y', source: 'x', target: 'y', verified: true },
  ];
  assert.deepEqual(buildChains(nodes, edges).map((c) => c.nodes[0]), ['rt-1', 'react']);
});

test('T2 unknown milestone: a verified connection to a missing milestone stops the build', () => {
  assert.throws(() => buildChains([{ id: 'a', name: 'A', year: 2010 }], [{ id: 'a--b', source: 'a', target: 'b', verified: true }]), /not a milestone/);
});

test('T12 input: the chains record exactly the milestones and verified connections they were built from', () => {
  const nodes: GraphNode[] = [{ id: 'a', name: 'A', year: 2010 }, { id: 'b', name: 'B', year: 2012 }];
  const edges: GraphEdge[] = [
    { id: 'a--b', source: 'a', target: 'b', verified: true },
    { id: 'b--a', source: 'b', target: 'a', verified: false },
  ];
  assert.equal(canonicalInput(nodes, edges), '{"nodes":[["a","A",2010],["b","B",2012]],"edges":[["a--b","a","b"]]}');
});

/** A built chain with the given milestones (the builder's other fields do not matter here). */
function built(...nodes: string[]): Chain {
  return { index: 0, nodes, edges: nodes.slice(1).map((n, i) => `${nodes[i]}--${n}`), ctx: [], years: nodes.map((_, i) => 2010 + 2 * i) };
}
const ids = (list: ChainEntry[]) => list.map((c) => `${c.index}:${c.status}:${c.nodes.join('>')}`);

test('T12 numbers: chain numbers are append-only; kept, then new ones after, a lost chain retired and never reused (ADR-007)', () => {
  const first = numberChains([built('a', 'b', 'c'), built('b', 'c', 'd')]);
  assert.deepEqual(ids(first), ['0:live:a>b>c', '1:live:b>c>d']);
  // A new chain that the builder finds first still takes the next number.
  const grown = numberChains([built('0', 'a', 'b'), built('a', 'b', 'c'), built('b', 'c', 'd')], first);
  assert.deepEqual(ids(grown), ['0:live:a>b>c', '1:live:b>c>d', '2:live:0>a>b']);
  // A chain that is no longer built keeps its number, retired; it comes back under the same number.
  const lost = numberChains([built('0', 'a', 'b'), built('b', 'c', 'd')], grown);
  assert.deepEqual(ids(lost), ['0:retired:a>b>c', '1:live:b>c>d', '2:live:0>a>b']);
  assert.deepEqual(Object.keys(lost[0] as object).sort(), ['index', 'nodes', 'status']);
  const back = numberChains([built('a', 'b', 'c'), built('0', 'a', 'b'), built('b', 'c', 'd')], lost);
  assert.deepEqual(ids(back), ['0:live:a>b>c', '1:live:b>c>d', '2:live:0>a>b']);
  // Numbering an unchanged build again changes nothing.
  assert.deepEqual(numberChains([built('0', 'a', 'b'), built('a', 'b', 'c'), built('b', 'c', 'd')], back), back);
  // Earlier numbers out of order, or one chain numbered twice, stop the build.
  assert.throws(() => numberChains([], [{ index: 1, status: 'retired', nodes: ['a', 'b', 'c'] }]), /must run 0, 1, 2/);
  assert.throws(() => numberChains([], [{ index: 0, status: 'retired', nodes: ['a', 'b', 'c'] }, { index: 1, status: 'retired', nodes: ['a', 'b', 'c'] }]), /twice/);
});
