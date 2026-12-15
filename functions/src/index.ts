import { onSchedule } from 'firebase-functions/v2/scheduler';
import { searchTreeDirectory, lookupAccount } from './services/tree-directory-function';
import { consumeLimit } from './services/request-limits';
import { ApprovalSubmissionFunction } from './services/approval-submission-function';
import { GedcomImportFunction } from './services/gedcom-import-function';
import { readTreeGraph } from './services/tree-graph-function';
import { createTreeRecord, createSurnameTree } from './services/tree-creation-function';
import { manageCollaborator } from './services/collaborator-function';
import { requestTreeAccess, respondToAccess } from './services/tree-access-function';
import { archivePerson, restoreDeletedPerson } from './services/person-recovery-function';
import { reactToMemory } from './services/memory-reaction-function';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import sgMail from '@sendgrid/mail';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { proposeLinkedUpdates, unlinkProfiles } from './services/linked-profile-function';
import { HttpsError } from 'firebase-functions/v2/https';
import { callable } from './shared/app-check';
import { defineSecret, defineString } from 'firebase-functions/params';
import {
  buildInviteEmailTemplate,
  buildNotificationEmailTemplate,
  buildPasswordResetEmailTemplate,
  buildMagicLinkEmailTemplate,
  buildAccountCreatedEmailTemplate,
  buildAccountDeletionWarningEmailTemplate,
} from '../../constants/email-templates';
import { ApprovalDecisionFunction } from './services/approval-decision-function';
import { MergeReviewFunction } from './services/merge-review-function';
import { TreeDeletionFunction } from './services/tree-deletion-function';
import { AccountLifecycleFunction, type AccountCleanupMode } from './services/account-lifecycle-function';
import { assertVerifiedAccount } from './shared/verified-account';

initializeApp();

const db = getFirestore();
const adminAuth = getAuth();
const approvalDecisionFunction = new ApprovalDecisionFunction(db);
const mergeReviewFunction = new MergeReviewFunction(db);
const treeDeletionFunction = new TreeDeletionFunction(db);

export const createTreeServer = callable({ region: 'us-central1' }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to create a tree.');
  assertVerifiedAccount(request.auth.token);
  const result = await createTreeRecord(db, request.auth.uid, request.data ?? {});
  await recordMeaningfulUse(request.auth.uid);
  return result;
});
export const createSurnameTreeServer = callable({ region: 'us-central1', timeoutSeconds: 540 }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to create a tree.');
  assertVerifiedAccount(request.auth.token);
  const result = await createSurnameTree(db, request.auth.uid, String(request.data?.sourceTreeId ?? ''), String(request.data?.surname ?? ''));
  await recordMeaningfulUse(request.auth.uid);
  return result;
});

export const readTreeGraphServer = callable({ region: 'us-central1' }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to view a family tree.');
  return readTreeGraph(db, request.auth.uid, request.data ?? {});
});
export const manageCollaboratorServer = callable({ region: 'us-central1' }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to manage collaborators.');
  assertVerifiedAccount(request.auth.token);
  return manageCollaborator(db, request.auth.uid, request.data ?? {});
});

export const proposeLinkedProfileUpdates = onDocumentUpdated({ document: 'persons/{personId}', region: 'us-central1', retry: true }, async event => {
  if (event.data) await proposeLinkedUpdates(db, event.params.personId, event.data.before.data(), event.data.after.data(), event.id);
});
export const unlinkProfilesServer = callable({ region: 'us-central1' }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to unlink profiles.');
  await unlinkProfiles(db, request.auth.uid, String(request.data?.requestId ?? ''));
  return { ok: true };
});

export const submitFamilyChangeServer = callable({ region: 'us-central1' }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to submit a change.');
  const result = await new ApprovalSubmissionFunction(db).submit(request.auth.uid, request.data);
  await recordMeaningfulUse(request.auth.uid);
  return result;
});

export const importGedcomServer = callable({ region: 'us-central1', timeoutSeconds: 300, memory: '512MiB' }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to import a family tree.');
  assertVerifiedAccount(request.auth.token);
  const result = await new GedcomImportFunction(db).import(request.auth.uid, request.data);
  await recordMeaningfulUse(request.auth.uid);
  return result;
});

export const searchTreeDirectoryServer = callable({ region: 'us-central1' }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to find a tree.');
  return searchTreeDirectory(db, request.auth.uid, request.data ?? {});
});
export const lookupAccountServer = callable({ region: 'us-central1' }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to find an account.');
  return lookupAccount(db, request.auth.uid, request.data ?? {});
});

const SENDGRID_API_KEY = defineSecret('SENDGRID_API_KEY');
const SENDGRID_FROM_EMAIL = defineString('SENDGRID_FROM_EMAIL');
const SENDGRID_FROM_NAME = defineString('SENDGRID_FROM_NAME');
const APP_BASE_URL = defineString('APP_BASE_URL');
const SUPPORT_EMAIL = defineString('SUPPORT_EMAIL');
const EMAIL_LOGO_URL = defineString('EMAIL_LOGO_URL');
const ACCOUNT_CLEANUP_MODE = defineString('ACCOUNT_CLEANUP_MODE', { default: 'report' });
const ACCOUNT_UNUSED_DAYS = defineString('ACCOUNT_UNUSED_DAYS', { default: '90' });
const ACCOUNT_GRACE_DAYS = defineString('ACCOUNT_GRACE_DAYS', { default: '30' });

type UserRecordShape = {
  email?: string;
  displayName?: string;
};

type TreeCollaboratorShape = {
  userId?: string;
  role?: string;
};

type TreeRecordShape = {
  name?: string;
  ownerId?: string;
  ownerDisplayName?: string;
  editorIds?: string[];
  collaborators?: TreeCollaboratorShape[];
};

type AppNotificationShape = {
  userId?: string;
  type?: string;
  requestedByLabel?: string;
  sourceTreeName?: string;
  message?: string;
  status?: string;
};

function now() {
  return Timestamp.now();
}

function getStringParam(param: ReturnType<typeof defineString>, fallback = '') {
  const value = param.value();
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function normalizeBaseUrl() {
  return getStringParam(APP_BASE_URL, 'https://lineagetree.web.app').replace(/\/+$/, '');
}

function buildBranding() {
  return {
    appName: 'Lineage Tree',
    supportEmail: getStringParam(SUPPORT_EMAIL, 'support@lineagetree.app'),
    logoUrl: getStringParam(EMAIL_LOGO_URL),
  };
}

function buildLoginUrl() {
  return `${normalizeBaseUrl()}/login`;
}

function buildAppHomeUrl() {
  return `${normalizeBaseUrl()}/`;
}

function setSendGridKey() {
  sgMail.setApiKey(SENDGRID_API_KEY.value());
}

async function recordDelivery(id: string, payload: Record<string, unknown>) {
  await db.collection('emailDeliveries').doc(id).set({
    ...payload,
    updatedAt: now(),
  }, { merge: true });
}

async function sendTransactionalEmail(options: {
  deliveryId?: string;
  accountUserId?: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  category: string;
}) {
  const fromEmail = getStringParam(SENDGRID_FROM_EMAIL);
  if (!fromEmail) {
    throw new HttpsError('failed-precondition', 'SENDGRID_FROM_EMAIL is not configured.');
  }

  const fromName = getStringParam(SENDGRID_FROM_NAME, 'Lineage Tree');
  const deliveryRef = options.deliveryId ? db.collection('emailDeliveries').doc(options.deliveryId) : null;
  if (deliveryRef) {
    const existing = await deliveryRef.get();
    if (existing.exists && existing.data()?.status === 'sent') {
      return { deduplicated: true };
    }
  }

  setSendGridKey();
  await sgMail.send({
    to: options.to,
    from: {
      email: fromEmail,
      name: fromName,
    },
    replyTo: {
      email: getStringParam(SUPPORT_EMAIL, fromEmail),
      name: getStringParam(SENDGRID_FROM_NAME, 'Lineage Tree'),
    },
    subject: options.subject,
    html: options.html,
    text: options.text,
    categories: [options.category],
  });

  if (options.deliveryId) {
    await recordDelivery(options.deliveryId, {
      category: options.category,
      ...(options.accountUserId ? { accountUserId: options.accountUserId } : {}),
      status: 'sent',
      to: options.to,
      subject: options.subject,
      sentAt: now(),
    });
  }

  return { deduplicated: false };
}

async function sendAccountDeletionWarning(user: import('firebase-admin/auth').UserRecord, deletionDate: Date) {
  if (!user.email) throw new Error('A deliverable email address is required before scheduling account deletion.');
  const template = buildAccountDeletionWarningEmailTemplate({
    ...buildBranding(),
    recipientName: user.displayName,
    deletionDate: deletionDate.toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
    keepAccountUrl: buildLoginUrl(),
  });
  await sendTransactionalEmail({
    deliveryId: `account-deletion-warning-${user.uid}`,
    accountUserId: user.uid,
    to: user.email,
    subject: template.subject,
    html: template.html,
    text: template.text,
    category: 'account-retention',
  });
}

const accountLifecycleFunction = new AccountLifecycleFunction(db, adminAuth, sendAccountDeletionWarning);

async function recordMeaningfulUse(userId: string) {
  try {
    await accountLifecycleFunction.markMeaningfulUse(userId);
  } catch (error) {
    // The product action already succeeded. Activity telemetry must never turn
    // that success into a client-visible failure.
    console.error('Unable to record meaningful account use', { userId, error });
  }
}

async function getUserById(userId: string) {
  const snapshot = await db.collection('users').doc(userId).get();
  if (!snapshot.exists) {
    throw new HttpsError('not-found', 'The user record could not be found.');
  }

  return snapshot.data() as UserRecordShape;
}

async function getTreeById(treeId: string) {
  const snapshot = await db.collection('trees').doc(treeId).get();
  if (!snapshot.exists) {
    throw new HttpsError('not-found', 'The family tree could not be found.');
  }

  return snapshot.data() as TreeRecordShape;
}

function assertAuthenticated(uid?: string) {
  if (!uid) {
    throw new HttpsError('unauthenticated', 'You must be signed in to perform this action.');
  }
}

function isTreeEditor(tree: TreeRecordShape, userId: string) {
  return Array.isArray(tree.editorIds) && tree.editorIds.includes(userId);
}

function roleLabel(role?: string) {
  if (!role) {
    return 'Viewer';
  }

  return role.charAt(0).toUpperCase() + role.slice(1);
}

export const sendWelcomeEmail = callable(
  {
    region: 'us-central1',
    secrets: [SENDGRID_API_KEY],
  },
  async (request) => {
    assertAuthenticated(request.auth?.uid);

    const user = await getUserById(request.auth!.uid);
    if (!user.email) {
      throw new HttpsError('failed-precondition', 'The signed-in account does not have an email address.');
    }

    const template = buildAccountCreatedEmailTemplate({
      ...buildBranding(),
      recipientName: user.displayName,
      loginUrl: buildAppHomeUrl(),
    });

    await sendTransactionalEmail({
      deliveryId: `welcome-${request.auth!.uid}`,
      accountUserId: request.auth!.uid,
      to: user.email,
      subject: template.subject,
      html: template.html,
      text: template.text,
      category: 'welcome',
    });

    return { ok: true };
  },
);

export const sendTreeInviteEmail = callable(
  {
    region: 'us-central1',
    secrets: [SENDGRID_API_KEY],
  },
  async (request) => {
    assertAuthenticated(request.auth?.uid);
    const treeId = typeof request.data?.treeId === 'string' ? request.data.treeId.trim() : '';
    const collaboratorUserId = typeof request.data?.collaboratorUserId === 'string' ? request.data.collaboratorUserId.trim() : '';

    if (!treeId || !collaboratorUserId) {
      throw new HttpsError('invalid-argument', 'treeId and collaboratorUserId are required.');
    }

    const [tree, recipient, actor] = await Promise.all([
      getTreeById(treeId),
      getUserById(collaboratorUserId),
      getUserById(request.auth!.uid),
    ]);

    if (!isTreeEditor(tree, request.auth!.uid)) {
      throw new HttpsError('permission-denied', 'Only a tree editor can send invite emails.');
    }

    const collaborator = Array.isArray(tree.collaborators)
      ? tree.collaborators.find((entry) => entry?.userId === collaboratorUserId)
      : null;
    if (!collaborator || !recipient.email) {
      throw new HttpsError('failed-precondition', 'The collaborator could not be resolved for email delivery.');
    }

    const template = buildInviteEmailTemplate({
      ...buildBranding(),
      inviterName: actor.displayName || tree.ownerDisplayName || 'A Lineage Tree collaborator',
      recipientName: recipient.displayName,
      treeName: tree.name || 'your family tree',
      inviteUrl: buildLoginUrl(),
      roleLabel: roleLabel(collaborator.role),
    });

    await sendTransactionalEmail({
      to: recipient.email,
      subject: template.subject,
      html: template.html,
      text: template.text,
      category: 'tree-invite',
    });

    return { ok: true };
  },
);

export const sendPasswordResetEmail = callable(
  {
    region: 'us-central1',
    secrets: [SENDGRID_API_KEY],
  },
  async (request) => {
    const email = typeof request.data?.email === 'string' ? request.data.email.trim().toLowerCase() : '';
    if (!email) {
      throw new HttpsError('invalid-argument', 'An email address is required.');
    }

    await consumeLimit(db, 'password-reset-address', email, 3, 3_600_000);
    await consumeLimit(db, 'password-reset-origin', request.rawRequest.ip ?? 'unknown', 10, 3_600_000);
    try {
      const resetUrl = await adminAuth.generatePasswordResetLink(email);
      const template = buildPasswordResetEmailTemplate({
        ...buildBranding(),
        resetUrl,
        expiresIn: '1 hour',
      });

      await sendTransactionalEmail({
        to: email,
        subject: template.subject,
        html: template.html,
        text: template.text,
        category: 'password-reset',
      });

      return { ok: true };
    } catch (error: any) {
      const authCode = typeof error?.code === 'string' ? error.code : '';
      if (authCode === 'auth/user-not-found') {
        return { ok: true };
      }

      throw error;
    }
  },
);

export const sendMagicLinkEmail = callable(
  {
    region: 'us-central1',
    secrets: [SENDGRID_API_KEY],
  },
  async (request) => {
    const email = typeof request.data?.email === 'string' ? request.data.email.trim().toLowerCase() : '';
    if (!email || !email.includes('@')) {
      throw new HttpsError('invalid-argument', 'A valid email address is required.');
    }

    await consumeLimit(db, 'magic-link-address', email, 3, 3_600_000);
    await consumeLimit(db, 'magic-link-origin', request.rawRequest.ip ?? 'unknown', 10, 3_600_000);

    const signInUrl = await adminAuth.generateSignInWithEmailLink(email, {
      url: `${normalizeBaseUrl()}/login`,
      handleCodeInApp: true,
      android: {
        packageName: 'com.ssembly.lineagetree',
        installApp: false,
      },
      iOS: {
        bundleId: 'com.ssembly.lineagetree',
      },
    });
    const template = buildMagicLinkEmailTemplate({
      ...buildBranding(),
      signInUrl,
      expiresIn: '1 hour',
    });

    await sendTransactionalEmail({
      to: email,
      subject: template.subject,
      html: template.html,
      text: template.text,
      category: 'magic-link',
    });

    return { ok: true };
  },
);

export const sendNotificationEmailOnCreate = onDocumentCreated(
  {
    document: 'notifications/{notificationId}',
    region: 'us-central1',
    secrets: [SENDGRID_API_KEY],
  },
  async (event) => {
    const snapshot = event.data;
    if (!snapshot) {
      return;
    }

    const notification = snapshot.data() as AppNotificationShape;
    if (notification.type !== 'merge-invite' || notification.status !== 'pending' || !notification.userId) {
      return;
    }

    const recipient = await getUserById(notification.userId);
    if (!recipient.email) {
      return;
    }

    const template = buildNotificationEmailTemplate({
      ...buildBranding(),
      recipientName: recipient.displayName,
      title: 'You have a merge invitation',
      summary: notification.message || 'A Lineage Tree collaborator invited you to review a merge.',
      actionLabel: 'Review Invitation',
      actionUrl: buildAppHomeUrl(),
      metadata: [
        { label: 'Invited by', value: notification.requestedByLabel || 'A collaborator' },
        { label: 'Source tree', value: notification.sourceTreeName || 'Family tree' },
      ],
    });

    await sendTransactionalEmail({
      deliveryId: `notification-${event.params.notificationId}`,
      to: recipient.email,
      subject: template.subject,
      html: template.html,
      text: template.text,
      category: 'notification',
    });
  },
);

export const createMergeRequestServer = callable(
  { region: 'us-central1' },
  async (request) => {
    assertAuthenticated(request.auth?.uid);
    assertVerifiedAccount(request.auth?.token);
    const sourceTreeId = typeof request.data?.sourceTreeId === 'string' ? request.data.sourceTreeId.trim() : '';
    const targetTreeId = typeof request.data?.targetTreeId === 'string' ? request.data.targetTreeId.trim() : '';
    if (!sourceTreeId || !targetTreeId || sourceTreeId.includes('/') || targetTreeId.includes('/') || sourceTreeId === targetTreeId) {
      throw new HttpsError('invalid-argument', 'Choose two different trees before starting a merge.');
    }
    return mergeReviewFunction.create(request.auth!.uid, sourceTreeId, targetTreeId);
  },
);

export const reviewMergeRequestServer = callable(
  {
    region: 'us-central1',
  },
  async (request) => {
    assertAuthenticated(request.auth?.uid);
    assertVerifiedAccount(request.auth?.token);

    const requestId = typeof request.data?.requestId === 'string' ? request.data.requestId.trim() : '';
    const decision = request.data?.decision;
    const comment = typeof request.data?.comment === 'string' ? request.data.comment : '';
    const conflictChoices = Array.isArray(request.data?.conflictChoices) ? request.data.conflictChoices : [];
    const selectedMatchIds = Array.isArray(request.data?.selectedMatchIds)
      ? request.data.selectedMatchIds.filter((value: unknown): value is string => typeof value === 'string')
      : undefined;

    if (!requestId || (decision !== 'approve' && decision !== 'reject' && decision !== 'request-changes')) {
      throw new HttpsError('invalid-argument', 'A valid merge review payload is required.');
    }

    return mergeReviewFunction.review(request.auth!.uid, {
      requestId,
      decision,
      comment,
      conflictChoices,
      selectedMatchIds,
    });
  },
);

export const decideApprovalRequestServer = callable(
  {
    region: 'us-central1',
  },
  async (request) => {
    assertAuthenticated(request.auth?.uid);

    const requestId = typeof request.data?.requestId === 'string' ? request.data.requestId.trim() : '';
    const decision = request.data?.decision;
    if (request.data?.auto === true) {
      throw new HttpsError('permission-denied', 'Automatic decisions are performed by the scheduler.');
    }

    if (!requestId || (decision !== 'approve' && decision !== 'reject')) {
      throw new HttpsError('invalid-argument', 'A valid approval decision payload is required.');
    }

    return approvalDecisionFunction.decide(request.auth!.uid, requestId, decision);
  },
);

export const withdrawApprovalRequestServer = callable(
  {
    region: 'us-central1',
  },
  async (request) => {
    assertAuthenticated(request.auth?.uid);
    const requestId = typeof request.data?.requestId === 'string' ? request.data.requestId.trim() : '';
    if (!requestId) throw new HttpsError('invalid-argument', 'Choose the change to withdraw.');
    return approvalDecisionFunction.withdraw(request.auth!.uid, requestId);
  },
);

export const reactToMemoryServer = callable({ region: 'us-central1' }, async (request) => {
  assertAuthenticated(request.auth?.uid);
  return reactToMemory(db, request.auth!.uid, request.data);
});

export const processExpiredApprovalRequestsServer = callable(
  {
    region: 'us-central1',
  },
  async (request) => {
    assertAuthenticated(request.auth?.uid);

    const treeId = typeof request.data?.treeId === 'string' ? request.data.treeId.trim() : '';
    if (!treeId) {
      throw new HttpsError('invalid-argument', 'treeId is required.');
    }

    return approvalDecisionFunction.processExpired(request.auth!.uid, treeId);
  },
);

export const deleteTreeServer = callable(
  {
    region: 'us-central1',
  },
  async (request) => {
    assertAuthenticated(request.auth?.uid);

    const treeId = typeof request.data?.treeId === 'string' ? request.data.treeId.trim() : '';
    if (!treeId) {
      throw new HttpsError('invalid-argument', 'treeId is required.');
    }

    return treeDeletionFunction.deleteTree(request.auth!.uid, treeId);
  },
);


export const restorePersonServer = callable({}, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to restore a person.');
  return restoreDeletedPerson(db, request.auth.uid, String(request.data?.treeId ?? ''), String(request.data?.personId ?? ''), request.data?.restoreLinks !== false);
});

export const archivePersonServer = callable({}, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to remove a person.');
  const treeId = String(request.data?.treeId ?? '');
  const personId = String(request.data?.personId ?? '');
  if (!treeId || !personId || treeId.includes('/') || personId.includes('/')) throw new HttpsError('invalid-argument', 'Choose a person.');
  return archivePerson(db, treeId, personId, request.auth.uid);
});

export const requestTreeAccessServer = callable({}, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to request access.');
  const result = await requestTreeAccess(db, request.auth.uid, String(request.data?.treeId ?? ''));
  await recordMeaningfulUse(request.auth.uid);
  return result;
});
export const respondToTreeAccessServer = callable({}, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in to respond.');
  return respondToAccess(db, request.auth.uid, String(request.data?.notificationId ?? ''), String(request.data?.status ?? ''));
});

export const expireApprovalRequests = onSchedule({ schedule: "every 5 minutes", timeZone: "UTC", timeoutSeconds: 540, maxInstances: 1, retryCount: 3 }, async () => {
  await approvalDecisionFunction.processScheduledExpirations();
});

export const markAccountActiveServer = callable({ region: 'us-central1' }, async request => {
  assertAuthenticated(request.auth?.uid);
  await accountLifecycleFunction.markActive(request.auth!.uid);
  return { ok: true };
});

export const deleteMyAccountServer = callable({ region: 'us-central1' }, async request => {
  assertAuthenticated(request.auth?.uid);
  const authenticatedAtSeconds = Number(request.auth?.token.auth_time ?? 0);
  if (!authenticatedAtSeconds || Date.now() - authenticatedAtSeconds * 1000 > 10 * 60 * 1000) {
    throw new HttpsError('failed-precondition', 'For security, sign out and sign in again before deleting your account.');
  }

  const user = await adminAuth.getUser(request.auth!.uid);
  try {
    await accountLifecycleFunction.deleteAccount(user.uid, user.email);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The account could not be deleted.';
    if (message.includes('shared family activity')) throw new HttpsError('failed-precondition', message);
    throw error;
  }
  return { ok: true };
});

export const processUnusedAccounts = onSchedule({
  schedule: '0 3 * * *',
  timeZone: 'UTC',
  region: 'us-central1',
  timeoutSeconds: 540,
  maxInstances: 1,
  retryCount: 1,
  secrets: [SENDGRID_API_KEY],
}, async () => {
  const configuredMode = getStringParam(ACCOUNT_CLEANUP_MODE, 'report');
  const mode: AccountCleanupMode = configuredMode === 'warn' || configuredMode === 'delete' ? configuredMode : 'report';
  const unusedDays = Math.max(30, Number.parseInt(getStringParam(ACCOUNT_UNUSED_DAYS, '90'), 10) || 90);
  const graceDays = Math.max(14, Number.parseInt(getStringParam(ACCOUNT_GRACE_DAYS, '30'), 10) || 30);
  const summary = await accountLifecycleFunction.run({ mode, unusedDays, graceDays });
  console.info('Unused account lifecycle completed', { mode, unusedDays, graceDays, ...summary });
});
