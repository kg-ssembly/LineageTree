const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSyntheticFamily } = require('../scripts/lib/synthetic-family.cjs');

test('synthetic seed tree is deterministic, about 300 people, and internally consistent', () => {
  const first = buildSyntheticFamily({ treeId: 't', ownerId: 'o' });
  const second = buildSyntheticFamily({ treeId: 't', ownerId: 'o' });
  assert.deepEqual(first, second);
  assert.ok(first.people.length >= 250 && first.people.length <= 300, `got ${first.people.length}`);
  const ids = new Set(first.people.map((person) => person.id));
  assert.equal(ids.size, first.people.length);
  for (const relationship of first.relationships) {
    assert.ok(ids.has(relationship.fromPersonId) && ids.has(relationship.toPersonId));
  }
  assert.equal(new Set(first.relationships.map((relationship) => relationship.id)).size, first.relationships.length);
  const childParentCounts = new Map();
  for (const relationship of first.relationships.filter((item) => item.type === 'parent-child')) {
    childParentCounts.set(relationship.toPersonId, (childParentCounts.get(relationship.toPersonId) ?? 0) + 1);
  }
  assert.ok([...childParentCounts.values()].every((count) => count === 2));
});
