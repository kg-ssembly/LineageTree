import test from 'node:test';
import assert from 'node:assert/strict';
import type { ApprovalRequest } from '../components/dto/approval';
import type { PersonRecord } from '../components/dto/person';
import type { RelationshipRecord } from '../components/dto/relationship';
import { buildPendingOverlay, isAwaitingApproval, JUST_APPLIED_WINDOW_MS } from '../components/pending-changes';

const person = (id: string) => ({ id, treeId: 't', firstName: id, lastName: 'X' }) as PersonRecord;
const rel = (id: string, fromPersonId: string, toPersonId: string, type: RelationshipRecord['type'] = 'parent-child') => ({ id, treeId: 't', type, fromPersonId, toPersonId }) as RelationshipRecord;
const NOW = Date.parse('2026-12-14T12:00:00.000Z');
let counter = 0;
const request = (operation: ApprovalRequest['operation'], extra: Partial<ApprovalRequest>) => ({
  id: `r${counter += 1}`, treeId: 't', entityType: operation.endsWith('person') ? 'person' : 'relationship', operation, targetId: '', title: '', description: '',
  status: 'pending', decisionMode: 'manual', requestedByUserId: 'u1', requestedByLabel: 'Thandi', eligibleApproverIds: ['u2'], payload: {},
  expiresAt: '', expiresAtMillis: 0, createdAt: `2026-12-14T11:00:${String(counter).padStart(2, '0')}.000Z`, updatedAt: '2026-12-14T11:00:00.000Z', ...extra,
}) as ApprovalRequest;

test('a pending new person and their links show at once, marked as waiting', () => {
  const overlay = buildPendingOverlay([person('a')], [], [
    request('create-person', { targetId: 'n', payload: { afterPerson: person('n'), relationships: [rel('l1', 'a', 'n')] } }),
  ], NOW);
  assert.deepEqual(overlay.people.map((p) => p.id), ['a', 'n']);
  assert.deepEqual(overlay.relationships.map((r) => r.id), ['l1']);
  assert.equal(overlay.personStates.get('n')?.state, 'pending-add');
  assert.equal(overlay.personStates.get('n')?.requestedByLabel, 'Thandi');
  assert.equal(overlay.relationshipStates.get('l1')?.state, 'pending-add');
});

test('edits, removals and relationship changes mark existing records', () => {
  const overlay = buildPendingOverlay([person('a'), person('b'), person('c')], [rel('l1', 'a', 'b')], [
    request('update-person', { targetId: 'a' }),
    request('delete-person', { targetId: 'b' }),
    request('delete-relationship', { targetId: 'l1' }),
    request('create-relationship', { targetId: 'l2', payload: { relationship: rel('l2', 'a', 'c', 'spouse') } }),
    request('create-relationship', { targetId: 'l3', payload: { relationship: rel('l3', 'a', 'missing') } }),
  ], NOW);
  assert.equal(overlay.personStates.get('a')?.state, 'pending-edit');
  assert.equal(overlay.personStates.get('b')?.state, 'pending-remove');
  assert.equal(overlay.relationshipStates.get('l1')?.state, 'pending-remove');
  assert.equal(overlay.relationshipStates.get('l2')?.state, 'pending-add');
  assert.equal(overlay.relationships.some((r) => r.id === 'l3'), false, 'links to people who are not shown are skipped');
  assert.equal(overlay.people.length, 3);
});

test('an approved addition stays solid until the tree refreshes; rejected ones disappear', () => {
  const applied = request('create-person', { status: 'applied', decidedAt: new Date(NOW - 1000).toISOString(), payload: { afterPerson: person('n') } });
  const rejected = request('create-person', { status: 'rejected', payload: { afterPerson: person('r') } });
  const stale = request('create-person', { status: 'applied', decidedAt: new Date(NOW - JUST_APPLIED_WINDOW_MS - 1).toISOString(), payload: { afterPerson: person('s') } });
  const overlay = buildPendingOverlay([person('a')], [], [applied, rejected, stale], NOW);
  assert.deepEqual(overlay.people.map((p) => p.id), ['a', 'n']);
  assert.equal(overlay.personStates.get('n')?.state, 'just-applied');
  assert.equal(isAwaitingApproval(overlay.personStates.get('n')?.state), false);
  // Once the refreshed tree has the person, the overlay adds nothing.
  const refreshed = buildPendingOverlay([person('a'), person('n')], [], [applied], NOW);
  assert.equal(refreshed.people.length, 2);
  assert.equal(refreshed.personStates.has('n'), false);
});

test('with nothing pending the same arrays come back', () => {
  const people = [person('a')];
  const relationships = [rel('l1', 'a', 'a')];
  const overlay = buildPendingOverlay(people, relationships, [], NOW);
  assert.equal(overlay.people, people);
  assert.equal(overlay.relationships, relationships);
});
