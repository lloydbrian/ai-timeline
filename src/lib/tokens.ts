/**
 * Reads custom properties (--name: value) from a token stylesheet, per theme.
 * The token files use the approved design's layout (reference/design/tokens.css):
 *   :root, [data-theme=light] { ... }   the light theme (and the default)
 *   [data-theme=dark] { ... }           the dark theme
 *   :root { ... }                       values shared by both themes
 * Used by the token value test, the contrast test and check-drift.mjs.
 */
export type Theme = 'light' | 'dark';

export interface TokenSet {
  light: Map<string, string>;
  dark: Map<string, string>;
}

const BLOCK = /([^{}]+)\{([^{}]*)\}/g;
const DECLARATION = /(--[a-zA-Z0-9-]+)\s*:\s*([^;]+?)\s*(?:;|$)/g;

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

export function readTokens(css: string): TokenSet {
  const tokens: TokenSet = { light: new Map(), dark: new Map() };
  for (const block of stripComments(css).matchAll(BLOCK)) {
    const selector = (block[1] ?? '').replace(/\s+/g, '');
    const parts = selector.split(',');
    const dark = parts.includes('[data-theme=dark]');
    const light = parts.includes('[data-theme=light]') || parts.includes(':root');
    if (!dark && !light) continue; // a component rule, not a token block
    for (const decl of (block[2] ?? '').matchAll(DECLARATION)) {
      const name = decl[1] as string;
      const value = (decl[2] as string).trim();
      if (light) tokens.light.set(name, value);
      if (dark) tokens.dark.set(name, value);
      // A ":root" block without a theme selector holds values both themes share.
      if (light && !dark && parts.length === 1 && parts[0] === ':root') tokens.dark.set(name, value);
    }
  }
  return tokens;
}

/** Only the tokens whose names start with the prefix, e.g. "--lbt-". */
export function withPrefix(tokens: TokenSet, prefix: string): TokenSet {
  const pick = (m: Map<string, string>) => new Map([...m].filter(([k]) => k.startsWith(prefix)));
  return { light: pick(tokens.light), dark: pick(tokens.dark) };
}
