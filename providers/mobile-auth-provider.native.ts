import { Platform } from 'react-native';
import { getAuth, verifyPhoneNumber } from '@react-native-firebase/auth';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { accountError, authErrorCode } from './account-security';

// The web (type 3) OAuth client of this Firebase project. A value from the environment is used only
// when it is a real client ID: a placeholder such as "your_web_oauth_client_id" left in .env makes
// every Google sign-in fail with DEVELOPER_ERROR.
const DEFAULT_GOOGLE_WEB_CLIENT_ID = '942129733688-mh6cllv4vcrtsk5le7et0mkrco7eviui.apps.googleusercontent.com';
export const GOOGLE_WEB_CLIENT_ID = resolveGoogleWebClientId(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID);

export function resolveGoogleWebClientId(configured: string | undefined): string {
  const value = configured?.trim();
  return value && /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(value) ? value : DEFAULT_GOOGLE_WEB_CLIENT_ID;
}

let googleConfigured = false;

function configureGoogle() {
  if (googleConfigured) return;
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
  googleConfigured = true;
}

export const mobileAuthAvailable = true;

export function normalizeGoogleSignInError(error: unknown): unknown {
  const code = authErrorCode(error);
  const withCode = (next: Error & { code: string }) => Object.assign(next, { nativeCode: code || 'unknown' });
  switch (code) {
    case '10':
    case 'DEVELOPER_ERROR':
      // Android returns this when the app's signing certificate (SHA-1) is not registered for
      // the Firebase Android app, or the web client ID belongs to another project.
      console.warn('Google sign-in DEVELOPER_ERROR: register this build\'s signing SHA-1 and SHA-256 in Firebase, then rebuild with the new google-services.json.');
      return withCode(accountError('account/google-configuration-error'));
    case '7':
    case 'NETWORK_ERROR':
      return accountError('auth/network-request-failed');
    case '12500':
    case 'SIGN_IN_FAILED':
      return withCode(accountError('account/google-sign-in-failed'));
    case '12501':
    case 'SIGN_IN_CANCELLED':
    case statusCodes.SIGN_IN_CANCELLED:
      return accountError('auth/popup-closed-by-user');
    case '12502':
    case 'IN_PROGRESS':
    case statusCodes.IN_PROGRESS:
      return accountError('account/google-sign-in-progress');
    case 'PLAY_SERVICES_NOT_AVAILABLE':
    case statusCodes.PLAY_SERVICES_NOT_AVAILABLE:
      return accountError('account/google-play-services-unavailable');
    default:
      // Keep account/ and auth/ errors as they are; anything else from the library gets its code shown.
      if (code.startsWith('account/') || code.startsWith('auth/')) return error;
      console.warn('Google sign-in failed with an unexpected code', code);
      return withCode(accountError('account/google-sign-in-failed'));
  }
}

/** Forget the Google account chosen on this device, so the next sign-in can pick another one. */
export async function signOutMobileGoogle(): Promise<void> {
  try {
    configureGoogle();
    await GoogleSignin.signOut();
  } catch {
    // Signing out of Firebase is what matters; the Google account cache is a convenience.
  }
}

export async function getMobileGoogleIdToken(): Promise<string> {
  try {
    configureGoogle();
    if (Platform.OS === 'android') {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    }
    const response = await GoogleSignin.signIn();
    if (response.type !== 'success') throw accountError('auth/popup-closed-by-user');
    if (!response.data.idToken) throw accountError('account/google-token-missing');
    return response.data.idToken;
  } catch (error) {
    throw normalizeGoogleSignInError(error);
  }
}

export async function requestMobilePhoneVerification(phoneNumber: string): Promise<{ verificationId: string; code?: string }> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const listener = verifyPhoneNumber(getAuth(), phoneNumber);
    listener.on('state_changed', snapshot => {
      if (settled) return;
      if (snapshot.error || snapshot.state === 'error') {
        settled = true;
        reject(snapshot.error ?? accountError('auth/missing-verification-id'));
        return;
      }
      if ((snapshot.state === 'sent' || snapshot.state === 'verified') && snapshot.verificationId) {
        settled = true;
        resolve({ verificationId: snapshot.verificationId, ...(snapshot.code ? { code: snapshot.code } : {}) });
      }
    }, error => {
      if (!settled) { settled = true; reject(error); }
    });
  });
}
