/**
 * The shape of every data file (ADR-003). Cross-file rules (slugs that exist,
 * hosts on the allow-list, the evidence rule) are in integrity.ts and evidence.ts;
 * these schemas check each file on its own. docs/data-contract.md describes them.
 */
import * as z from 'zod';
import { SLUG_PATTERN } from './slug.ts';

export const Slug = z.string().regex(SLUG_PATTERN, 'a kebab-case slug');
export const IsoDate = z.iso.date();
export const HttpsUrl = z.url({ protocol: /^https$/ });
export const HexColor = z.string().regex(/^#[0-9A-F]{6}$/, 'an upper-case #RRGGBB colour');
export const Sha256 = z.string().regex(/^[0-9a-f]{64}$/, 'a lower-case SHA-256');
export const Bucket = z.string().regex(/^(<=)?\d{4}$/, 'a year, or "<=" and a year');
export const Hostname = z.string().regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/, 'a lower-case host name');

export const MilestoneDate = z.strictObject({
  year: z.int().min(1940).max(2100),
  month: z.optional(z.int().min(1).max(12)),
});

export const Milestone = z.strictObject({
  slug: Slug,
  name: z.string().min(1).max(80),
  aliases: z.array(z.string().min(1).max(80)),
  category: Slug,
  org: z.string().min(1).max(80),
  date: MilestoneDate,
  type: z.string().min(1).max(40),
  description: z.string().min(1).max(140),
  url: HttpsUrl,
  link: z.strictObject({
    status: z.enum(['verified', 'manual-check']),
    checked: IsoDate,
  }),
});

export const MilestonesFile = z.strictObject({
  schemaVersion: z.literal(1),
  milestones: z.array(Milestone).min(1),
});

export const EvidenceMethod = z.enum(['design-phase', 'content-check', 'manual']);

export const Evidence = z.strictObject({
  url: HttpsUrl,
  note: z.string().min(1).max(200),
  checked: IsoDate,
  method: EvidenceMethod,
  quote: z.optional(z.string().min(1).max(300)),
  pageSha256: z.optional(Sha256),
});

export const Reinstatement = z.strictObject({
  date: IsoDate,
  approvedIn: HttpsUrl,
  reason: z.string().min(1).max(300),
});

export const Connection = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*--[a-z0-9]+(?:-[a-z0-9]+)*$/, '"<source>--<target>"'),
  source: Slug,
  target: Slug,
  relationship: Slug,
  status: z.enum(['verified', 'rejected']),
  evidence: Evidence,
  reinstated: z.optional(Reinstatement),
});

export const ConnectionsFile = z.strictObject({
  schemaVersion: z.literal(1),
  connections: z.array(Connection).min(1),
});

export const Category = z.strictObject({
  slug: Slug,
  name: z.string().min(1).max(60),
  family: z.string().min(1).max(60),
  color: HexColor,
});

export const Era = z.strictObject({
  slug: Slug,
  label: z.string().min(1).max(60),
  from: Bucket,
  to: Bucket,
  color: HexColor,
  blurb: z.string().min(1).max(140),
});

export const TaxonomyFile = z.strictObject({
  schemaVersion: z.literal(1),
  families: z.array(z.string().min(1)).min(1),
  categories: z.array(Category).min(1),
  eras: z.array(Era).min(1),
  buckets: z.array(Bucket).min(1),
  headlines: z.record(Bucket, z.string().min(1).max(160)),
  relationships: z.array(z.strictObject({ id: Slug, label: z.string().min(1).max(40) })).min(1),
  types: z.array(z.string().min(1).max(40)).min(1),
  defaultChain: z.array(Slug).min(3).max(4),
});

export const SourcesFile = z.strictObject({
  schemaVersion: z.literal(1),
  hosts: z.array(z.strictObject({
    host: Hostname,
    why: z.array(z.enum(['card', 'evidence'])).min(1),
  })).min(1),
});

export const PublishedIdsFile = z.strictObject({
  schemaVersion: z.literal(1),
  milestones: z.array(Slug),
});

/** A chain the thread can draw: its milestones, its connections and up to 5 background branches. */
export const LiveChain = z.strictObject({
  index: z.int().min(0),
  status: z.literal('live'),
  nodes: z.array(Slug).min(3).max(4),
  edges: z.array(z.string().min(1)).min(2).max(3),
  ctx: z.array(z.tuple([z.int().min(0).max(3), z.union([z.literal(0), z.literal(1)]), z.string().min(1)])).max(5),
  years: z.array(z.int()).min(3).max(4),
});

/** A chain that lost a connection or no longer qualifies: its number is kept and never reused (ADR-007). */
export const RetiredChain = z.strictObject({
  index: z.int().min(0),
  status: z.literal('retired'),
  nodes: z.array(Slug).min(3).max(4),
});

export const ChainEntry = z.discriminatedUnion('status', [LiveChain, RetiredChain]);

export const ChainsFile = z.strictObject({
  schemaVersion: z.literal(1),
  from: Sha256,
  order: z.string().min(1),
  chains: z.array(ChainEntry).refine((list) => list.every((c, i) => c.index === i), 'chain numbers run 0, 1, 2 and so on, in order'),
});

/** What the hub reads from a data release (EV-1): milestones, and verified connections only. */
export const ReleaseFile = z.strictObject({
  schemaVersion: z.literal(1),
  milestones: z.array(z.strictObject({ slug: Slug, name: z.string().min(1).max(80), year: z.int() })),
  connections: z.array(z.strictObject({ id: z.string().min(1), source: Slug, target: Slug, relationship: Slug })),
});

export const FiguresFile = z.strictObject({
  schemaVersion: z.literal(1),
  milestones: z.int().min(0),
  categories: z.int().min(0),
  organizations: z.int().min(0),
  sourcedConnections: z.int().min(0),
  updated: IsoDate,
  line: z.string().min(1),
});

export type Milestone = z.infer<typeof Milestone>;
export type Connection = z.infer<typeof Connection>;
export type Taxonomy = z.infer<typeof TaxonomyFile>;
export type Sources = z.infer<typeof SourcesFile>;
export type PublishedIds = z.infer<typeof PublishedIdsFile>;
export type ChainsData = z.infer<typeof ChainsFile>;
export type ChainEntry = z.infer<typeof ChainEntry>;
export type LiveChain = z.infer<typeof LiveChain>;
export type RetiredChain = z.infer<typeof RetiredChain>;
export type Release = z.infer<typeof ReleaseFile>;
export type Figures = z.infer<typeof FiguresFile>;

/** Everything in data/ that is edited by people (the generated files are separate). */
export interface Dataset {
  milestones: Milestone[];
  connections: Connection[];
  taxonomy: Taxonomy;
  sources: Sources;
  published: PublishedIds;
}
