# Lineage Tree

A React Native + Expo family tree app backed by Firebase Authentication, Firestore, and Storage.

See [reliability release and rollout](docs/reliability-release.md) for the release gate,
local browser/emulator tests, performance diagnostics, and migration/deployment order.

## Implemented features

- Multiple family trees per signed-in user
- Main tabbed workspace for tree, members, settings, and profile
- Create, rename, delete, and list trees
- Shared-tree access with owner, editor, and viewer roles
- Owner-managed collaborator add/remove support by email
- Owner-only tree deletion enforced in Firestore rules
- Self-to-person assignment for collaborators
- Approval requests for person and relationship changes when review is needed
- Person create, edit, delete with:
  - first name
  - last name
  - date-picker birth date input
  - gender
  - notes
  - photos from library or camera capture
  - life events and preferred photo selection
- Relationship management with:
  - parent -> child links
  - spouse <-> spouse links
  - duplicate prevention
  - relationship removal
- Live UI updates through Firestore subscriptions

## Configuration (not committed)

Secrets and per-project config files are **not** in git. Ask a maintainer for them or recreate them:

| File | What it holds | Where to get it |
| --- | --- | --- |
| `.env` | `EXPO_PUBLIC_*` app config (copy `.env.example`) | Firebase Console → Project settings → Your apps → Web app config |
| `google-services.json` | Android Firebase config | Firebase Console → Project settings → Android app → download |
| `GoogleService-Info.plist` | iOS Firebase config | Firebase Console → Project settings → iOS app → download |
| `functions/.env.<projectId>` | Functions parameters (copy `functions/.env.example`) | Values from the maintainer; `SENDGRID_API_KEY` is a Functions secret (`firebase functions:secrets:set`) |

EAS builds: `.easignore` uploads your local `.env`, `google-services.json` and `GoogleService-Info.plist`
when you build from your machine. For builds that run without those files (CI, the EAS preview workflow),
store them in EAS instead:

```powershell
eas env:create --environment preview --name EXPO_PUBLIC_FIREBASE_API_KEY --value <value> --visibility plaintext
eas env:create --environment preview --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json
eas env:create --environment preview --name GOOGLE_SERVICE_INFO_PLIST --type file --value ./GoogleService-Info.plist
```

The full variable list, including the optional App Check keys, is in `.env.example`. App Check setup: [docs/app-check.md](docs/app-check.md).

Note: these files were committed in earlier history. Firebase web config is public by design, but restrict the API keys
in Google Cloud Console (HTTP referrers / Android package / iOS bundle) as described in docs/app-check.md.

## Run locally

```powershell
npm install
npm start
```

## Run the web app locally

```powershell
npm run web
```

## Export the web build

This project uses Expo web export and outputs the static site to `dist/`.

```powershell
npm run export:web
```

## Deploy the web app to Firebase Hosting

This repo is configured for Firebase Hosting with the default Firebase project set to `lineagetree` in `.firebaserc`.

Note: Expo web export emits some runtime assets, including icon fonts, under `dist/assets/node_modules/`. Firebase Hosting must not ignore that path during deploys or the deployed site will serve `index.html` instead of the font files.

First-time setup:

```powershell
npm install
npx firebase-tools login
```

Then deploy:

```powershell
npm run deploy:web
```

That command will:

1. export the Expo web app into `dist/`
2. deploy only Firebase Hosting

## Shared tree permissions

- **Owner**: can rename/delete the tree, manage collaborators, and edit people/relationships
- **Editor**: can edit people and relationships, including approval-driven changes
- **Viewer**: can read the tree but cannot make changes

## Notes

- Tree deletion removes linked people, relationships, photos, and approval requests together.
- Some legacy screen files remain in the repo for reference, but the active app entry point is the `Main` stack flow.

## Type-check

```powershell
npx tsc --noEmit
```

## Firebase rules to deploy

```powershell
npm run deploy:firebase
```
