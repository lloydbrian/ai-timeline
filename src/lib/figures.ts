/**
 * The figures line under the title (EV-8): computed from the data, never typed.
 * "197 milestones · 15 categories · 95 organizations · 107 sourced connections · updated 2026-12-01"
 */
import type { Dataset, Figures } from './schema.ts';

export function computeFigures(data: Pick<Dataset, 'milestones' | 'connections' | 'taxonomy'>): Figures {
  const verified = data.connections.filter((c) => c.status === 'verified');
  const organizations = new Set(data.milestones.map((m) => m.org)).size;
  const dates = [...data.milestones.map((m) => m.link.checked), ...verified.map((c) => c.evidence.checked)].sort();
  const updated = dates[dates.length - 1];
  if (updated === undefined) throw new Error('no check dates: the data has no milestones');
  const figures = {
    milestones: data.milestones.length,
    categories: data.taxonomy.categories.length,
    organizations,
    sourcedConnections: verified.length,
    updated,
  };
  return {
    schemaVersion: 1,
    ...figures,
    line:
      `${figures.milestones} milestones · ${figures.categories} categories · ` +
      `${figures.organizations} organizations · ${figures.sourcedConnections} sourced connections · updated ${updated}`,
  };
}
