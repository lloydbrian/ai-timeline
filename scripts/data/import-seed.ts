/**
 * One-time import of the design phase's data into data/*.json (ADR-003), kept
 * as the record of how the data was made. It never overwrites: every file that
 * already exists must be identical, or the import stops before writing anything.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import * as z from 'zod';
import { cli, refuse } from '../lib/cli.ts';
import { FILES, ROOT, exists, readText, stableJson, writeText } from '../lib/repo.ts';
import { parseWhen } from '../../src/lib/dates.ts';
import { slug } from '../../src/lib/slug.ts';
import { ConnectionsFile, MilestonesFile, PublishedIdsFile, SourcesFile, TaxonomyFile } from '../../src/lib/schema.ts';

const USAGE = `
Usage: node scripts/data/import-seed.ts --seed DIR [--apply] [--help]

Reads the design phase's timeline-data.json and lineage-edges.json from DIR
(the hand-off's reference/data/) and writes the repository's data files:
  ${FILES.milestones}, ${FILES.connections}, ${FILES.taxonomy},
  ${FILES.sources}, ${FILES.published},
  and the fixed test oracles ${FILES.seedEvidence} and ${FILES.rejected}.

Without --apply it is a dry run: it reports what it would write and changes nothing.
With --apply it writes each file that does not exist yet. A file that exists and
is identical is left alone. If any file exists and differs, the import stops and
writes nothing at all (exit 1), because the data is only appended to after the import.

Exit: 0 done (or nothing to do); 1 a file differs; 2 bad input, including a seed
      that cannot be read or does not match the expected shape.
`;

// The chain shown without JavaScript (design addendum, T10).
const DEFAULT_CHAIN = ['Transformer', 'GPT-2', 'GPT-3', 'InstructGPT / RLHF'];

const SeedNode = z.object({
  name: z.string(), cat: z.string(), org: z.string(), year: z.int(), when: z.string(),
  type: z.string(), desc: z.string(), url: z.string(), status: z.enum(['Verified', 'Manual check']),
});
const SeedTimeline = z.object({
  categories: z.array(z.object({ name: z.string(), family: z.string(), color: z.string() })),
  eras: z.array(z.object({ label: z.string(), from: z.string(), to: z.string(), color: z.string(), blurb: z.string() })),
  nodes: z.array(SeedNode),
  headlines: z.record(z.string(), z.string()),
  buckets: z.array(z.string()),
  verified: z.iso.date(),
});
const SeedEdges = z.array(z.object({
  source: z.string(), target: z.string(), relationship: z.string(), status: z.enum(['Verified', 'Rejected']),
  evidence_url: z.string(), evidence_note: z.string(), checked: z.iso.date(),
}));

const options = cli(USAGE, { seed: { type: 'string' }, apply: { type: 'boolean' } });
if (!options.seed) refuse('--seed DIR is required');
const seedDir = resolve(options.seed);

function readSeed(name: string): { value: unknown; sha256: string } {
  const bytes = readFileSync(join(seedDir, name));
  return { value: JSON.parse(bytes.toString('utf8')), sha256: createHash('sha256').update(bytes).digest('hex') };
}

// Messages name files relative to the repository: absolute paths can name the person's home folder.
const shown = relative(ROOT, seedDir) || '.';
let timelineRaw: ReturnType<typeof readSeed>;
let edgesRaw: ReturnType<typeof readSeed>;
try {
  timelineRaw = readSeed('timeline-data.json');
  edgesRaw = readSeed('lineage-edges.json');
} catch (error) {
  const code = (error as NodeJS.ErrnoException).code;
  refuse(`cannot read the seed in ${shown}: ${code ?? (error instanceof SyntaxError ? 'not valid JSON' : 'unreadable')}`);
}
function seedShape<T extends z.ZodType>(schema: T, value: unknown, name: string): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) refuse(`${name} in ${shown} is not the design phase's format:\n${z.prettifyError(result.error)}`);
  return result.data;
}
const timeline = seedShape(SeedTimeline, timelineRaw.value, 'timeline-data.json');
const edges = seedShape(SeedEdges, edgesRaw.value, 'lineage-edges.json');

const hex = (c: string) => '#' + c.replace(/^#/, '').toUpperCase();
function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    refuse(`"${url}" in the seed is not a URL`);
  }
}
/** A value the data schema refuses is bad input (exit 2), reported without a stack trace. */
function valid<T>(schema: z.ZodType<T>, value: unknown, file: string): T {
  const result = schema.safeParse(value);
  if (!result.success) refuse(`the seed would make an invalid ${file}:\n${z.prettifyError(result.error)}`);
  return result.data;
}
const unique = <T>(list: T[]) => [...new Set(list)];

const slugOf = new Map<string, string>();
for (const n of timeline.nodes) {
  if (slugOf.has(n.name)) refuse(`the seed has two milestones named "${n.name}"`);
  slugOf.set(n.name, slug(n.name));
}
const milestoneSlug = (name: string) => slugOf.get(name) ?? refuse(`a connection names "${name}", which is not a milestone`);

const milestones = timeline.nodes.map((n) => {
  let date: ReturnType<typeof parseWhen>;
  try {
    date = parseWhen(n.when);
  } catch {
    refuse(`"${n.name}": "${n.when}" is not a date the seed format allows`);
  }
  if (date.year !== n.year) refuse(`"${n.name}": year ${n.year} does not match "${n.when}"`);
  return {
    slug: milestoneSlug(n.name),
    name: n.name,
    aliases: [] as string[],
    category: slug(n.cat),
    org: n.org,
    date: date.month === undefined ? { year: date.year } : { year: date.year, month: date.month },
    type: n.type,
    description: n.desc,
    url: n.url,
    link: { status: n.status === 'Verified' ? 'verified' : 'manual-check', checked: timeline.verified },
  };
});

const connections = edges.map((e) => {
  const source = milestoneSlug(e.source);
  const target = milestoneSlug(e.target);
  return {
    id: `${source}--${target}`,
    source,
    target,
    relationship: slug(e.relationship),
    status: e.status === 'Verified' ? 'verified' : 'rejected',
    evidence: { url: e.evidence_url, note: e.evidence_note, checked: e.checked, method: 'design-phase' },
  };
});

const taxonomy = {
  schemaVersion: 1,
  families: unique(timeline.categories.map((c) => c.family)),
  categories: timeline.categories.map((c) => ({ slug: slug(c.name), name: c.name, family: c.family, color: hex(c.color) })),
  eras: timeline.eras.map((e) => ({ slug: slug(e.label), label: e.label, from: e.from, to: e.to, color: hex(e.color), blurb: e.blurb })),
  buckets: timeline.buckets,
  headlines: timeline.headlines,
  relationships: unique(edges.map((e) => e.relationship)).map((label) => ({ id: slug(label), label })),
  types: unique(timeline.nodes.map((n) => n.type)),
  defaultChain: DEFAULT_CHAIN.map(milestoneSlug),
};

// The allow-list (D7): every card's host, and every host behind verified evidence.
const why = new Map<string, Set<'card' | 'evidence'>>();
const mark = (host: string, reason: 'card' | 'evidence') => (why.get(host) ?? why.set(host, new Set()).get(host))?.add(reason);
for (const n of timeline.nodes) mark(hostOf(n.url), 'card');
for (const e of edges) if (e.status === 'Verified') mark(hostOf(e.evidence_url), 'evidence');
const sources = {
  schemaVersion: 1,
  hosts: [...why.keys()].sort().map((host) => ({ host, why: (['card', 'evidence'] as const).filter((r) => why.get(host)?.has(r)) })),
};

const outputs: [string, unknown][] = [
  [FILES.milestones, valid(MilestonesFile, { schemaVersion: 1, milestones }, FILES.milestones)],
  [FILES.connections, valid(ConnectionsFile, { schemaVersion: 1, connections }, FILES.connections)],
  [FILES.taxonomy, valid(TaxonomyFile, taxonomy, FILES.taxonomy)],
  [FILES.sources, valid(SourcesFile, sources, FILES.sources)],
  [FILES.published, valid(PublishedIdsFile, { schemaVersion: 1, milestones: milestones.map((m) => m.slug) }, FILES.published)],
  [FILES.seedEvidence, {
    schemaVersion: 1,
    about: 'The design phase evidence of every seed connection, fixed at import (ADR-003, EV-5). Never edited.',
    seedSha256: edgesRaw.sha256,
    connections: connections.map((c) => ({ id: c.id, status: c.status, url: c.evidence.url, note: c.evidence.note })),
  }],
  [FILES.rejected, {
    schemaVersion: 1,
    about: 'The 18 connections rejected in the design phase, fixed at import (ADR-003, EV-4). Never edited.',
    seedSha256: edgesRaw.sha256,
    connections: connections.filter((c) => c.status === 'rejected').map((c) => ({ id: c.id, rejectedOn: c.evidence.checked, url: c.evidence.url })),
  }],
];

const verified = connections.filter((c) => c.status === 'verified').length;
console.log(`Seed: ${shown}`);
console.log(`  timeline-data.json  sha256 ${timelineRaw.sha256}`);
console.log(`  lineage-edges.json  sha256 ${edgesRaw.sha256}`);
console.log(
  `Read ${milestones.length} milestones, ${taxonomy.categories.length} categories, ` +
  `${new Set(milestones.map((m) => m.org)).size} organizations, ${connections.length} connections ` +
  `(${verified} verified, ${connections.length - verified} rejected), ${sources.hosts.length} allowed hosts.`,
);

// First compare every file; only when none differs is anything written.
const differs: string[] = [];
const missing: [string, string][] = [];
for (const [path, value] of outputs) {
  const text = stableJson(value);
  if (!exists(path)) missing.push([path, text]);
  else if (readText(path) === text) console.log(`  unchanged  ${path}`);
  else {
    differs.push(path);
    console.log(`  DIFFERS    ${path}  (exists with other content; the import never overwrites)`);
  }
}
if (differs.length > 0) {
  console.error(`${differs.length} file(s) differ from the import; nothing was written.`);
  process.exit(1);
}
for (const [path, text] of missing) {
  if (options.apply) {
    writeText(path, text, ROOT);
    console.log(`  written    ${path}`);
  } else console.log(`  would write ${path}`);
}
if (!options.apply) console.log('Dry run: nothing was written. Run again with --apply to write.');
