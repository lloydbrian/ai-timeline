/**
 * The repository is public (CLAUDE.md): no personal data, no secrets, no files
 * from tmp/, no workbook, and CI workflows that cannot be turned against it.
 * The patterns are built from pieces so this file does not match itself.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { parse } from 'yaml';
import { isEnvFile, repoFiles, SKIP } from '../../scripts/lib/repo-files.ts';

const BINARY = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.woff', '.woff2', '.pdf']);

// What git would commit (scripts/lib/repo-files.ts): a gitignored file is never
// scanned. A real environment file is never read; only its being ignored is checked.
const files = repoFiles('.');
const envFiles = files.filter((f) => isEnvFile(basename(f)));
const texts = files
  .filter((f) => !BINARY.has(extname(f).toLowerCase()) && !isEnvFile(basename(f)))
  .map((f) => [f, readFileSync(f, 'utf8')] as const);
const hasGit = existsSync('.git');
const git = (...args: string[]) => spawnSync('git', args, { encoding: 'utf8' });

function hits(pattern: RegExp): string[] {
  const found: string[] = [];
  for (const [file, text] of texts) {
    text.split('\n').forEach((line, i) => {
      if (pattern.test(line)) found.push(`${file}:${i + 1}`);
      pattern.lastIndex = 0;
    });
  }
  return found;
}

test('HYG-0 coverage: the hygiene scan reads the repository\'s files', () => {
  assert.ok(texts.length > 40, `only ${texts.length} files were scanned`);
  assert.ok(files.includes('data/connections.json'));
});

test('HYG-1 no email addresses in any file (5.8)', () => {
  assert.deepEqual(hits(new RegExp('[A-Za-z0-9._%+-]+' + '@' + '[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)*\\.[A-Za-z]{2,}')), []);
});

test('HYG-2 no absolute home paths in any file (5.8)', () => {
  const home = [
    '/' + 'Users/[^/\\s]+',
    '(?<![\\w.-])/' + 'home/[a-z][^/\\s]*',
    '(?<![\\w.-])/' + 'root/',
    '[A-Za-z]:\\\\{1,2}' + 'Users\\\\',
  ];
  assert.deepEqual(hits(new RegExp(home.join('|'))), []);
});

test('HYG-3 no account-id-shaped numbers, 12 digits on their own or in groups of four (5.8)', () => {
  assert.deepEqual(hits(/(?<![0-9A-Za-z])(\d{12}|\d{4}-\d{4}-\d{4})(?![0-9A-Za-z])/), []);
});

test('HYG-4 no credentials or keys, and no key or environment file that git would commit (5.8)', () => {
  const patterns = [
    '(AK' + 'IA|AS' + 'IA)[0-9A-Z]{16}',
    '-----BEGIN [A-Z ]*PRIV' + 'ATE KEY( BLOCK)?-----',
    'gh' + '[oprsu]_[A-Za-z0-9]{36}',
    'github' + '_pat_[A-Za-z0-9_]{20,}',
    'xox' + '[abprs]-[A-Za-z0-9-]{10,}',
    'sk-' + 'ant-[A-Za-z0-9_-]{10,}',
    'AI' + 'za[0-9A-Za-z_-]{35}',
  ];
  assert.deepEqual(hits(new RegExp(patterns.join('|'))), []);
  const keyFiles = files.filter((f) => /(^|\/)(id_(rsa|ed25519|ecdsa)|credentials\.json|\.envrc|.*\.(pem|key|p12|pfx))$/.test(f));
  assert.deepEqual(keyFiles, [], 'no key or credential file');
  const ignore = readFileSync('.gitignore', 'utf8').split('\n').map((l) => l.trim());
  for (const line of ['.env', '.env.*', '!.env.example']) assert.ok(ignore.includes(line), `.gitignore has ${line}`);
  if (hasGit) {
    for (const f of envFiles) assert.equal(git('check-ignore', '-q', '--', f).status, 0, `${f} is ignored by git`);
    assert.deepEqual(git('ls-files', '--', '*.env', '.env', '.env.*').stdout.trim().split('\n').filter((f) => f && f !== '.env.example'), [], 'no environment file is tracked');
  } else assert.deepEqual(envFiles, [], 'without git, no environment file may be present');
});

test('HYG-5 no workbook, no reference screenshots, nothing from tmp/ (5.8)', () => {
  assert.deepEqual(files.filter((f) => /\.(xlsx|xlsm|xls|ods|numbers)$/i.test(f)), [], 'no workbook file');
  assert.deepEqual(files.filter((f) => /--(light|dark)--(desktop|phone)\.png$/.test(f)), [], 'no reference screenshot');
  const ignore = readFileSync('.gitignore', 'utf8').split('\n').map((l) => l.trim());
  assert.ok(ignore.includes('tmp/'), '.gitignore ignores tmp/');
  assert.ok(ignore.includes('docs/delivery/session-state.md'), '.gitignore ignores the session state');
  for (const dir of SKIP) if (dir !== '.git') assert.ok(ignore.includes(`${dir}/`), `.gitignore ignores ${dir}/, which the scan skips`);
  if (hasGit) {
    const tracked = git('ls-files', '--', 'tmp', 'docs/delivery/session-state.md', ...[...SKIP].filter((d) => d !== '.git')).stdout.trim();
    assert.equal(tracked, '', 'no tracked file under tmp/ or a skipped folder, and no tracked session state');
  }
});

test('LIC-1 the licence is MIT OR Apache-2.0, with both licence texts present (5.8)', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { license?: string };
  assert.equal(pkg.license, 'MIT OR Apache-2.0');
  assert.match(readFileSync('LICENSE-MIT', 'utf8'), /^MIT License\n/);
  assert.match(readFileSync('LICENSE-APACHE', 'utf8'), /Apache License\s+Version 2\.0, January 2004/);
  assert.match(readFileSync('LICENSE', 'utf8'), /dual-licensed[\s\S]*Apache License, Version 2\.0[\s\S]*MIT License/);
});

interface Workflow {
  on?: unknown;
  permissions?: unknown;
  jobs?: Record<string, { permissions?: unknown; uses?: string; steps?: { uses?: string; run?: string; with?: Record<string, unknown> }[] }>;
}
const workflows = existsSync('.github/workflows')
  ? readdirSync('.github/workflows').filter((f) => /\.ya?ml$/.test(f)).map((f) => {
    const text = readFileSync(join('.github/workflows', f), 'utf8');
    return { file: f, text, doc: parse(text) as Workflow };
  })
  : [];

/** Scopes a job may be granted write access to (Phase 4's content check: OIDC, its branch and its PR). */
const JOB_WRITE = new Set(['id-token', 'contents', 'pull-requests']);

function grants(permissions: unknown): [string, string][] {
  return permissions && typeof permissions === 'object' ? Object.entries(permissions as Record<string, string>) : [];
}

test('WF-1 every workflow sets read-only permissions at the top; a job writes only to the scopes it needs', () => {
  assert.ok(workflows.length > 0, 'no workflow found');
  for (const w of workflows) {
    const top = w.doc.permissions;
    assert.ok(top !== null && typeof top === 'object', `${w.file}: top-level permissions must list each scope (not ${JSON.stringify(top)})`);
    for (const [scope, level] of grants(top)) assert.ok(level === 'read' || level === 'none', `${w.file}: top-level ${scope}: ${level}`);
    for (const [name, job] of Object.entries(w.doc.jobs ?? {})) {
      if (job.permissions === undefined) continue;
      assert.ok(typeof job.permissions === 'object', `${w.file} job ${name}: permissions must list each scope`);
      for (const [scope, level] of grants(job.permissions)) {
        assert.ok(level === 'read' || level === 'none' || (level === 'write' && JOB_WRITE.has(scope)), `${w.file} job ${name}: ${scope}: ${level}`);
      }
    }
  }
});

function triggers(on: unknown): string[] {
  if (typeof on === 'string') return [on];
  if (Array.isArray(on)) return on.map(String);
  return on && typeof on === 'object' ? Object.keys(on) : [];
}

test('WF-2 no workflow runs on pull_request_target', () => {
  for (const w of workflows) {
    assert.ok(triggers(w.doc.on).length > 0, `${w.file} has no triggers`);
    assert.ok(!triggers(w.doc.on).includes('pull_request_target'), w.file);
  }
});

test('WF-3 every action and reusable workflow is pinned to a full commit SHA, and checkout keeps no credentials', () => {
  for (const w of workflows) {
    for (const job of Object.values(w.doc.jobs ?? {})) {
      if (job.uses && !job.uses.startsWith('./')) assert.match(job.uses, /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/, `${w.file}: ${job.uses}`);
      for (const step of job.steps ?? []) {
        if (!step.uses || step.uses.startsWith('./')) continue;
        assert.match(step.uses, /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/, `${w.file}: ${step.uses}`);
        if (step.uses.startsWith('actions/checkout@')) assert.equal(step.with?.['persist-credentials'], false, `${w.file}: checkout must set persist-credentials: false`);
      }
    }
  }
});

test('WF-4 no workflow reads a secret other than GITHUB_TOKEN', () => {
  for (const w of workflows) {
    const names = [...w.text.matchAll(/secrets\.([A-Za-z0-9_]+)/g)].map((m) => m[1]);
    assert.deepEqual(names.filter((n) => n !== 'GITHUB_TOKEN'), [], w.file);
    assert.doesNotMatch(w.text, /secrets\s*\[|toJSON\(\s*secrets\s*\)/, `${w.file}: secrets read by index or all at once`);
  }
});

test('WF-5 no run: script holds a ${{ }} expression; values reach scripts through env:', () => {
  for (const w of workflows) {
    for (const [name, job] of Object.entries(w.doc.jobs ?? {})) {
      for (const step of job.steps ?? []) {
        if (step.run !== undefined) assert.doesNotMatch(step.run, /\$\{\{/, `${w.file} job ${name}: ${step.run.split('\n')[0]}`);
      }
    }
  }
});
