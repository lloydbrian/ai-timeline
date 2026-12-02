/** The family tokens and the contrast pairs (ADR-005). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { evaluatePairs, parsePairs } from '../../src/lib/pairs.ts';
import { readTokens, withPrefix } from '../../src/lib/tokens.ts';
import { loadDataset, readText } from '../../scripts/lib/repo.ts';
import { pairContext, TOKEN_FILES } from '../../scripts/lib/tokens.ts';

// The approved values: 03-DESIGN-SPEC.md section 2 and reference/design/tokens.css (equal, checked 2026-12-01).
const APPROVED: Record<string, [string, string]> = {
  '--lbt-ground': ['#FCFCFA', '#0F1114'],
  '--lbt-card': ['#FFFFFF', '#15181C'],
  '--lbt-panel': ['#F4F4F0', '#1A1D22'],
  '--lbt-ink': ['#121416', '#EDEEEA'],
  '--lbt-ink-2': ['#3F4651', '#C9CDD3'],
  '--lbt-muted': ['#5B6270', '#A3A9B3'],
  '--lbt-hair': ['#E3E3DD', '#2A2E33'],
  '--lbt-accent': ['#0B6E78', '#7FD8DE'],
  '--lbt-band': ['#0B3C40', '#0A2E31'],
  '--lbt-band-ink': ['#F2F7F7', '#F2F7F7'],
  '--lbt-band-sub': ['#B8D9DB', '#B8D9DB'],
  '--lbt-band-line': ['#2B6468', '#24575A'],
  '--lbt-thread': ['#7FD8DE', '#7FD8DE'],
  '--lbt-now': ['#8A5A00', '#F0A94A'],
  '--lbt-live': ['#0B6E78', '#7FD8DE'],
  '--lbt-live-edge': ['#9CCFD3', '#24575A'],
  '--lbt-login': ['#8A5A00', '#F0A94A'],
  '--lbt-login-edge': ['#E5CB97', '#5C3D12'],
};
const FONTS = ['--lbt-serif', '--lbt-sans', '--lbt-mono'];

const tokens = withPrefix(readTokens(readText(TOKEN_FILES.family)), '--lbt-');

test('TOK-1 values: the 36 light and dark family values equal the approved design (5.6)', () => {
  let checked = 0;
  for (const [name, [light, dark]] of Object.entries(APPROVED)) {
    assert.equal(tokens.light.get(name), light, `${name} (light)`);
    assert.equal(tokens.dark.get(name), dark, `${name} (dark)`);
    checked += 2;
  }
  assert.equal(checked, 36);
  const colours = [...tokens.light.keys()].filter((k) => !FONTS.includes(k));
  assert.deepEqual(colours.sort(), Object.keys(APPROVED).sort(), 'tokens.css has exactly the approved colour tokens');
  for (const font of FONTS) assert.ok(tokens.light.get(font) && tokens.light.get(font) === tokens.dark.get(font), font);
});

test('TOK-1 source: tokens.css and family.css record the reference file they were copied from', () => {
  const sha = '87bdfef1fdf3b925b84541e5ece2150c1c08b964fe416c98019b3df6413da6be';
  assert.match(readText(TOKEN_FILES.family), new RegExp(sha));
  assert.match(readText('packages/tokens/family.css'), new RegExp(sha));
});

const REFERENCE = 'tmp/handoff-lloydbriantech-cloud/reference/design/tokens.css';
test('TOK-1 reference: tokens.css and family.css together are the reference file, byte for byte (local only)', { skip: !existsSync(REFERENCE) && 'the design package is not committed; checked where it is present' }, () => {
  const reference = readFileSync(REFERENCE, 'utf8').split('\n').slice(2).join('\n');
  const strip = (text: string) => text.replace(/^\/\*[\s\S]*?\*\/\n/, '');
  assert.equal(strip(readText(TOKEN_FILES.family)) + strip(readText('packages/tokens/family.css')), reference);
});

test('TOK-2 contrast: every pair in pairs.tsv meets its minimum in both themes (5.6)', () => {
  const results = evaluatePairs(parsePairs(readText(TOKEN_FILES.pairs)), pairContext(loadDataset()));
  // 345 is the count ADR-006 records; more lanes, tiers or eras only add pairs, so fewer means a row was lost.
  assert.ok(results.length >= 345, `only ${results.length} pairs were checked (ADR-006 records 345)`);
  const failing = results.filter((r) => !r.pass);
  const lines = failing.map((r) => `${r.id} (${r.theme}): ${r.text} on ${r.background} = ${r.ratio}:1, needs ${r.min}:1 [${r.where}]`);
  assert.equal(lines.join('\n'), '', `${failing.length} of ${results.length} pairs fall short`);
});

test('TOK-2 D11: only the "AI Dev & Coding Tools" lane label is darkened, to #0C857A', () => {
  const ctx = pairContext(loadDataset());
  const changed = ctx.lanes.filter((l) => l.label !== l.color);
  assert.deepEqual(changed.map((l) => [l.slug, l.color, l.label]), [['ai-dev-coding-tools', '#0D9488', '#0C857A']]);
});
