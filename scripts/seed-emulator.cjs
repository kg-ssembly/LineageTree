// Seeds the local Firebase emulators with three role accounts and a ~300-person tree.
//
//   npm run emulators            (terminal 1: auth, firestore, storage, functions)
//   npm run seed:emulator        (terminal 2)
//   npm run web:emulators        (terminal 3, then sign in at http://localhost:8091)
//
// Accounts (emulator only):  owner@seed.test / editor@seed.test / viewer@seed.test
// Password for all three:    Seed-password-123
const { createRequire } = require('node:module');
const path = require('node:path');
const { buildSyntheticFamily } = require('./lib/synthetic-family.cjs');

const PROJECT_ID = process.env.GCLOUD_PROJECT || 'demo-lineagetree';
const PASSWORD = 'Seed-password-123';
const TREE_ID = 'seed-family';
const USERS = [
  { uid: 'seed-owner', email: 'owner@seed.test', displayName: 'Seed Owner', role: 'owner' },
  { uid: 'seed-editor', email: 'editor@seed.test', displayName: 'Seed Editor', role: 'editor' },
  { uid: 'seed-viewer', email: 'viewer@seed.test', displayName: 'Seed Viewer', role: 'viewer' },
];

async function main() {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('Refusing to seed a non-demo project.');
  process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8089';
  process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9098';
  const backend = createRequire(path.resolve(__dirname, '../functions/package.json'));
  const { initializeApp } = backend('firebase-admin/app');
  const { getAuth } = backend('firebase-admin/auth');
  const { getFirestore } = backend('firebase-admin/firestore');
  const app = initializeApp({ projectId: PROJECT_ID }, 'seed');
  const auth = getAuth(app);
  const db = getFirestore(app);
  const now = new Date().toISOString();

  for (const user of USERS) {
    try {
      await auth.createUser({ uid: user.uid, email: user.email, password: PASSWORD, displayName: user.displayName, emailVerified: true });
    } catch (error) {
      if (error.code !== 'auth/uid-already-exists') throw error;
    }
    await db.doc(`users/${user.uid}`).set({
      id: user.uid, email: user.email, displayName: user.displayName, defaultTreeId: TREE_ID,
      lastSeenAppVersion: '99.0.0', discoverabilityPromptSeenAt: now, preferredLanguage: 'en', createdAt: now,
    });
  }

  const { people, relationships } = buildSyntheticFamily({ treeId: TREE_ID, ownerId: 'seed-owner', today: new Date() });
  const linkedPerson = people[Math.floor(people.length * 0.6)];
  await db.doc(`trees/${TREE_ID}`).set({
    name: 'Seed Family',
    ownerId: 'seed-owner',
    memberIds: USERS.map((user) => user.uid),
    editorIds: USERS.filter((user) => user.role !== 'viewer').map((user) => user.uid),
    collaborators: USERS.map((user) => ({ userId: user.uid, role: user.role, email: user.email, displayName: user.displayName })),
    personAssignments: { 'seed-owner': linkedPerson.id },
    discoverable: false, membershipHistory: [], surnameVariantGroups: [], searchKeywords: ['seed'], connectedTreeIds: [],
    approvalWindowHours: 24, kinshipSystem: 'english', createdAt: now, updatedAt: now,
  });

  const records = [
    ...people.map((person) => [`persons/${person.id}`, person]),
    ...relationships.map((relationship) => [`relationships/${relationship.id}`, relationship]),
  ];
  for (let index = 0; index < records.length; index += 400) {
    const batch = db.batch();
    for (const [docPath, data] of records.slice(index, index + 400)) batch.set(db.doc(docPath), data);
    await batch.commit();
  }

  console.log(`Seeded ${people.length} people and ${relationships.length} relationships in trees/${TREE_ID}.`);
  console.log(`Sign in as ${USERS.map((user) => user.email).join(', ')} with password ${PASSWORD}.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
