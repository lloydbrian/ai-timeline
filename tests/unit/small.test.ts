/** The small building blocks: slugs, dates, colour arithmetic, token and pair parsing, placeholders. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareDates, compareNewest, formatWhen, parseWhen, todayUtc } from '../../src/lib/dates.ts';
import { stateOf } from '../../scripts/lib/gate-state.ts';
import { namePattern, outcomeOf } from '../../scripts/lib/control-outcome.ts';
import { contrast, labelShade, mix, parseHex, toHex } from '../../src/lib/contrast.ts';
import { evaluatePairs, parsePairs, resolveColor, type PairContext } from '../../src/lib/pairs.ts';
import { findPlaceholders } from '../../src/lib/placeholders.ts';
import { slug } from '../../src/lib/slug.ts';
import { readTokens } from '../../src/lib/tokens.ts';

test('slug: the reference rule', () => {
  assert.equal(slug('InstructGPT / RLHF'), 'instructgpt-rlhf');
  assert.equal(slug('GPT-2'), 'gpt-2');
  assert.equal(slug('3GPP Release 18 (AI/ML)'), '3gpp-release-18-ai-ml');
  assert.equal(slug('  Chatbot Arena / LMArena  '), 'chatbot-arena-lmarena');
  assert.equal(slug('OpenAI o1'), 'openai-o1');
});

test('dates: parse, format and the timeline order (a year-only date after the dated ones of its year)', () => {
  assert.deepEqual(parseWhen('Sep 2012'), { year: 2012, month: 9 });
  assert.deepEqual(parseWhen('2019'), { year: 2019 });
  assert.throws(() => parseWhen('Sept 2012'));
  assert.throws(() => parseWhen('2012-09'));
  assert.equal(formatWhen({ year: 2012, month: 9 }), 'Sep 2012');
  assert.equal(formatWhen({ year: 2019 }), '2019');
  const sorted = [{ year: 2024 }, { year: 2024, month: 12 }, { year: 2023, month: 5 }, { year: 2024, month: 1 }].sort(compareDates);
  assert.deepEqual(sorted, [{ year: 2023, month: 5 }, { year: 2024, month: 1 }, { year: 2024, month: 12 }, { year: 2024 }]);
  assert.equal(todayUtc(new Date('2026-12-01T23:30:00Z')), '2026-12-01');
});

test('contrast: WCAG ratios, CSS colour mixing and the D11 shade', () => {
  assert.equal(Math.round(contrast(parseHex('#FFFFFF'), parseHex('#000000')) * 100) / 100, 21);
  assert.equal(Math.round(contrast(parseHex('#FFFFFF'), parseHex('#0D9488')) * 100) / 100, 3.74);
  assert.equal(toHex(mix(parseHex('#FFFFFF'), 0.5, parseHex('#000000'))), '#808080');
  assert.throws(() => mix(parseHex('#FFFFFF'), 1.5, parseHex('#000000')));
  assert.throws(() => parseHex('#FFF'));
  assert.equal(labelShade('#334155'), '#334155', 'a colour that passes is unchanged');
  const shade = labelShade('#0D9488');
  assert.equal(shade, '#0C857A');
  assert.ok(contrast(parseHex('#FFFFFF'), parseHex(shade)) >= 4.5);
  assert.ok(contrast(parseHex('#FFFFFF'), parseHex(toHex(mix(parseHex('#0D9488'), 0.91, [0, 0, 0])))) < 4.5, 'one step lighter fails');
});

test('tokens: themes are read from the reference layout', () => {
  const t = readTokens(':root, [data-theme=light] { --a:#111111; }\n[data-theme=dark]{--a:#EEEEEE;}\n:root{--f: Inter, sans-serif;}\n.x{--z:#000000}');
  assert.equal(t.light.get('--a'), '#111111');
  assert.equal(t.dark.get('--a'), '#EEEEEE');
  assert.equal(t.dark.get('--f'), 'Inter, sans-serif');
  assert.equal(t.light.has('--z'), false);
});

const ctx: PairContext = {
  tokens: { light: new Map([['--bg', '#FFFFFF'], ['--ink', '#000000']]), dark: new Map([['--bg', '#000000'], ['--ink', '#FFFFFF']]) },
  lanes: [{ slug: 'one', color: '#0D9488', label: '#0C857A' }, { slug: 'two', color: '#334155' }],
  tiers: [{ slug: 'top', color: '#1E3A8A' }],
  eras: [],
};

test('pairs: rows parse, expand over lanes and tiers, and resolve mix() and tokens', () => {
  const rows = parsePairs('# comment\nink\tboth\t--ink\t--bg\t4.5\ttext\nlab\tlight\t#FFFFFF\tlane.label\t4.5\tlabel\nx\tlight\tmix(tier.color,70,#000000)\tmix(lane.color,10,#FFFFFF)\t4.5\tcards\n');
  const results = evaluatePairs(rows, ctx);
  assert.deepEqual(results.map((r) => r.id), ['ink', 'ink', 'lab[one]', 'lab[two]', 'x[one,top]', 'x[two,top]']);
  assert.equal(results[0]?.ratio, 21);
  assert.equal(results[2]?.background, '#0C857A');
  assert.equal(toHex(resolveColor('mix(#FFFFFF,80,#000000)', 'light', ctx)), '#CCCCCC');
  assert.throws(() => parsePairs('a\tboth\t#000000\t#FFFFFF\t4.5\n'), /6 tab-separated/);
  assert.throws(() => parsePairs('a\tdusk\t#000000\t#FFFFFF\t4.5\tx\n'), /theme/);
  assert.throws(() => parsePairs('a\tboth\t#000000\t#FFFFFF\t4.5\tx\na\tboth\t#000000\t#FFFFFF\t4.5\tx\n'), /duplicate/);
  assert.throws(() => evaluatePairs(parsePairs('a\tboth\t--nope\t#FFFFFF\t4.5\tx\n'), ctx), /not defined/);
});

test('placeholders: deploy-time placeholders are found; ordinary text is not', () => {
  assert.deepEqual(findPlaceholders('Write to [CONTACT].\nKept for [RETENTION] days. Updated [DATE].').map((p) => [p.token, p.line]), [
    ['[CONTACT]', 1], ['[RETENTION]', 2], ['[DATE]', 2],
  ]);
  assert.equal(findPlaceholders('REPLACE_ME and {{ contact }}').length, 2);
  assert.deepEqual(findPlaceholders('3GPP Release 18 (AI/ML) [1] and [A-Z] and a[i] and [Ab]'), []);
});

test('dates: newest first (D14): "New lately" puts a year-only date after the dated milestones of its year', () => {
  const list = [{ year: 2024 }, { year: 2023, month: 5 }, { year: 2024, month: 1 }, { year: 2025 }, { year: 2024, month: 12 }];
  assert.deepEqual([...list].sort(compareNewest), [{ year: 2025 }, { year: 2024, month: 12 }, { year: 2024, month: 1 }, { year: 2024 }, { year: 2023, month: 5 }]);
});

test('GATE-1 states: a step passes only when it exits 0 and is measured; a check that is off is UNMEASURED, never PASS', () => {
  assert.equal(stateOf(0, 'PASS  token drift: 40 values equal'), 'PASS');
  assert.equal(stateOf(0, 'UNMEASURED  token drift: the check is off'), 'UNMEASURED');
  assert.equal(stateOf(1, 'DRIFT  2 token differences'), 'FAIL');
  assert.equal(stateOf(null, ''), 'FAIL', 'a timeout or a signal is a failure');
});

test('CTRL-1 verdicts: only the named test reported failing proves a control; a timeout, a crash, an interrupt or a missing test never does', () => {
  const test = 'EV-2 live data';
  const report = (lines: string, pass: number, fail: number) => `${lines}\nℹ pass ${pass}\nℹ fail ${fail}\n`;
  const state = (status: number | null, out: string, timedOut = false) => outcomeOf({ status, timedOut, out }, { test }).state;
  assert.equal(state(0, report('✔ EV-2 live data: every verified connection (2ms)', 1, 0)), 'pass');
  assert.equal(state(1, report('✖ EV-2 live data: every verified connection (2ms)', 0, 1)), 'fail');
  assert.equal(state(1, report('✖ tests/data/data.test.ts (40ms)', 0, 1)), 'error', 'the whole file crashed');
  assert.equal(state(0, report('', 0, 0)), 'error', 'the named test did not run');
  assert.equal(state(null, '', true), 'error', 'a timeout');
  assert.equal(state(null, ''), 'error', 'a signal');
  assert.equal(state(1, `${report('✖ EV-2 live data: every verified connection (2ms)', 0, 0)}ℹ cancelled 1\n`), 'error', 'an interrupted run');
  assert.equal(outcomeOf({ status: 2, timedOut: false, out: 'src/x.ts(1,1): error TS2322' }, { expect: /error TS\d+/ }).state, 'fail');
  assert.equal(outcomeOf({ status: 1, timedOut: false, out: 'Cannot find module' }, { expect: /error TS\d+/ }).state, 'error', 'a command that fails for another reason');
  assert.equal(namePattern('T2 order (a.b)'), '^T2 order \\(a\\.b\\)');
});
