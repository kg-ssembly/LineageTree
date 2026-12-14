const test = require('node:test');
const assert = require('node:assert/strict');
const { GedcomImportFunction, importNeedsApproval } = require('../lib/functions/src/services/gedcom-import-function');

// Minimal in-memory Firestore: enough for consumeLimit, document reads, batches.
function fakeDb(seed = {}) {
  const store = new Map(Object.entries(seed));
  const ref = (path) => ({
    path,
    get: async () => ({ exists: store.has(path), id: path.split('/').pop(), data: () => store.get(path), ref: ref(path) }),
  });
  const db = {
    store,
    collection: (name) => ({ doc: (id) => ref(`${name}/${id}`) }),
    runTransaction: async (fn) => fn({
      get: async (r) => r.get(),
      set: (r, data) => store.set(r.path, data),
    }),
    batch: () => {
      const ops = [];
      return {
        set: (r, data) => ops.push(() => store.set(r.path, data)),
        update: (r, data) => ops.push(() => store.set(r.path, { ...store.get(r.path), ...data })),
        commit: async () => ops.forEach((op) => op()),
      };
    },
  };
  return db;
}

function tree(overrides = {}) {
  return {
    name: 'Ndlovu', ownerId: 'owner', editorIds: ['owner', 'editor'], memberIds: ['owner', 'editor', 'viewer'],
    collaborators: [
      { userId: 'owner', role: 'owner', displayName: 'Owner' },
      { userId: 'editor', role: 'editor', displayName: 'Editor' },
      { userId: 'viewer', role: 'viewer', displayName: 'Viewer' },
    ],
    approvalWindowHours: 0, personAssignments: {}, surnameVariantGroups: [],
    ...overrides,
  };
}

const GEDCOM = [
  '0 HEAD', '1 GEDC', '2 VERS 5.5.1', '1 CHAR UTF-8',
  '0 @I1@ INDI', '1 NAME Themba /Ndlovu/', '1 SEX M', '1 BIRT', '2 DATE 7 APR 1913',
  '0 @I2@ INDI', '1 NAME Anna /Ndlovu/', '1 NAME Anna /Dlamini/', '2 TYPE birth', '1 SEX F',
  '0 @I3@ INDI', '1 NAME Sello /Ndlovu/',
  '0 @F1@ FAM', '1 HUSB @I1@', '1 WIFE @I2@', '1 CHIL @I3@', '0 TRLR', '',
].join('\n');

test('an editor imports people, relationships and history records when no approval is needed', async () => {
  const db = fakeDb({ 'trees/t1': tree() });
  const result = await new GedcomImportFunction(db).import('editor', { treeId: 't1', gedcom: GEDCOM, operationId: 'op-1' });
  assert.deepEqual([result.peopleAdded, result.relationshipsAdded], [3, 3]);
  const people = [...db.store.entries()].filter(([path]) => path.startsWith('persons/')).map(([, value]) => value);
  assert.equal(people.length, 3);
  const anna = people.find((person) => person.firstName === 'Anna');
  assert.equal(anna.maidenName, 'Dlamini');
  assert.equal(anna.treeId, 't1');
  assert.equal(people.find((person) => person.firstName === 'Themba').birthDate, '1913-04-07');
  assert.equal([...db.store.keys()].filter((path) => path.startsWith('relationships/')).length, 3);
  const history = [...db.store.entries()].filter(([path]) => path.startsWith('approvalRequests/')).map(([, value]) => value);
  assert.equal(history.length, 3);
  assert.ok(history.every((entry) => entry.status === 'applied' && entry.operation === 'create-person'));
  await assert.rejects(
    new GedcomImportFunction(db).import('editor', { treeId: 't1', gedcom: GEDCOM, operationId: 'op-1' }),
    /already been imported/,
  );
});

test('viewers cannot import, and trees that need approval refuse a whole-file import', async () => {
  await assert.rejects(
    new GedcomImportFunction(fakeDb({ 'trees/t1': tree() })).import('viewer', { treeId: 't1', gedcom: GEDCOM, operationId: 'op' }),
    /Only editors/,
  );
  await assert.rejects(
    new GedcomImportFunction(fakeDb({ 'trees/t1': tree({ approvalWindowHours: 24 }) })).import('editor', { treeId: 't1', gedcom: GEDCOM, operationId: 'op' }),
    /need approval/,
  );
});

test('approval policy: a sole owner needs nobody, an editor with another editor does', () => {
  assert.equal(importNeedsApproval({ ...tree({ approvalWindowHours: 24 }), collaborators: [{ userId: 'owner', role: 'owner' }] }, 'owner'), false);
  assert.equal(importNeedsApproval(tree({ approvalWindowHours: 24 }), 'editor'), true);
  assert.equal(importNeedsApproval(tree({ approvalWindowHours: 0 }), 'editor'), false);
});

test('bad input is rejected before any work', async () => {
  const fn = new GedcomImportFunction(fakeDb({ 'trees/t1': tree() }));
  await assert.rejects(fn.import('editor', { treeId: 't1', gedcom: 'hello', operationId: 'op' }), /not a GEDCOM file/);
  await assert.rejects(fn.import('editor', { treeId: '../x', gedcom: GEDCOM, operationId: 'op' }), /Choose a GEDCOM file/);
});
