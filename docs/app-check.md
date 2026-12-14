# Firebase App Check

App Check makes Firebase reject requests that do not come from the real Lineage Tree apps
(web, Android, iOS). The code is in place but **off by default**: nothing changes until the
keys below are set, and callable Cloud Functions only enforce it when `ENFORCE_APP_CHECK=true`.

| Piece | File | Switch |
| --- | --- | --- |
| Web client | `providers/app-check.ts` | `EXPO_PUBLIC_FIREBASE_APPCHECK_SITE_KEY` |
| Native client | `providers/app-check.native.ts` (`@react-native-firebase/app-check` bridged into the JS SDK) | `EXPO_PUBLIC_FIREBASE_APPCHECK_NATIVE=true` |
| Callable functions | `functions/src/shared/app-check.ts` (`callable()` wrapper) | `ENFORCE_APP_CHECK=true` in `functions/.env.<projectId>` |

App Check is skipped automatically in emulator mode (`EXPO_PUBLIC_USE_EMULATORS=true`).

## 1. Web (reCAPTCHA Enterprise)

1. Google Cloud Console → Security → reCAPTCHA Enterprise → **Create key**: type *Website*,
   domains `lineagetree.web.app`, `lineagetree.firebaseapp.com` (and `localhost` for testing).
2. Firebase Console → App Check → Apps → the web app → **reCAPTCHA Enterprise** → paste the site key → Save.
3. Put the key in `.env` / the hosting build environment:
   `EXPO_PUBLIC_FIREBASE_APPCHECK_SITE_KEY=<site key>`, then rebuild and redeploy hosting.

## 2. Android (Play Integrity)

1. Firebase Console → App Check → Apps → Android app → **Play Integrity** → Register.
   Add the SHA-256 of the **Play app signing** certificate (Play Console → Setup → App integrity)
   and of the EAS upload key (`eas credentials`).
2. Link the Google Cloud project in Play Console → App integrity → Play Integrity API.
3. Set `EXPO_PUBLIC_FIREBASE_APPCHECK_NATIVE=true` as an EAS environment variable and build a
   **new native binary** (`@react-native-firebase/app-check` is a native module; an OTA update is not enough).

## 3. iOS (App Attest)

1. Firebase Console → App Check → Apps → iOS app → **App Attest** (DeviceCheck as fallback) → Register,
   with your Apple Team ID.
2. Enable the App Attest capability for `com.ssembly.lineagetree` in the Apple Developer portal.
3. Same env var and new native build as Android.

## 4. Development builds

Dev builds (`__DEV__`) use the debug provider. Run the app once, copy the debug token it logs,
add it under Firebase Console → App Check → Apps → ⋮ → **Manage debug tokens**, and set
`EXPO_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN=<token>` locally. Never ship a debug token in production.

## 5. Turn on enforcement (only after the metrics look healthy)

1. Firebase Console → App Check → APIs: watch **Cloud Firestore**, **Cloud Storage** and
   **Authentication** metrics for a few days. "Verified requests" should be close to 100%
   (old app versions without App Check show up as unverified).
2. Click **Enforce** for Firestore, Storage and Authentication.
3. For callable functions add `ENFORCE_APP_CHECK=true` to `functions/.env.lineagetree` and run
   `npm run deploy:functions`. To roll back, set it to `false` and redeploy.

## Related hardening (Google Cloud Console)

- APIs & Services → Credentials → the browser API key: restrict **HTTP referrers** to
  `https://lineagetree.web.app/*`, `https://lineagetree.firebaseapp.com/*` and `http://localhost:*/*`.
- Restrict the Android key to package `com.ssembly.lineagetree` + SHA-1, and the iOS key to the bundle id.
- Restrict each key's **API restrictions** to the Firebase APIs the app uses.
