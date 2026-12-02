/** The colour context of the contrast tests: the token files, the app colours and the taxonomy (Node only). */
import { labelShade } from '../../src/lib/contrast.ts';
import type { PairContext } from '../../src/lib/pairs.ts';
import { readTokens, type TokenSet } from '../../src/lib/tokens.ts';
import { slug } from '../../src/lib/slug.ts';
import type { Dataset } from '../../src/lib/schema.ts';
import { readText } from './repo.ts';

export const TOKEN_FILES = {
  family: 'packages/tokens/tokens.css',
  app: 'packages/tokens/app.css',
  pairs: 'packages/tokens/pairs.tsv',
  drift: 'packages/tokens/drift.json',
} as const;

export function loadTokens(): TokenSet {
  const family = readTokens(readText(TOKEN_FILES.family));
  const app = readTokens(readText(TOKEN_FILES.app));
  return {
    light: new Map([...family.light, ...app.light]),
    dark: new Map([...family.dark, ...app.dark]),
  };
}

export function pairContext(data: Pick<Dataset, 'taxonomy'>): PairContext {
  const tokens = loadTokens();
  const tiers = [...tokens.light]
    .filter(([name]) => name.startsWith('--app-tier-'))
    .map(([name, color]) => ({ slug: slug(name.slice('--app-tier-'.length)), color }));
  return {
    tokens,
    lanes: data.taxonomy.categories.map((c) => ({ slug: c.slug, color: c.color, label: labelShade(c.color) })),
    tiers,
    eras: data.taxonomy.eras.map((e) => ({ slug: e.slug, color: e.color })),
  };
}
