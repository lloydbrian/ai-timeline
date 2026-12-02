/**
 * The command-line conventions every script here follows: --help prints the
 * usage and exits 0; an unknown option or a missing value prints the problem
 * and the usage to stderr and exits 2. Scripts that change files make no change
 * without --apply (a dry run is the default).
 */
import { parseArgs, type ParseArgsConfig } from 'node:util';

type Options = NonNullable<ParseArgsConfig['options']>;

export function cli<T extends Options>(usage: string, options: T, argv = process.argv.slice(2)) {
  const all = { ...options, help: { type: 'boolean' as const } };
  try {
    const { values } = parseArgs({ args: argv, options: all, strict: true, allowPositionals: false });
    // parseArgs's generic result type drops the added option; it is always a boolean here.
    if ((values as { help?: boolean }).help === true) {
      process.stdout.write(usage.trim() + '\n');
      process.exit(0);
    }
    return values;
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n\n${usage.trim()}\n`);
    process.exit(2);
  }
}

/** Stops with exit 2 and a reason, for bad input the options parser cannot see. */
export function refuse(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(2);
}
