/** DATA-0: the schemas refuse what the data contract forbids (docs/data-contract.md). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChainsFile, Milestone, ReleaseFile } from '../../src/lib/schema.ts';
import { tinyDataset } from '../lib/fixture.ts';

test('DATA-0 schema rule: unknown fields, over-long text and out-of-order chain numbers are refused', () => {
  const m = tinyDataset().milestones[0];
  assert.equal(Milestone.safeParse(m).success, true);
  assert.equal(Milestone.safeParse({ ...m, extra: 1 }).success, false, 'an unknown field');
  assert.equal(Milestone.safeParse({ ...m, description: 'x'.repeat(141) }).success, false, 'a description over 140 characters');
  assert.equal(Milestone.safeParse({ ...m, url: 'http://example.org/a' }).success, false, 'a link that is not https');
  assert.equal(Milestone.safeParse({ ...m, slug: 'Not A Slug' }).success, false, 'a slug that is not kebab-case');
  const file = { schemaVersion: 1, from: 'a'.repeat(64), order: 'o', chains: [{ index: 0, status: 'retired', nodes: ['a', 'b', 'c'] }, { index: 1, status: 'retired', nodes: ['b', 'c', 'd'] }] };
  assert.equal(ChainsFile.safeParse(file).success, true);
  assert.equal(ChainsFile.safeParse({ ...file, chains: [...file.chains].reverse() }).success, false, 'chain numbers out of order');
  assert.equal(ChainsFile.safeParse({ ...file, chains: [{ index: 0, status: 'retired', nodes: ['a', 'b', 'c'], edges: [] }] }).success, false, 'a retired chain carries no connections');
  assert.equal(ReleaseFile.safeParse({ schemaVersion: 1, milestones: [], connections: [{ id: 'a--b', source: 'a', target: 'b', relationship: 'x', status: 'rejected' }] }).success, false, 'a release lists no status');
});
