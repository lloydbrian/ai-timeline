/** A small, valid dataset for rule tests: each test breaks one thing and expects that rule to report it. */
import type { Connection, Dataset, Milestone } from '../../src/lib/schema.ts';
import type { RejectedBaseline, SeedEvidence } from '../../src/lib/evidence.ts';

export const TODAY = '2026-12-01';

function milestone(slug: string, name: string, year: number): Milestone {
  return {
    slug,
    name,
    aliases: [],
    category: 'research',
    org: 'Example Lab',
    date: { year },
    type: 'Paper',
    description: `${name}, a milestone.`,
    url: `https://example.org/${slug}`,
    link: { status: 'verified', checked: TODAY },
  };
}

function connection(source: string, target: string, status: 'verified' | 'rejected' = 'verified'): Connection {
  return {
    id: `${source}--${target}`,
    source,
    target,
    relationship: 'successor',
    status,
    evidence: { url: `https://example.org/${target}`, note: `${target} builds on ${source}`, checked: TODAY, method: 'design-phase' },
  };
}

/** a (2010) -> b (2012) -> c (2014) -> d (2016); e (2018) has one rejected connection from d. */
export function tinyDataset(): Dataset {
  return {
    milestones: [
      milestone('a', 'Alpha', 2010),
      milestone('b', 'Beta', 2012),
      milestone('c', 'Gamma', 2014),
      milestone('d', 'Delta', 2016),
      milestone('e', 'Epsilon', 2018),
    ],
    connections: [connection('a', 'b'), connection('b', 'c'), connection('c', 'd'), connection('d', 'e', 'rejected')],
    taxonomy: {
      schemaVersion: 1,
      families: ['Foundations'],
      categories: [{ slug: 'research', name: 'Research', family: 'Foundations', color: '#334155' }],
      eras: [{ slug: 'early', label: 'Early', from: '2010', to: '2018', color: '#0F172A', blurb: 'The early years.' }],
      buckets: ['2010', '2018'],
      headlines: { '2010': 'It begins.', '2018': 'It grows.' },
      relationships: [{ id: 'successor', label: 'successor' }],
      types: ['Paper'],
      defaultChain: ['a', 'b', 'c', 'd'],
    },
    sources: { schemaVersion: 1, hosts: [{ host: 'example.org', why: ['card', 'evidence'] }] },
    published: { schemaVersion: 1, milestones: ['a', 'b', 'c', 'd', 'e'] },
  };
}

/** The design-phase record of tinyDataset's connections, as the import writes it. */
export function tinySeed(data: Dataset = tinyDataset()): SeedEvidence[] {
  return data.connections.map((c) => ({ id: c.id, status: c.status, url: c.evidence.url, note: c.evidence.note }));
}

export function tinyRejected(): RejectedBaseline[] {
  return [{ id: 'd--e', rejectedOn: TODAY, url: 'https://example.org/e' }];
}

export function clone<T>(value: T): T {
  return structuredClone(value);
}
