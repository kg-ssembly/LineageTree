import { test, expect, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const backend = createRequire(resolve('functions/package.json'));
const { initializeApp, getApps } = backend('firebase-admin/app');
const { getAuth } = backend('firebase-admin/auth');
const { getFirestore } = backend('firebase-admin/firestore');

// One tree, three people with different roles. Each role sees only the tools it may use.
const TREE = 'roles-tree';
const PASSWORD = 'Test-password-123';
// The current version, so the What's new dialog stays closed.
const APP_VERSION = JSON.parse(readFileSync(resolve('app.json'), 'utf8')).expo.version as string;
const ROLES = {
  owner: { uid: 'roles-owner', email: 'roles-owner@example.invalid', name: 'Role Owner' },
  editor: { uid: 'roles-editor', email: 'roles-editor@example.invalid', name: 'Role Editor' },
  viewer: { uid: 'roles-viewer', email: 'roles-viewer@example.invalid', name: 'Role Viewer' },
} as const;

test.beforeAll(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error('These checks require local emulators.');
  const app = getApps()[0] ?? initializeApp({ projectId: 'demo-lineagetree' });
  const auth = getAuth(app); const db = getFirestore(app);
  const now = '2026-01-01T00:00:00.000Z';
  for (const role of Object.values(ROLES)) {
    try { await auth.createUser({ uid: role.uid, email: role.email, password: PASSWORD, displayName: role.name }); }
    catch (error) { if ((error as { code: string }).code !== 'auth/uid-already-exists') throw error; }
    await db.doc(`users/${role.uid}`).set({ id: role.uid, email: role.email, displayName: role.name, lastSeenAppVersion: APP_VERSION, discoverabilityPromptSeenAt: now, preferredLanguage: 'en' });
  }
  await db.doc(`trees/${TREE}`).set({
    name: 'Roles Family', ownerId: ROLES.owner.uid,
    memberIds: Object.values(ROLES).map((role) => role.uid), editorIds: [ROLES.owner.uid, ROLES.editor.uid],
    collaborators: [
      { userId: ROLES.owner.uid, role: 'owner', email: ROLES.owner.email, displayName: ROLES.owner.name },
      { userId: ROLES.editor.uid, role: 'editor', email: ROLES.editor.email, displayName: ROLES.editor.name },
      { userId: ROLES.viewer.uid, role: 'viewer', email: ROLES.viewer.email, displayName: ROLES.viewer.name },
    ],
    discoverable: false, personAssignments: {}, membershipHistory: [], surnameVariantGroups: [], searchKeywords: [], connectedTreeIds: [],
    approvalWindowHours: 24, createdAt: now, updatedAt: now,
  });
  await db.doc('persons/roles-person').set({
    id: 'roles-person', treeId: TREE, treeMembershipIds: [TREE], treeMemberships: [], ownerId: ROLES.owner.uid,
    firstName: 'Zanele', middleNames: '', lastName: 'Roles', maidenName: '', nicknames: [], birthPlace: '', hometown: '',
    birthDate: '1950-05-04', deathDate: '', lifeStatus: 'living', gender: 'female', notes: '', lifeEvents: [], photos: [], preferredPhotoId: '',
    createdAt: now, updatedAt: now,
  });
});

async function signInTo(page: Page, email: string) {
  await page.goto(`/join/${TREE}`);
  await page.getByRole('button', { name: 'Use email and password', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: /sign in|log in/i, exact: true }).click();
  await page.getByRole('button', { name: 'Open this family tree', exact: true }).click();
  await expect(page.getByText(/Roles Family/).first()).toBeVisible();
}

async function openTreeSettings(page: Page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).filter({ visible: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Family data' })).toBeVisible();
}

for (const [role, expectImport] of [['owner', true], ['editor', true], ['viewer', false]] as const) {
  test(`${role}: family data tools match the role`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Role checks run once, on desktop.');
    await signInTo(page, ROLES[role].email);
    await openTreeSettings(page);
    await expect(page.getByRole('button', { name: 'Print family book' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Export GEDCOM' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Import GEDCOM' })).toHaveCount(expectImport ? 1 : 0);
    // Export is a download on the web.
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export GEDCOM' }).click();
    expect((await download).suggestedFilename()).toBe('roles-family.ged');
    await expect(page.getByText('Startup error', { exact: true })).toHaveCount(0);
  });
}
