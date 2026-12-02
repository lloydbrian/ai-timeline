/**
 * How a negative control reads one run of its check (CTRL-1, ADR-008). A named
 * test passes only when the runner reports it passing; it fails only when the
 * runner reports that test itself failing. A timeout, a signal, a crash of the
 * whole file, an interrupted run (a test reported cancelled) or a test that did
 * not run is an error, never a failure, so it can never count as proof that a
 * rule is guarded.
 */
export type ControlState = 'pass' | 'fail' | 'error';

export interface Run {
  status: number | null;
  timedOut: boolean;
  out: string;
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

/** The argument for --test-name-pattern that selects the tests whose names start with this text. */
export function namePattern(name: string): string {
  return `^${escape(name)}`;
}

export function outcomeOf(run: Run, check: { test?: string; expect?: RegExp }): { state: ControlState; detail: string } {
  if (run.timedOut) return { state: 'error', detail: 'timed out' };
  if (run.status === null) return { state: 'error', detail: 'stopped by a signal' };
  if (check.test === undefined) {
    if (run.status === 0) return { state: 'pass', detail: 'exit 0' };
    if (check.expect && !check.expect.test(run.out)) return { state: 'error', detail: `exit ${run.status}, without the expected ${check.expect}` };
    return { state: 'fail', detail: `exit ${run.status}` };
  }
  const pass = Number(/ℹ pass (\d+)/.exec(run.out)?.[1] ?? 0);
  const fail = Number(/ℹ fail (\d+)/.exec(run.out)?.[1] ?? 0);
  const cancelled = Number(/ℹ cancelled (\d+)/.exec(run.out)?.[1] ?? 0);
  if (cancelled > 0) return { state: 'error', detail: `${cancelled} test(s) cancelled: the run was interrupted` };
  const name = escape(check.test);
  const passed = new RegExp(`^\\s*✔ ${name}`, 'm').test(run.out);
  const failed = new RegExp(`^\\s*✖ ${name}`, 'm').test(run.out);
  const detail = `pass ${pass}, fail ${fail}`;
  if (run.status === 0 && pass > 0 && fail === 0 && passed) return { state: 'pass', detail };
  if (run.status === 1 && failed) return { state: 'fail', detail };
  return { state: 'error', detail: `${detail}, exit ${run.status}: the named test did not run, or the file crashed` };
}
