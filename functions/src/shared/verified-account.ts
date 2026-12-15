import { HttpsError } from 'firebase-functions/v2/https';

type TokenLike = {
  email?: string;
  email_verified?: boolean;
  firebase?: { sign_in_provider?: string; identities?: Record<string, unknown> };
} | undefined | null;

/** Providers that prove who the person is on their own. Email links set email_verified. */
const VERIFIED_PROVIDERS = ['google.com', 'phone'];

/**
 * Whether this signed-in account may make sensitive changes. Email/password accounts must
 * verify their address first: until then Firebase can drop their password when someone signs
 * in with Google on the same address, so they must not own trees or approve merges yet.
 */
export function isVerifiedAccount(token: TokenLike) {
  if (!token) return false;
  if (token.email_verified === true) return true;
  const provider = token.firebase?.sign_in_provider;
  if (provider === 'anonymous') return false;
  const identities = Object.keys(token.firebase?.identities ?? {});
  if (VERIFIED_PROVIDERS.includes(provider ?? '') || identities.some((id) => VERIFIED_PROVIDERS.includes(id))) return true;
  // No email at all (for example a custom token): nothing to verify.
  return !token.email;
}

export function assertVerifiedAccount(token: TokenLike) {
  if (!isVerifiedAccount(token)) {
    throw new HttpsError('failed-precondition', 'Verify your email address before making this change. Check your inbox for the verification link.', { reason: 'email-not-verified' });
  }
}
