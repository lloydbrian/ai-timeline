/**
 * The evidence rule as code (ADR-003, D-40): a lineage connection is published
 * only with a fetched page that explicitly states the relationship. Each rule
 * returns its violations; the tests in tests/unit and tests/data name each rule,
 * and `npm run controls` breaks each one on purpose to see its test fail.
 *
 * EV-1  only verified connections reach the chains (chains.ts) and the data release (release())
 * EV-2  a verified connection cites an https page on the allow-list, a note, and a past check date
 * EV-3  both milestones exist; the source is not later than the target (by year); no self-links,
 *       duplicates or two-way pairs; the id is "<source>--<target>"
 * EV-4  the 18 rejected connections stay rejected unless reinstated with new, later evidence
 * EV-5  design-phase evidence is the seed's, unchanged; any other evidence quotes the page,
 *       naming the earlier milestone, and records the page's SHA-256
 * EV-6  every live chain and background branch is verified, and the default chain is a live chain
 * EV-7  (built pages, Phase 2) every thread, panel row and "Source" link on a page is verified
 * EV-8  the figures line is computed from the data (figures.ts)
 */
import type { ChainsData, Connection, Dataset, Release } from './schema.ts';
import { findChain, liveChains } from './chains.ts';

export interface Violation {
  rule: string;
  id: string;
  message: string;
}

/** A seed connection as the design phase left it (tests/fixtures/design-phase-evidence.json). */
export interface SeedEvidence {
  id: string;
  status: 'verified' | 'rejected';
  url: string;
  note: string;
}

/** One of the 18 connections rejected in the design phase (tests/fixtures/rejected-18.json). */
export interface RejectedBaseline {
  id: string;
  rejectedOn: string;
  url: string;
}

function hostOf(url: string): string {
  return new URL(url).hostname.toLowerCase();
}

function allowList(data: Pick<Dataset, 'sources'>): Set<string> {
  return new Set(data.sources.hosts.map((h) => h.host));
}

/** EV-1: what leaves the repository for others (the hub's data release) holds verified connections only. */
export function releaseConnections(connections: readonly Connection[]): Connection[] {
  return connections.filter((c) => c.status === 'verified');
}

/** EV-1: data/generated/release.json, the file the hub reads from a data release (docs/data-contract.md). */
export function release(data: Pick<Dataset, 'milestones' | 'connections'>): Release {
  return {
    schemaVersion: 1,
    milestones: data.milestones.map((m) => ({ slug: m.slug, name: m.name, year: m.date.year })),
    connections: releaseConnections(data.connections).map((c) => ({ id: c.id, source: c.source, target: c.target, relationship: c.relationship })),
  };
}

export function ev2(data: Pick<Dataset, 'connections' | 'sources'>, today: string): Violation[] {
  const allowed = allowList(data);
  const out: Violation[] = [];
  for (const c of data.connections) {
    if (c.status !== 'verified') continue;
    const v = (message: string) => out.push({ rule: 'EV-2', id: c.id, message });
    let host = '';
    try {
      host = hostOf(c.evidence.url);
    } catch {
      v(`evidence link "${c.evidence.url}" is not a URL`);
      continue;
    }
    if (!c.evidence.url.startsWith('https://')) v(`evidence link is not https: ${c.evidence.url}`);
    if (!allowed.has(host)) v(`evidence host "${host}" is not on the allow-list (data/sources.json)`);
    if (c.evidence.note.trim() === '') v('evidence note is empty');
    if (c.evidence.checked > today) v(`check date ${c.evidence.checked} is in the future (today ${today})`);
  }
  return out;
}

export function ev3(data: Pick<Dataset, 'connections' | 'milestones'>): Violation[] {
  const year = new Map(data.milestones.map((m) => [m.slug, m.date.year]));
  const out: Violation[] = [];
  const ids = new Set<string>();
  const pairs = new Set<string>();
  for (const c of data.connections) {
    const v = (message: string) => out.push({ rule: 'EV-3', id: c.id, message });
    if (c.id !== `${c.source}--${c.target}`) v(`id should be "${c.source}--${c.target}"`);
    if (ids.has(c.id)) v('duplicate id');
    ids.add(c.id);
    if (c.source === c.target) v('a milestone cannot connect to itself');
    const from = year.get(c.source);
    const to = year.get(c.target);
    if (from === undefined) v(`source "${c.source}" is not a milestone`);
    if (to === undefined) v(`target "${c.target}" is not a milestone`);
    if (from !== undefined && to !== undefined && from > to) v(`source (${from}) is later than target (${to})`);
    pairs.add(`${c.source}>${c.target}`);
  }
  for (const c of data.connections) {
    if (c.source < c.target && pairs.has(`${c.target}>${c.source}`)) {
      out.push({ rule: 'EV-3', id: c.id, message: `two-way pair with ${c.target}--${c.source}` });
    }
  }
  return out;
}

export function ev4(data: Pick<Dataset, 'connections'>, baseline: readonly RejectedBaseline[]): Violation[] {
  const byId = new Map(data.connections.map((c) => [c.id, c]));
  const rejected = new Map(baseline.map((b) => [b.id, b]));
  const out: Violation[] = [];
  if (rejected.size !== baseline.length) {
    out.push({ rule: 'EV-4', id: 'rejected-18.json', message: 'the baseline lists a connection twice; it must list each rejection once' });
  }
  for (const b of baseline) {
    const c = byId.get(b.id);
    const v = (message: string) => out.push({ rule: 'EV-4', id: b.id, message });
    if (!c) {
      v('a rejected connection was removed; it stays in the data so it is never proposed again');
      continue;
    }
    if (c.status === 'rejected') continue;
    if (!c.reinstated) {
      v('was rejected in the design phase and is now verified without a reinstatement record');
      continue;
    }
    if (c.reinstated.date <= b.rejectedOn) v(`reinstated on ${c.reinstated.date}, not after its rejection on ${b.rejectedOn}`);
    if (c.evidence.checked <= b.rejectedOn) v(`evidence checked on ${c.evidence.checked}, not after its rejection on ${b.rejectedOn}`);
    if (c.evidence.url === b.url && !c.evidence.quote) v('reinstated on the same page that was rejected, with no quote');
    if (c.evidence.method === 'design-phase') v('reinstated with design-phase evidence; new evidence is required');
  }
  for (const c of data.connections) {
    if (c.reinstated && !rejected.has(c.id)) {
      out.push({ rule: 'EV-4', id: c.id, message: 'has a reinstatement record but was never rejected' });
    }
  }
  return out;
}

function normalise(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

/** True when the text names this name as a whole word: "BERT" is not named by "RoBERTa", nor "GPT-3" by "GPT-3.5". */
function names(text: string, name: string): boolean {
  const escaped = normalise(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}(?![a-z0-9]|\\.[0-9])`).test(normalise(text));
}

export function ev5(data: Pick<Dataset, 'connections' | 'milestones'>, seed: readonly SeedEvidence[]): Violation[] {
  const seedById = new Map(seed.map((s) => [s.id, s]));
  const milestone = new Map(data.milestones.map((m) => [m.slug, m]));
  const out: Violation[] = [];
  for (const c of data.connections) {
    const v = (message: string) => out.push({ rule: 'EV-5', id: c.id, message });
    const e = c.evidence;
    if (e.method === 'design-phase') {
      const s = seedById.get(c.id);
      if (!s) v('design-phase evidence on a connection the design phase did not record; new connections need a quote');
      else if (s.url !== e.url || s.note !== e.note) v('design-phase evidence was changed; changed evidence needs a quote and a page hash');
      continue;
    }
    if (c.status !== 'verified') continue;
    if (!e.quote) v(`method "${e.method}" needs a verbatim quote from the page`);
    if (!e.pageSha256) v(`method "${e.method}" needs the fetched page's SHA-256`);
    const source = milestone.get(c.source);
    if (e.quote && source) {
      const quote = e.quote;
      if (![source.name, ...source.aliases].some((n) => names(quote, n))) {
        v(`the quote does not name the earlier milestone ("${source.name}") or one of its aliases`);
      }
    }
  }
  return out;
}

export function ev6(data: Pick<Dataset, 'connections' | 'taxonomy'>, chains: ChainsData): Violation[] {
  const status = new Map(data.connections.map((c) => [c.id, c.status]));
  const out: Violation[] = [];
  const live = liveChains(chains.chains);
  for (const chain of live) {
    const ids = [...chain.edges, ...chain.ctx.map((b) => b[2])];
    for (const id of ids) {
      if (status.get(id) !== 'verified') {
        out.push({ rule: 'EV-6', id, message: `chain ${chain.index} draws a connection that is not verified` });
      }
    }
  }
  if (!findChain(live, data.taxonomy.defaultChain)) {
    out.push({
      rule: 'EV-6',
      id: data.taxonomy.defaultChain.join(' > '),
      message: 'the default chain (taxonomy.defaultChain) is not one of the live chains',
    });
  }
  return out;
}
