import type { FirebaseApp } from 'firebase/app';
import { CustomProvider, initializeAppCheck } from 'firebase/app-check';
import { getApp as getNativeApp } from '@react-native-firebase/app';
import {
  getToken as getNativeToken,
  initializeAppCheck as initializeNativeAppCheck,
  ReactNativeFirebaseAppCheckProvider,
} from '@react-native-firebase/app-check';

const TOKEN_LIFETIME_FALLBACK_MS = 30 * 60 * 1000;

/**
 * Native App Check. The app talks to Firestore/Storage/Functions through the Firebase JS SDK,
 * so the native attestation token (Play Integrity / App Attest from @react-native-firebase/app-check)
 * is bridged into the JS SDK with a CustomProvider.
 *
 * Initialises only when EXPO_PUBLIC_FIREBASE_APPCHECK_NATIVE is 'true' and needs a native build
 * that includes @react-native-firebase/app-check. See docs/app-check.md.
 */
export function setupAppCheck(app: FirebaseApp) {
  if (process.env.EXPO_PUBLIC_FIREBASE_APPCHECK_NATIVE !== 'true' || process.env.EXPO_PUBLIC_USE_EMULATORS === 'true') return null;
  try {
    const debugToken = process.env.EXPO_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN || undefined;
    const nativeProvider = new ReactNativeFirebaseAppCheckProvider();
    nativeProvider.configure({
      android: { provider: __DEV__ ? 'debug' : 'playIntegrity', debugToken },
      apple: { provider: __DEV__ ? 'debug' : 'appAttestWithDeviceCheckFallback', debugToken },
    });
    const nativeAppCheck = initializeNativeAppCheck(getNativeApp(), { provider: nativeProvider, isTokenAutoRefreshEnabled: true });
    return initializeAppCheck(app, {
      isTokenAutoRefreshEnabled: true,
      provider: new CustomProvider({
        getToken: async () => {
          const { token } = await getNativeToken(nativeAppCheck, false);
          return { token, expireTimeMillis: readExpiry(token) };
        },
      }),
    });
  } catch (error) {
    console.warn('[AppCheck] Native App Check could not start.', error);
    return null;
  }
}

function readExpiry(token: string) {
  try {
    const payload = JSON.parse(globalThis.atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (typeof payload.exp === 'number') return payload.exp * 1000;
  } catch {
    // Fall through to a conservative lifetime when the token cannot be decoded.
  }
  return Date.now() + TOKEN_LIFETIME_FALLBACK_MS;
}
