/**
 * A gate step's state (GATE-1). A step passes only when it exits 0 and does not
 * report itself unmeasured: a check that is switched off (the token drift check,
 * ADR-005) is UNMEASURED, never PASS. UNMEASURED does not turn the gate red.
 */
export type GateState = 'PASS' | 'FAIL' | 'UNMEASURED';

export function stateOf(status: number | null, out: string): GateState {
  if (status !== 0) return 'FAIL';
  return /^UNMEASURED\b/m.test(out) ? 'UNMEASURED' : 'PASS';
}
