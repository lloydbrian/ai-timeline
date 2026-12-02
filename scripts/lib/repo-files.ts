/**
 * Which files belong to the repository: what git would commit, never what it
 * ignores. The hygiene scan (HYG) reads these files, and the negative controls
 * copy them; a gitignored file, such as local settings or the session state, is
 * neither read nor copied.
 *
 * With a .git folder, the list is git's own: tracked files, plus new files that
 * are not ignored. In a copy without one (the controls' throwaway copy), it is a
 * walk that skips the ignored folders in SKIP; HYG-5 checks that .gitignore lists
 * each of them.
 *
 * The list includes real environment files that git would commit, so the hygiene
 * scan can fail on them, but no caller ever reads or copies one (isEnvFile).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Folders that are gitignored and never walked. */
export const SKIP: ReadonlySet<string> = new Set(['.git', 'node_modules', 'tmp', 'dist', '.astro', 'test-results', 'playwright-report', '.playwright-mcp']);

/** A real environment file (never read or copied); `.env.example` holds names only. */
export const isEnvFile = (name: string): boolean => /^\.env($|\.)/.test(name) && name !== '.env.example';

function walk(root: string, dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const path = dir === '' ? entry.name : `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...walk(root, path));
    else out.push(path);
  }
  return out;
}

/** The repository's files, as paths relative to `root` with `/` separators, sorted. */
export function repoFiles(root: string): string[] {
  if (!existsSync(join(root, '.git'))) return walk(root, '').sort();
  const r = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ls-files failed (exit ${r.status})`);
  const listed = r.stdout.split('\0').filter((p) => p !== '' && existsSync(join(root, p)));
  return [...new Set(listed)].sort();
}
