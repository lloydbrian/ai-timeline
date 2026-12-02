/**
 * The contrast pairs list (packages/tokens/pairs.tsv, ADR-005): every text and
 * UI colour pair the design uses, tested in both themes.
 *
 * Columns, tab-separated: id, theme (light | dark | both), text, background,
 * minimum ratio, where it is used. A colour is written as
 *   #RRGGBB                    a literal colour
 *   --name                     a token from tokens.css or app.css, in the row's theme
 *   lane.color | lane.label    each of the 15 lane colours, or the lane label background (D11)
 *   tier.color | era.color     each Influence tier colour, or each era colour
 *   mix(a, p, b)               CSS color-mix(in srgb, a p%, b); also text at opacity p over b
 * A row that names lanes, tiers or eras is checked once for each of them.
 */
import { contrast, mix, parseHex, toHex, type Rgb } from './contrast.ts';
import type { Theme, TokenSet } from './tokens.ts';

export interface PairRow {
  id: string;
  themes: Theme[];
  text: string;
  background: string;
  min: number;
  where: string;
  line: number;
}

export interface Swatch {
  slug: string;
  color: string;
  label?: string;
}

export interface PairContext {
  tokens: TokenSet;
  lanes: Swatch[];
  tiers: Swatch[];
  eras: Swatch[];
}

export interface PairResult {
  id: string;
  theme: Theme;
  text: string;
  background: string;
  ratio: number;
  min: number;
  pass: boolean;
  where: string;
  line: number;
}

export function parsePairs(tsv: string): PairRow[] {
  const rows: PairRow[] = [];
  const ids = new Set<string>();
  tsv.split('\n').forEach((raw, i) => {
    const line = raw.replace(/\r$/, '');
    if (line.trim() === '' || line.startsWith('#')) return;
    const cells = line.split('\t');
    if (cells.length !== 6) throw new Error(`pairs.tsv line ${i + 1}: expected 6 tab-separated columns, found ${cells.length}`);
    const [id, theme, text, background, min, where] = cells as [string, string, string, string, string, string];
    if (ids.has(id)) throw new Error(`pairs.tsv line ${i + 1}: duplicate id "${id}"`);
    ids.add(id);
    const themes: Theme[] = theme === 'both' ? ['light', 'dark'] : theme === 'light' || theme === 'dark' ? [theme] : [];
    if (themes.length === 0) throw new Error(`pairs.tsv line ${i + 1}: theme must be light, dark or both`);
    const ratio = Number(min);
    if (!(ratio >= 1 && ratio <= 21)) throw new Error(`pairs.tsv line ${i + 1}: minimum "${min}" is not a ratio`);
    rows.push({ id, themes, text, background, min: ratio, where, line: i + 1 });
  });
  return rows;
}

interface Binding {
  lane?: Swatch;
  tier?: Swatch;
  era?: Swatch;
}

class Parser {
  private pos = 0;
  private readonly src: string;
  private readonly theme: Theme;
  private readonly ctx: PairContext;
  private readonly bind: Binding;

  // Plain fields, not parameter properties: Node runs this file by stripping types only.
  constructor(src: string, theme: Theme, ctx: PairContext, bind: Binding) {
    this.src = src;
    this.theme = theme;
    this.ctx = ctx;
    this.bind = bind;
  }

  parse(): Rgb {
    const value = this.expr();
    this.skip();
    if (this.pos !== this.src.length) throw new Error(`unexpected "${this.src.slice(this.pos)}" in "${this.src}"`);
    return value;
  }

  private skip(): void {
    while (this.src[this.pos] === ' ') this.pos += 1;
  }

  private expr(): Rgb {
    this.skip();
    const rest = this.src.slice(this.pos);
    if (rest.startsWith('mix(')) {
      this.pos += 4;
      const a = this.expr();
      this.expect(',');
      this.skip();
      const num = /^\d+(\.\d+)?/.exec(this.src.slice(this.pos));
      if (!num) throw new Error(`a percentage is expected in "${this.src}"`);
      this.pos += num[0].length;
      this.expect(',');
      const b = this.expr();
      this.expect(')');
      return mix(a, Number(num[0]) / 100, b);
    }
    const hex = /^#[0-9A-Fa-f]{6}/.exec(rest);
    if (hex) {
      this.pos += 7;
      return parseHex(hex[0]);
    }
    const token = /^--[a-z0-9-]+/.exec(rest);
    if (token) {
      this.pos += token[0].length;
      const value = this.ctx.tokens[this.theme].get(token[0]);
      if (value === undefined) throw new Error(`token ${token[0]} is not defined for the ${this.theme} theme`);
      return parseHex(value);
    }
    const ref = /^(lane|tier|era)\.(color|label)/.exec(rest);
    if (ref) {
      this.pos += ref[0].length;
      const swatch = this.bind[ref[1] as keyof Binding];
      if (!swatch) throw new Error(`${ref[0]} is used outside an expansion`);
      return parseHex(ref[2] === 'label' ? (swatch.label ?? swatch.color) : swatch.color);
    }
    throw new Error(`cannot read "${rest}" in "${this.src}"`);
  }

  private expect(char: string): void {
    this.skip();
    if (this.src[this.pos] !== char) throw new Error(`"${char}" expected at ${this.pos} in "${this.src}"`);
    this.pos += 1;
  }
}

export function resolveColor(expr: string, theme: Theme, ctx: PairContext, bind: Binding = {}): Rgb {
  return new Parser(expr, theme, ctx, bind).parse();
}

function expansions(row: PairRow, ctx: PairContext): { suffix: string; bind: Binding }[] {
  const uses = (kind: string) => row.text.includes(`${kind}.`) || row.background.includes(`${kind}.`);
  let list: { suffix: string[]; bind: Binding }[] = [{ suffix: [], bind: {} }];
  const expand = (kind: 'lane' | 'tier' | 'era', swatches: Swatch[]) => {
    if (!uses(kind)) return;
    list = list.flatMap((item) => swatches.map((s) => ({ suffix: [...item.suffix, s.slug], bind: { ...item.bind, [kind]: s } })));
  };
  expand('lane', ctx.lanes);
  expand('tier', ctx.tiers);
  expand('era', ctx.eras);
  return list.map((item) => ({ suffix: item.suffix.length ? `[${item.suffix.join(',')}]` : '', bind: item.bind }));
}

export function evaluatePairs(rows: readonly PairRow[], ctx: PairContext): PairResult[] {
  const results: PairResult[] = [];
  for (const row of rows) {
    for (const theme of row.themes) {
      for (const { suffix, bind } of expansions(row, ctx)) {
        const text = resolveColor(row.text, theme, ctx, bind);
        const background = resolveColor(row.background, theme, ctx, bind);
        const ratio = contrast(text, background);
        results.push({
          id: row.id + suffix,
          theme,
          text: toHex(text),
          background: toHex(background),
          ratio: Math.round(ratio * 100) / 100,
          min: row.min,
          pass: ratio >= row.min,
          where: row.where,
          line: row.line,
        });
      }
    }
  }
  return results;
}
