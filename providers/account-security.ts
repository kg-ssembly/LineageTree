export type AccountPhoneChallenge = {
  uid: string;
  verificationId: string;
  purpose: 'link' | 'reauthenticate';
  expiresAt: number;
  autoCode?: string;
};

export function accountError(code: string): Error & { code: string } {
  return Object.assign(new Error(code), { code });
}

export function authErrorCode(error: unknown): string {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String(error.code) : '';
}

export function assertSameAccount(expectedUid: string, actualUid?: string) {
  if (expectedUid !== actualUid) throw accountError('account/session-changed');
}

export function assertRecentAuthentication(authTime: unknown, now = Date.now()) {
  const timestamp = typeof authTime === 'number' ? authTime * 1000 : NaN;
  if (!Number.isFinite(timestamp) || now - timestamp > 5 * 60_000 || timestamp > now + 60_000) {
    throw accountError('auth/requires-recent-login');
  }
}

export function assertPhoneChallenge(
  challenge: AccountPhoneChallenge | null,
  uid: string,
  purpose: AccountPhoneChallenge['purpose'],
  now = Date.now(),
): asserts challenge is AccountPhoneChallenge {
  if (!challenge || challenge.purpose !== purpose || challenge.expiresAt <= now) {
    throw accountError('auth/code-expired');
  }
  assertSameAccount(challenge.uid, uid);
}

export function normalizeAccountPhone(input: string): string {
  const phone = input.trim().replace(/[\s().-]/g, '').replace(/^00/, '+');
  if (!/^\+[1-9]\d{6,14}$/.test(phone)) throw accountError('auth/invalid-phone-number');
  return phone;
}

/** Providers that prove who the person is on their own. Email links mark the email verified. */
const SELF_VERIFYING_PROVIDERS = ['google.com', 'phone'];

/**
 * Email and password accounts must verify their address before using the app. Until then,
 * Firebase may drop their password if someone signs in with Google on the same address.
 * Accounts already proven by Google, phone or an email link are never asked.
 */
export function needsEmailVerification(user: { email?: string | null; emailVerified?: boolean; providerData?: readonly { providerId: string }[] } | null | undefined) {
  if (!user || user.emailVerified || !user.email) return false;
  const providers = (user.providerData ?? []).map(provider => provider.providerId);
  if (providers.some(provider => SELF_VERIFYING_PROVIDERS.includes(provider))) return false;
  return providers.includes('password');
}

/**
 * A sign-in that failed with account-exists-with-different-credential leaves its credential
 * pending. It is linked after the person signs in another way, but only into the account
 * with the same email: never into a different person's account.
 */
export function pendingLinkApplies(pendingEmail: string | null | undefined, signedInEmail: string | null | undefined) {
  if (!pendingEmail || !signedInEmail) return false;
  return pendingEmail.trim().toLowerCase() === signedInEmail.trim().toLowerCase();
}

export function assertRemovableProvider(providers: readonly string[], providerId: string) {
  const unique = new Set(providers);
  if (!unique.has(providerId)) throw accountError('auth/no-such-provider');
  if (unique.size < 2) throw accountError('account/last-sign-in-method');
}

/** The Google Sign-In library's own error code, kept so support can tell configuration problems apart. */
export function googleNativeCode(error: unknown): string | null {
  return typeof error === 'object' && error !== null && 'nativeCode' in error && error.nativeCode
    ? String(error.nativeCode) : null;
}

export function accountSecurityErrorMessage(error: unknown): string | null {
  const message = baseAccountSecurityErrorMessage(error);
  const nativeCode = googleNativeCode(error);
  return message && nativeCode ? `${message} (Google error ${nativeCode})` : message;
}

function baseAccountSecurityErrorMessage(error: unknown): string | null {
  switch (authErrorCode(error)) {
    case 'account/busy': return 'Finish the current sign-in change first.';
    case 'account/session-changed': return 'Your signed-in account changed. Start again from your profile.';
    case 'account/last-sign-in-method': return 'Connect another sign-in method before removing this one.';
    case 'account/native-auth-unavailable': return 'Google and phone sign-in require a development or store build. They are not available in Expo Go.';
    case 'account/google-token-missing': return 'Google did not return a valid sign-in credential. Check the app registration and try again.';
    case 'account/google-configuration-error': return 'Google sign-in is not set up for this version of the app: its signing key or Google client ID does not match Firebase. Sign in with your email link or password for now, then install the latest build.';
    case 'account/google-sign-in-failed': return 'Google could not complete sign-in. Check your Google account and try again.';
    case 'account/google-sign-in-progress': return 'Google sign-in is already open. Finish or cancel it before trying again.';
    case 'account/google-play-services-unavailable': return 'Google Play Services is unavailable or needs an update on this device.';
    case 'functions/resource-exhausted': return 'Too many email requests were made. Wait an hour, then try again.';
    case 'functions/unavailable':
    case 'functions/deadline-exceeded': return 'The email service is temporarily unavailable. Check your connection and try again.';
    case 'functions/failed-precondition': return 'The email service is not configured correctly. Please contact support.';
    case 'functions/internal':
    case 'functions/unknown': return 'The email could not be sent. Please try again later.';
    case 'auth/missing-verification-id': return 'Phone verification could not start. Check the app registration and try again.';
    case 'account/email-change': return 'Use the email address already attached to this account.';
    case 'auth/credential-already-in-use':
    case 'auth/email-already-in-use':
      return 'This sign-in method belongs to a different account. No profiles were merged. Sign into your original account to access its family trees.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already uses this email with another sign-in method. Sign in with your email and password or an email link, and Google will be connected to it automatically. Your existing profile has not changed.';
    case 'auth/requires-recent-login': return 'Verify your current sign-in method, then try again.';
    case 'auth/user-mismatch': return 'Use the Google account already connected to this profile.';
    case 'auth/no-such-provider': return 'This sign-in method is no longer connected. Refresh and try again.';
    case 'auth/invalid-phone-number': return 'Enter a phone number with its country code, for example +27821234567.';
    case 'auth/missing-password': return 'Enter your current password.';
    case 'auth/invalid-verification-code': return 'Enter the six-digit code from the SMS.';
    default: return null;
  }
}
