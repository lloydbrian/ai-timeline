/** A throwaway copy of parts of the repository, for tests that run scripts which write files. */
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export const REPO = resolve(import.meta.dirname, '../..');

export interface Sandbox {
  dir: string;
  run: (script: string, ...args: string[]) => { code: number | null; out: string };
  done: () => void;
}

export function sandbox(paths: string[] = ['src', 'scripts', 'data', 'packages', 'tests/fixtures', 'package.json']): Sandbox {
  const dir = mkdtempSync(join(tmpdir(), 'ai-timeline-test-'));
  for (const p of paths) cpSync(join(REPO, p), join(dir, p), { recursive: true });
  symlinkSync(join(REPO, 'node_modules'), join(dir, 'node_modules'), 'dir');
  return {
    dir,
    run: (script, ...args) => {
      const r = spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: 'utf8' });
      return { code: r.status, out: (r.stdout ?? '') + (r.stderr ?? '') };
    },
    done: () => rmSync(dir, { recursive: true, force: true }),
  };
}
