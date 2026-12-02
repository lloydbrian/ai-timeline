/**
 * Rules that tie the data files together (the schemas check each file alone).
 *
 * DATA-1  milestone slugs and names are unique
 * DATA-2  every category, type and relationship is in the taxonomy
 * DATA-3  every milestone links an https page on the allow-list, checked no later than today
 * DATA-4  every published slug still exists, once (a published /m/<slug>/ never disappears)
 * DATA-5  the taxonomy is consistent: families, buckets, eras, headlines, the default chain's milestones
 * DATA-6  the allow-list has each host once
 */
import type { Dataset } from './schema.ts';
import type { Violation } from './evidence.ts';

export function data1(data: Pick<Dataset, 'milestones'>): Violation[] {
  const out: Violation[] = [];
  const slugs = new Set<string>();
  const names = new Set<string>();
  for (const m of data.milestones) {
    if (slugs.has(m.slug)) out.push({ rule: 'DATA-1', id: m.slug, message: 'duplicate slug' });
    if (names.has(m.name)) out.push({ rule: 'DATA-1', id: m.slug, message: `duplicate name "${m.name}"` });
    slugs.add(m.slug);
    names.add(m.name);
  }
  return out;
}

export function data2(data: Pick<Dataset, 'milestones' | 'connections' | 'taxonomy'>): Violation[] {
  const out: Violation[] = [];
  const categories = new Set(data.taxonomy.categories.map((c) => c.slug));
  const types = new Set(data.taxonomy.types);
  const relationships = new Set(data.taxonomy.relationships.map((r) => r.id));
  for (const m of data.milestones) {
    if (!categories.has(m.category)) out.push({ rule: 'DATA-2', id: m.slug, message: `category "${m.category}" is not in the taxonomy` });
    if (!types.has(m.type)) out.push({ rule: 'DATA-2', id: m.slug, message: `type "${m.type}" is not in the taxonomy` });
  }
  for (const c of data.connections) {
    if (!relationships.has(c.relationship)) out.push({ rule: 'DATA-2', id: c.id, message: `relationship "${c.relationship}" is not in the taxonomy` });
  }
  return out;
}

export function data3(data: Pick<Dataset, 'milestones' | 'sources'>, today: string): Violation[] {
  const allowed = new Set(data.sources.hosts.map((h) => h.host));
  const out: Violation[] = [];
  for (const m of data.milestones) {
    const host = new URL(m.url).hostname.toLowerCase();
    if (!m.url.startsWith('https://')) out.push({ rule: 'DATA-3', id: m.slug, message: `link is not https: ${m.url}` });
    if (!allowed.has(host)) out.push({ rule: 'DATA-3', id: m.slug, message: `link host "${host}" is not on the allow-list` });
    if (m.link.checked > today) out.push({ rule: 'DATA-3', id: m.slug, message: `link check date ${m.link.checked} is in the future` });
  }
  return out;
}

export function data4(data: Pick<Dataset, 'milestones' | 'published'>): Violation[] {
  const slugs = new Set(data.milestones.map((m) => m.slug));
  const seen = new Set<string>();
  const out: Violation[] = [];
  for (const id of data.published.milestones) {
    if (seen.has(id)) out.push({ rule: 'DATA-4', id, message: 'listed twice in published-ids.json' });
    seen.add(id);
    if (!slugs.has(id)) out.push({ rule: 'DATA-4', id, message: 'was published and no longer exists; a published page never disappears' });
  }
  for (const m of data.milestones) {
    if (!seen.has(m.slug)) out.push({ rule: 'DATA-4', id: m.slug, message: 'is not in published-ids.json: append it in the same change, so its page is kept for good' });
  }
  return out;
}

export function data5(data: Pick<Dataset, 'milestones' | 'taxonomy'>): Violation[] {
  const t = data.taxonomy;
  const out: Violation[] = [];
  const v = (id: string, message: string) => out.push({ rule: 'DATA-5', id, message });
  const families = new Set(t.families);
  const buckets = new Set(t.buckets);
  for (const c of t.categories) if (!families.has(c.family)) v(c.slug, `family "${c.family}" is not in the families list`);
  const used = new Set(t.categories.map((c) => c.family));
  for (const f of t.families) if (!used.has(f)) v(f, 'family has no category');
  for (const e of t.eras) {
    if (!buckets.has(e.from)) v(e.slug, `era starts at "${e.from}", which is not a bucket`);
    if (!buckets.has(e.to)) v(e.slug, `era ends at "${e.to}", which is not a bucket`);
  }
  for (const b of t.buckets) if (!(b in t.headlines)) v(b, 'bucket has no headline');
  for (const key of Object.keys(t.headlines)) if (!buckets.has(key)) v(key, 'headline for a bucket that does not exist');
  const slugs = new Set(data.milestones.map((m) => m.slug));
  for (const id of t.defaultChain) if (!slugs.has(id)) v(id, 'the default chain names a milestone that does not exist');
  const catSlugs = new Set<string>();
  for (const c of t.categories) {
    if (catSlugs.has(c.slug)) v(c.slug, 'duplicate category slug');
    catSlugs.add(c.slug);
  }
  return out;
}

export function data6(data: Pick<Dataset, 'sources'>): Violation[] {
  const seen = new Set<string>();
  const out: Violation[] = [];
  for (const h of data.sources.hosts) {
    if (seen.has(h.host)) out.push({ rule: 'DATA-6', id: h.host, message: 'host listed twice' });
    seen.add(h.host);
  }
  return out;
}
