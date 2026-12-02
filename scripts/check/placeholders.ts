/**
 * The release check of D16 (ADR-002): a production build must not ship a
 * placeholder such as [CONTACT]. Read-only; run it on the built site before a deploy.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { cli, refuse } from '../lib/cli.ts';
import { findPlaceholders, SCANNED_EXTENSIONS } from '../../src/lib/placeholders.ts';

const USAGE = `
Usage: node scripts/check/placeholders.ts [--dir DIR] [--help]

Scans the built site (default dist/) for deploy-time placeholders such as
[CONTACT], [RETENTION] and [DATE] in ${SCANNED_EXTENSIONS.join(' ')} files.
Read-only: it changes nothing.

Exit: 0 none found; 1 a placeholder is left; 2 bad input or no built site.
`;

const options = cli(USAGE, { dir: { type: 'string' } });
const dir = options.dir ?? 'dist';
if (!existsSync(dir) || !statSync(dir).isDirectory()) refuse(`No built site at "${dir}": build it first.`);

function* files(root: string): Generator<string> {
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (SCANNED_EXTENSIONS.includes(extname(entry.name).toLowerCase())) yield path;
  }
}

let scanned = 0;
let found = 0;
for (const file of files(dir)) {
  scanned += 1;
  for (const p of findPlaceholders(readFileSync(file, 'utf8'))) {
    found += 1;
    console.log(`  ${relative(dir, file)}:${p.line}  ${p.token}`);
  }
}
if (found > 0) {
  console.error(`FAIL  ${found} placeholder(s) left in ${scanned} file(s): type the deploy-time values (runbook R5) and build again.`);
  process.exit(1);
}
console.log(`PASS  no placeholder in ${scanned} file(s) under ${dir}`);
