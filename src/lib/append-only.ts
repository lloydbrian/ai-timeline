/**
 * CC-4 and ADR-003, ADR-007: connections.json, published-ids.json and the chain
 * numbers in chains.json are only appended to. Compared with the version on main:
 *
 * - every earlier connection is still there, in the same place, joining the same
 *   milestones; new connections come only at the end;
 * - design-phase evidence is never edited, not even its check date: it is
 *   replaced by new evidence or left as it is;
 * - new evidence means a fetched page's quote or hash that differs from main's
 *   (EV-5 requires both); a new check date or note is not new evidence;
 * - a relationship never changes without new evidence that states it;
 * - a verified connection may become rejected (a page stopped stating the link);
 *   a connection rejected on main becomes verified again only with new evidence,
 *   and, when main records an earlier reinstatement, a new one dated after it.
 *   Whether a reinstatement record is required or allowed at all is EV-4's rule
 *   (only the 18 design-phase rejections carry one);
 * - every chain number on main still names the same milestones (live or retired).
 */
import type { ChainEntry, Connection } from './schema.ts';
import type { Violation } from './evidence.ts';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** New evidence that can state a relationship: a fetched page's quote or hash that main does not have. */
const restated = (b: Connection, c: Connection) =>
  c.evidence.method !== 'design-phase' && (c.evidence.quote !== b.evidence.quote || c.evidence.pageSha256 !== b.evidence.pageSha256);

export function appendOnlyConnections(base: readonly Connection[], current: readonly Connection[]): Violation[] {
  const out: Violation[] = [];
  base.forEach((b, i) => {
    const c = current[i];
    const v = (message: string) => out.push({ rule: 'CC-4', id: b.id, message });
    if (!c) {
      v(`entry ${i} was removed (the file has ${current.length} entries, main has ${base.length})`);
      return;
    }
    if (c.id !== b.id) {
      v(`entry ${i} is now "${c.id}": entries were reordered or removed`);
      return;
    }
    if (c.source !== b.source || c.target !== b.target) v('the milestones of an existing connection changed');
    if (b.evidence.method === 'design-phase' && c.evidence.method === 'design-phase' && !same(c.evidence, b.evidence)) {
      v('design-phase evidence was edited; replace it with new evidence (a quote and the page hash) instead');
    }
    if (c.relationship !== b.relationship && !restated(b, c)) {
      v(`the relationship changed from "${b.relationship}" to "${c.relationship}" without new evidence that states it (a new quote or page hash)`);
    }
    if (b.status === 'rejected' && c.status === 'verified' && !restated(b, c)) {
      v('was rejected on main and is now verified without new evidence (a new quote or page hash)');
    }
    if (b.status === 'rejected' && c.status === 'verified' && b.reinstated && !(c.reinstated && c.reinstated.date > b.reinstated.date)) {
      v(`was reinstated on ${b.reinstated.date} and rejected again; verifying it again needs a new reinstatement record dated after that`);
    }
  });
  return out;
}

export function appendOnlyIds(base: readonly string[], current: readonly string[], rule = 'DATA-4'): Violation[] {
  const out: Violation[] = [];
  base.forEach((id, i) => {
    if (current[i] !== id) out.push({ rule, id, message: `entry ${i} is now "${current[i] ?? '(missing)'}": ids were reordered or removed` });
  });
  return out;
}

/** ADR-007: a chain number, once given, always names the same milestones. */
export function appendOnlyChains(base: readonly ChainEntry[], current: readonly ChainEntry[]): Violation[] {
  const out: Violation[] = [];
  base.forEach((b, i) => {
    const c = current[i];
    const id = `chain ${b.index}`;
    if (!c) out.push({ rule: 'CC-4', id, message: `was removed (chains.json has ${current.length} chains, main has ${base.length}); numbers are never dropped` });
    else if (c.index !== b.index || !same(c.nodes, b.nodes)) {
      out.push({ rule: 'CC-4', id, message: `now names ${c.nodes.join(' > ')} instead of ${b.nodes.join(' > ')}; chain numbers are never reused` });
    }
  });
  return out;
}
