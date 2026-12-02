/** The scripts' behaviour: help, refusals, dry runs that change nothing, and what --apply writes. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { REPO, sandbox } from '../lib/sandbox.ts';

const SCRIPTS = [
  'scripts/data/import-seed.ts',
  'scripts/data/reference-chains.ts',
  'scripts/data/generate.ts',
  'scripts/data/check-append-only.ts',
  'scripts/check/placeholders.ts',
  'scripts/controls/run.ts',
  'scripts/gate.ts',
];

test('SCRIPT-1 help and refusal: every script prints its usage on --help (exit 0) and refuses an unknown option (exit 2)', () => {
  const box = sandbox();
  try {
    for (const script of SCRIPTS) {
      const help = box.run(script, '--help');
      assert.equal(help.code, 0, `${script} --help: ${help.out}`);
      assert.match(help.out, /^Usage: /, script);
      assert.equal(box.run(script, '--no-such-option').code, 2, `${script} --no-such-option`);
    }
  } finally {
    box.done();
  }
});

test('SCRIPT-2 generate: the default is a check that writes nothing; --apply rewrites a stale file', () => {
  const box = sandbox();
  try {
    assert.equal(box.run('scripts/data/generate.ts').code, 0);
    assert.equal(box.run('scripts/data/generate.ts', '--check').code, 0, '--check is the default, made explicit');
    assert.equal(box.run('scripts/data/generate.ts', '--check', '--apply').code, 2);
    const figures = join(box.dir, 'data/generated/figures.json');
    const original = readFileSync(figures, 'utf8');
    writeFileSync(figures, '{}\n');
    const check = box.run('scripts/data/generate.ts');
    assert.equal(check.code, 1);
    assert.match(check.out, /OUT OF DATE {2}data\/generated\/figures\.json/);
    assert.equal(readFileSync(figures, 'utf8'), '{}\n', 'the check must not write');
    assert.equal(box.run('scripts/data/generate.ts', '--apply').code, 0);
    assert.equal(readFileSync(figures, 'utf8'), original, '--apply writes what the generator builds');
    assert.equal(box.run('scripts/data/generate.ts').code, 0, 'safe to re-run');
  } finally {
    box.done();
  }
});

test('SCRIPT-2 generate: data that breaks a rule, or has no verified chain, generates nothing', () => {
  const box = sandbox();
  try {
    const path = join(box.dir, 'data/connections.json');
    const original = readFileSync(path, 'utf8');
    const generated = ['data/generated/chains.json', 'data/generated/figures.json', 'data/generated/release.json'];
    const before = generated.map((p) => readFileSync(join(box.dir, p), 'utf8'));
    const unchanged = (why: string) => generated.forEach((p, i) => assert.equal(readFileSync(join(box.dir, p), 'utf8'), before[i], `${p}: ${why}`));
    const file = JSON.parse(original) as { connections: { status: string; evidence: { url: string } }[] };
    (file.connections[0] as (typeof file.connections)[number]).evidence.url = 'https://not-on-the-list.example/';
    writeFileSync(path, JSON.stringify(file));
    const broken = box.run('scripts/data/generate.ts', '--apply');
    assert.equal(broken.code, 1);
    assert.match(broken.out, /EV-2/);
    unchanged('a broken rule writes nothing');
    const none = JSON.parse(original) as typeof file;
    for (const c of none.connections) c.status = 'rejected';
    writeFileSync(path, JSON.stringify(none));
    const empty = box.run('scripts/data/generate.ts', '--apply');
    assert.equal(empty.code, 1);
    assert.match(empty.out, /No verified chain/);
    unchanged('no verified chain writes nothing');
  } finally {
    box.done();
  }
});

test('SCRIPT-3 import: a dry run writes nothing; --apply writes once; a rerun changes nothing; a differing file stops it', () => {
  const box = sandbox();
  try {
    rmSync(join(box.dir, 'data'), { recursive: true });
    rmSync(join(box.dir, 'tests/fixtures/design-phase-evidence.json'));
    rmSync(join(box.dir, 'tests/fixtures/rejected-18.json'));
    const seed = join(box.dir, 'seed');
    mkdirSync(seed);
    writeFileSync(join(seed, 'timeline-data.json'), JSON.stringify({
      categories: [{ name: 'Research Things', family: 'Foundations', color: '334155' }],
      eras: [{ label: 'Early', from: '2010', to: '2014', color: '0F172A', blurb: 'Early.' }],
      nodes: ['Transformer', 'GPT-2', 'GPT-3', 'InstructGPT / RLHF'].map((name, i) => ({
        name, cat: 'Research Things', org: 'Lab', year: 2010 + i, when: `Jan ${2010 + i}`, type: 'Paper', desc: name, url: `https://example.org/${i}`, status: 'Verified',
      })),
      headlines: { '2010': 'a', '2014': 'b' },
      buckets: ['2010', '2014'],
      verified: '2026-12-01',
    }));
    writeFileSync(join(seed, 'lineage-edges.json'), JSON.stringify([
      { source: 'Transformer', target: 'GPT-2', relationship: 'successor', status: 'Verified', evidence_url: 'https://example.org/1', evidence_note: 'n', checked: '2026-12-01' },
      { source: 'GPT-2', target: 'GPT-3', relationship: 'successor', status: 'Rejected', evidence_url: 'https://example.net/2', evidence_note: 'n', checked: '2026-12-01' },
    ]));
    const dry = box.run('scripts/data/import-seed.ts', '--seed', 'seed');
    assert.equal(dry.code, 0, dry.out);
    assert.match(dry.out, /Read 4 milestones, 1 categories, 1 organizations, 2 connections \(1 verified, 1 rejected\), 1 allowed hosts/);
    assert.throws(() => readFileSync(join(box.dir, 'data/milestones.json')), 'a dry run writes nothing');
    // A seed of the right shape with a value the data schema refuses is bad input too, reported without a stack trace.
    const good = readFileSync(join(seed, 'timeline-data.json'), 'utf8');
    const refusals: [string, (t: { nodes: { when: string; desc: string; url: string }[] }) => void, RegExp][] = [
      ['a date', (t) => { (t.nodes[0] as { when: string }).when = 'Sept 2010'; }, /"Sept 2010" is not a date the seed format allows/],
      ['a long description', (t) => { (t.nodes[0] as { desc: string }).desc = 'x'.repeat(141); }, /the seed would make an invalid data\/milestones\.json/],
      ['a plain-http link', (t) => { (t.nodes[0] as { url: string }).url = 'http://example.org/0'; }, /the seed would make an invalid data\/milestones\.json/],
      ['a link that is not a URL', (t) => { (t.nodes[0] as { url: string }).url = 'not a url'; }, /"not a url" in the seed is not a URL/],
    ];
    for (const [what, change, message] of refusals) {
      const timeline = JSON.parse(good) as { nodes: { when: string; desc: string; url: string }[] };
      change(timeline);
      writeFileSync(join(seed, 'timeline-data.json'), JSON.stringify(timeline));
      const refused = box.run('scripts/data/import-seed.ts', '--seed', 'seed');
      assert.equal(refused.code, 2, `${what}: ${refused.out}`);
      assert.match(refused.out, message, what);
      assert.doesNotMatch(refused.out, /^\s+at /m, `${what}: no stack trace`);
    }
    writeFileSync(join(seed, 'timeline-data.json'), good);
    assert.equal(box.run('scripts/data/import-seed.ts', '--seed', 'seed', '--apply').code, 0);
    const taxonomy = JSON.parse(readFileSync(join(box.dir, 'data/taxonomy.json'), 'utf8')) as { defaultChain: string[] };
    assert.deepEqual(taxonomy.defaultChain, ['transformer', 'gpt-2', 'gpt-3', 'instructgpt-rlhf']);
    const again = box.run('scripts/data/import-seed.ts', '--seed', 'seed', '--apply');
    assert.equal(again.code, 0);
    assert.equal((again.out.match(/unchanged/g) ?? []).length, 7);
    writeFileSync(join(box.dir, 'data/sources.json'), '{}\n');
    rmSync(join(box.dir, 'data/published-ids.json'));
    const differs = box.run('scripts/data/import-seed.ts', '--seed', 'seed', '--apply');
    assert.equal(differs.code, 1);
    assert.equal(readFileSync(join(box.dir, 'data/sources.json'), 'utf8'), '{}\n', 'never overwrites');
    assert.equal(existsSync(join(box.dir, 'data/published-ids.json')), false, 'a differing file stops the import before anything is written');
    const outputs = dry.out + again.out + differs.out;
    assert.ok(!outputs.includes(box.dir), 'no absolute path in the output');
    assert.doesNotMatch(outputs, /\/(Users|home)\//, 'no home path in the output');
    writeFileSync(join(seed, 'lineage-edges.json'), JSON.stringify([{ source: 'Transformer' }]));
    const invalid = box.run('scripts/data/import-seed.ts', '--seed', 'seed');
    assert.equal(invalid.code, 2, 'a seed in the wrong shape is bad input');
    assert.match(invalid.out, /lineage-edges\.json in seed is not the design phase's format/);
    assert.equal(box.run('scripts/data/import-seed.ts', '--seed', 'nowhere').code, 2);
  } finally {
    box.done();
  }
});

test('SCRIPT-4 placeholders: a left placeholder fails, a clean site passes, a missing site is refused', () => {
  const box = sandbox();
  try {
    mkdirSync(join(box.dir, 'site/privacy'), { recursive: true });
    writeFileSync(join(box.dir, 'site/index.html'), '<p>Hello</p>');
    assert.equal(box.run('scripts/check/placeholders.ts', '--dir', 'site').code, 0);
    writeFileSync(join(box.dir, 'site/privacy/index.html'), '<p>Write to [CONTACT].</p>');
    const left = box.run('scripts/check/placeholders.ts', '--dir', 'site');
    assert.equal(left.code, 1);
    assert.match(left.out, /privacy\/index\.html:1 {2}\[CONTACT\]/);
    assert.equal(box.run('scripts/check/placeholders.ts', '--dir', 'nowhere').code, 2);
  } finally {
    box.done();
  }
});

test('SCRIPT-5 append-only: the same tree passes; a changed baseline, a reused chain number or a removed entry fails; no base is N/A; bad input is refused', () => {
  const box = sandbox();
  try {
    const run = () => box.run('scripts/data/check-append-only.ts', '--base-dir', 'base');
    const base = join(box.dir, 'base');
    mkdirSync(base);
    const empty = run();
    assert.equal(empty.code, 0);
    assert.match(empty.out, /^N\/A/);
    for (const p of ['data/connections.json', 'data/published-ids.json', 'data/generated/chains.json', 'tests/fixtures/rejected-18.json']) {
      mkdirSync(dirname(join(base, p)), { recursive: true });
      copyFileSync(join(box.dir, p), join(base, p));
    }
    const same = run();
    assert.equal(same.code, 0, same.out);
    assert.match(same.out, /^PASS .*connections, .*published ids, .*chain numbers, rejected-18\.json$/m);
    // A changed baseline fails, even when its pinned hash in the tests is changed with it.
    const rejected = join(box.dir, 'tests/fixtures/rejected-18.json');
    const rejectedText = readFileSync(rejected, 'utf8');
    writeFileSync(rejected, rejectedText.replace('"react--autogpt"', '"gpt-3--gpt-j"'));
    const baseline = run();
    assert.equal(baseline.code, 1);
    assert.match(baseline.out, /a design-phase baseline changed/);
    writeFileSync(rejected, rejectedText);
    // A chain number that names other milestones fails.
    const chainsPath = join(box.dir, 'data/generated/chains.json');
    const chainsText = readFileSync(chainsPath, 'utf8');
    const chains = JSON.parse(chainsText) as { chains: { nodes: string[] }[] };
    const [c0, c1] = [chains.chains[0], chains.chains[1]];
    assert.ok(c0 && c1);
    [c0.nodes, c1.nodes] = [c1.nodes, c0.nodes];
    writeFileSync(chainsPath, JSON.stringify(chains));
    const renumbered = run();
    assert.equal(renumbered.code, 1);
    assert.match(renumbered.out, /chain numbers are never reused/);
    writeFileSync(chainsPath, chainsText);
    const connections = readFileSync(join(box.dir, 'data/connections.json'), 'utf8');
    const file = JSON.parse(connections) as { connections: unknown[] };
    file.connections.splice(3, 1);
    writeFileSync(join(box.dir, 'data/connections.json'), JSON.stringify(file));
    const removed = run();
    assert.equal(removed.code, 1);
    assert.match(removed.out, /CC-4/);
    assert.equal(box.run('scripts/data/check-append-only.ts').code, 2);
    assert.equal(box.run('scripts/data/check-append-only.ts', '--base-ref', 'main;rm -rf /').code, 2);
    assert.equal(box.run('scripts/data/check-append-only.ts', '--base-ref', 'origin/main').code, 2, 'not a commit here (no repository)');
    assert.equal(box.run('scripts/data/check-append-only.ts', '--base-dir', 'nowhere').code, 2);
  } finally {
    box.done();
  }
});

test('SCRIPT-6 controls: an interrupt stops the run at once, exits 128+n, prints no verdict and leaves no temporary copy', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'ai-timeline-signal-'));
  // Without the runner's own marker, so the controls' nested node --test runs its tests.
  const { NODE_TEST_CONTEXT: _context, ...env } = process.env;
  try {
    for (const [signal, code] of [['SIGTERM', 143], ['SIGINT', 130]] as const) {
      const child = spawn(process.execPath, ['scripts/controls/run.ts', '--only', 'chains-span'], {
        cwd: REPO,
        env: { ...env, TMPDIR: tmp },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let out = '';
      child.stdout.setEncoding('utf8').on('data', (d: string) => (out += d));
      child.stderr.setEncoding('utf8').on('data', (d: string) => (out += d));
      const closed = once(child, 'close');
      // Interrupt as soon as the temporary copy exists: the run is still copying or
      // checking, and must stop there rather than finish and print a verdict.
      const started = Date.now();
      while (!readdirSync(tmp).some((d) => d.startsWith('ai-timeline-controls-')) && Date.now() - started < 10_000) await sleep(5);
      child.kill(signal);
      const [status] = (await closed) as [number | null];
      assert.equal(status, code, `${signal} exits ${code}: ${out}`);
      assert.match(out, new RegExp(`stopped by ${signal}`));
      assert.doesNotMatch(out, /controls: \d+ of \d+ proven/, 'no verdict after an interrupt');
      assert.deepEqual(readdirSync(tmp), [], `${signal}: the temporary copy is removed`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('SCRIPT-7 reference: the design package\'s script cannot reach this process, a promise job is held to the time limit, and its errors never leave the context', () => {
  const sb = sandbox();
  try {
    // Without a recorded fixture, any script runs (the SHA check applies once the fixtures exist).
    rmSync(join(sb.dir, 'tests/fixtures/reference-chains.json'));
    const page = join(sb.dir, 'page.html');
    writeFileSync(page, '<script type="application/json" id="lineage-data">{"nodes":[],"edges":[]}</script>');
    const reference = join(sb.dir, 'escape.js');
    // Each run has a time limit of its own, so a protection that is missing fails this test instead of hanging it.
    const run = () => {
      const r = spawnSync(process.execPath, ['scripts/data/reference-chains.ts', '--reference', reference, '--page', page], { cwd: sb.dir, encoding: 'utf8', timeout: 20_000, killSignal: 'SIGKILL' });
      return { code: r.status, out: (r.stdout ?? '') + (r.stderr ?? '') };
    };
    writeFileSync(reference, [
      'var reached = false;',
      'try { reached = typeof this.constructor.constructor("return process")() === "object"; } catch (e) {}',
      'try { reached = reached || typeof process === "object"; } catch (e) {}',
      'if (reached) { this.constructor.constructor("return process")().exit(42); }',
      'window.LineageHero = { buildChains: function () { return []; } };',
    ].join('\n'));
    const escape = run();
    assert.equal(escape.code, 1, escape.out);
    assert.match(escape.out, /The reference produced no chains/, 'the script ran to the end, without reaching this process');
    writeFileSync(reference, 'Promise.resolve().then(function () { for (;;) {} });\nwindow.LineageHero = { buildChains: function () { return []; } };');
    const started = Date.now();
    const loop = run();
    assert.equal(loop.code, 1, loop.out);
    assert.match(loop.out, /ran past 5 seconds; no fixture was written/);
    assert.ok(Date.now() - started < 15_000, 'stopped by the time limit');
    writeFileSync(reference, 'throw { get stack() { for (;;) {} }, get message() { for (;;) {} } };');
    const thrown = run();
    assert.equal(thrown.code, 1, thrown.out);
    assert.match(thrown.out, /^The reference script failed; no fixture was written\.$/m, 'nothing is read from the script\'s own error');
    writeFileSync(reference, 'throw new Proxy({}, { getOwnPropertyDescriptor: function () { for (;;) {} }, get: function () { for (;;) {} } });');
    const proxy = run();
    assert.equal(proxy.code, 1, proxy.out);
    assert.match(proxy.out, /^The reference script failed; no fixture was written\.$/m, 'a thrown proxy is not touched');
  } finally {
    sb.done();
  }
});
