/**
 * The lineage thread's chains, built at build time (T12) with the algorithm of
 * the approved design's reference implementation (reference/design/lineage-hero.js,
 * in the private design package), unchanged (ADR-003):
 *
 * - only verified connections are followed (the evidence rule, T1);
 * - a chain is 3 or 4 milestones, following connections forward, spanning at
 *   least 3 years (T2); the search stops at 4;
 * - the search starts from each milestone that has a verified connection, taken
 *   in UTF-16 code-unit order of their NAMES (the reference sorts its name keys),
 *   and follows each milestone's connections in file order;
 * - each chain carries up to 5 background branches (T3): for each of its
 *   milestones in turn, the later neighbours outside the chain, then the
 *   earlier ones.
 *
 * Chain numbers are append-only (ADR-007, D23): numberChains() keeps every number
 * the previous chains.json gave out, numbers new chains after them in the order
 * above, and retires a chain that is no longer built; a number is never reused for
 * another chain. The 44 design-phase chains are therefore numbered as in the
 * reference, and ?chain=38 keeps meaning the same chain.
 */
import type { ChainEntry, Dataset, LiveChain } from './schema.ts';

export interface GraphNode {
  id: string;
  name: string;
  year: number;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  verified: boolean;
}

/** A background branch: [index of the chain milestone, 1 later or 0 earlier, connection id]. */
export type ContextBranch = [number, 0 | 1, string];

export interface Chain {
  index: number;
  nodes: string[];
  edges: string[];
  ctx: ContextBranch[];
  years: number[];
}

export const MIN_LENGTH = 3;
export const MAX_LENGTH = 4;
export const MIN_SPAN_YEARS = 3;
export const MAX_CONTEXT = 5;

export const ORDER_NOTE =
  'Numbers are append-only (ADR-007): earlier numbers are kept, new chains are numbered after them, and a chain ' +
  'that is no longer built is retired, its number never reused. New chains are found depth-first from each ' +
  'milestone with a verified connection, taken in UTF-16 order of milestone names, connections followed in file ' +
  'order; 3 to 4 milestones spanning at least 3 years (ADR-003).';

interface Step {
  to: string;
  edge: string;
}

/** Plain string order by UTF-16 code units, as Array.prototype.sort() does by default. */
function utf16(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function push(map: Map<string, Step[]>, key: string, step: Step): void {
  const list = map.get(key);
  if (list) list.push(step);
  else map.set(key, [step]);
}

export function buildChains(nodes: readonly GraphNode[], edges: readonly GraphEdge[]): Chain[] {
  const byId = new Map<string, GraphNode>();
  for (const node of nodes) byId.set(node.id, node);
  const node = (id: string): GraphNode => {
    const found = byId.get(id);
    if (!found) throw new Error(`a connection names "${id}", which is not a milestone`);
    return found;
  };

  const down = new Map<string, Step[]>();
  const up = new Map<string, Step[]>();
  for (const edge of edges) {
    if (!edge.verified) continue; // the evidence rule: rejected connections are never drawn
    node(edge.source);
    node(edge.target);
    push(down, edge.source, { to: edge.target, edge: edge.id });
    push(up, edge.target, { to: edge.source, edge: edge.id });
  }

  const found: { nodes: string[]; edges: string[] }[] = [];
  const seen = new Set<string>();
  const search = (path: string[], via: string[]): void => {
    const first = path[0] as string;
    const last = path[path.length - 1] as string;
    if (path.length >= MIN_LENGTH && node(last).year - node(first).year >= MIN_SPAN_YEARS) {
      const key = path.join('|');
      if (!seen.has(key)) {
        seen.add(key);
        found.push({ nodes: path.slice(), edges: via.slice() });
      }
    }
    if (path.length === MAX_LENGTH) return;
    for (const step of down.get(last) ?? []) {
      if (!path.includes(step.to)) search([...path, step.to], [...via, step.edge]);
    }
  };

  const sources = [...down.keys()].sort((a, b) => utf16(node(a).name, node(b).name));
  for (const source of sources) search([source], []);

  return found.map((chain, index) => {
    const ctx: ContextBranch[] = [];
    chain.nodes.forEach((id, i) => {
      for (const step of down.get(id) ?? []) if (!chain.nodes.includes(step.to)) ctx.push([i, 1, step.edge]);
      for (const step of up.get(id) ?? []) if (!chain.nodes.includes(step.to)) ctx.push([i, 0, step.edge]);
    });
    return {
      index,
      nodes: chain.nodes,
      edges: chain.edges,
      ctx: ctx.slice(0, MAX_CONTEXT),
      years: chain.nodes.map((id) => node(id).year),
    };
  });
}

/** The builder's input from the data files: milestones and connections in file order. */
export function graphOf(data: Pick<Dataset, 'milestones' | 'connections'>): { nodes: GraphNode[]; edges: GraphEdge[] } {
  return {
    nodes: data.milestones.map((m) => ({ id: m.slug, name: m.name, year: m.date.year })),
    edges: data.connections.map((c) => ({ id: c.id, source: c.source, target: c.target, verified: c.status === 'verified' })),
  };
}

/**
 * The exact input the chains depend on, as one string, so a generated chains
 * file records what it was built from (its SHA-256 is "from" in chains.json).
 */
export function canonicalInput(nodes: readonly GraphNode[], edges: readonly GraphEdge[]): string {
  return JSON.stringify({
    nodes: nodes.map((n) => [n.id, n.name, n.year]),
    edges: edges.filter((e) => e.verified).map((e) => [e.id, e.source, e.target]),
  });
}

/** Finds the chain whose milestones are exactly these, in this order. */
export function findChain<T extends { nodes: readonly string[] }>(chains: readonly T[], nodes: readonly string[]): T | undefined {
  return chains.find((c) => c.nodes.length === nodes.length && c.nodes.every((id, i) => id === nodes[i]));
}

/** The chains the thread can draw. */
export function liveChains(entries: readonly ChainEntry[]): LiveChain[] {
  return entries.filter((c): c is LiveChain => c.status === 'live');
}

/**
 * Append-only chain numbers (ADR-007). A chain is identified by its milestones
 * (connection ids follow from them). Every entry of the previous file keeps its
 * number: live while the builder still builds that chain, retired when it does not.
 * Chains the previous file did not have are numbered after it, in build order.
 */
export function numberChains(built: readonly Chain[], previous: readonly ChainEntry[] = []): ChainEntry[] {
  const key = (nodes: readonly string[]) => nodes.join('|');
  const byKey = new Map(built.map((c) => [key(c.nodes), c]));
  const live = (index: number, c: Chain): LiveChain => ({ index, status: 'live', nodes: c.nodes, edges: c.edges, ctx: c.ctx, years: c.years });
  const out: ChainEntry[] = [];
  const numbered = new Set<string>();
  previous.forEach((p, i) => {
    if (p.index !== i) throw new Error(`chains.json entry ${i} has number ${p.index}: numbers must run 0, 1, 2 and so on`);
    const k = key(p.nodes);
    if (numbered.has(k)) throw new Error(`chains.json numbers the chain ${p.nodes.join(' > ')} twice`);
    numbered.add(k);
    const now = byKey.get(k);
    out.push(now ? live(i, now) : { index: i, status: 'retired', nodes: [...p.nodes] });
  });
  for (const c of built) {
    const k = key(c.nodes);
    if (numbered.has(k)) continue;
    numbered.add(k);
    out.push(live(out.length, c));
  }
  return out;
}
