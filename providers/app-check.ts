import type { FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';

/**
 * Web App Check. Initialises only when EXPO_PUBLIC_FIREBASE_APPCHECK_SITE_KEY is set,
 * so local development and emulator runs keep working without a reCAPTCHA key.
 * See docs/app-check.md.
 */
export function setupAppCheck(app: FirebaseApp) {
  const siteKey = process.env.EXPO_PUBLIC_FIREBASE_APPCHECK_SITE_KEY?.trim();
  if (!siteKey || process.env.EXPO_PUBLIC_USE_EMULATORS === 'true') return null;
  if (process.env.EXPO_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN) {
    (globalThis as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      process.env.EXPO_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN === 'true' ? true : process.env.EXPO_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN;
  }
  try {
    return initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (error) {
    console.warn('[AppCheck] Web App Check could not start.', error);
    return null;
  }
}
