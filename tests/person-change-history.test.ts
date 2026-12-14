import test from 'node:test';
import assert from 'node:assert/strict';
import type { ApprovalRequest } from '../components/dto/approval';
import { buildPersonChangeHistory, diffPersonFields } from '../components/person-change-history';

function request(id: string, overrides: Partial<ApprovalRequest>): ApprovalRequest {
  return {
    id, treeId: 't', entityType: 'person', operation: 'update-person', targetId: 'p1', title: '', description: '',
    status: 'applied', decisionMode: 'immediate', requestedByUserId: 'u1', requestedByLabel: 'Glen', eligibleApproverIds: [],
    payload: {}, expiresAt: '', expiresAtMillis: 0, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('person history lists edits, relationship changes and creation newest first', () => {
  const edit = request('edit', {
    createdAt: '2025-06-01T00:00:00.000Z',
    payload: { beforePerson: { firstName: 'Sello', birthDate: '' } as never, afterPerson: { firstName: 'Sello', birthDate: '1962-04-08', notes: 'x' } as never },
  });
  // The same request can arrive from the person query and the tree feed; it is listed once.
  const history = buildPersonChangeHistory('p1', [edit,
    request('create', { operation: 'create-person', createdAt: '2025-01-01T00:00:00.000Z' }),
    request('rel', {
      entityType: 'relationship', operation: 'create-relationship', targetId: 'r1', status: 'pending', createdAt: '2025-07-01T00:00:00.000Z',
      payload: { relationship: { id: 'r1', fromPersonId: 'mother', toPersonId: 'p1' } as never },
    }),
    request('other', { targetId: 'p2', createdAt: '2025-08-01T00:00:00.000Z' }),
    edit,
  ]);
  assert.deepEqual(history.map((entry) => entry.id), ['rel', 'edit', 'create']);
  assert.equal(history[0].otherPersonId, 'mother');
  assert.equal(history[0].status, 'pending');
  assert.deepEqual(history[1].changedFields.sort(), ['birthDate', 'notes']);
});

test('field diff ignores unchanged values and missing snapshots', () => {
  assert.deepEqual(diffPersonFields({ nicknames: ['Ouma'] }, { nicknames: ['Ouma'] }), []);
  assert.deepEqual(diffPersonFields(null, { firstName: 'A' }), []);
});
