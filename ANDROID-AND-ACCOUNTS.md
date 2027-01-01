# Folio Android and account architecture

## Android packaging

The Android build uses Capacitor 7. The web app is copied into `www/` and the Capacitor App and Filesystem APIs are bundled into `www/js/native-bridge.bundle.js`. The website itself continues to run without the native bridge.

The Android project still needs to be generated with `npx cap add android`, then its main activity must receive an Android document-open intent filter for EPUB files. The intent filter must handle both `application/epub+zip` and `application/octet-stream` with an `.epub` path pattern, using ACTION_VIEW and CATEGORY_DEFAULT. Android's Storage Access Framework/content URI must be read through ContentResolver; a content URI must not be treated as a filesystem path. The current JS intake path is a bridge contract, not yet a verified end-to-end Android file-open implementation.

## Google accounts and separate libraries

Folio should use Firebase Authentication with Google as the identity provider. A stable Firebase UID—not the email address—must identify a library. Each signed-in UID gets its own local IndexedDB namespace and its own cloud namespace. Signing out must not delete another account's local database. Switching accounts must close the active reader, switch the database namespace, reload books/folders/preferences, and never merge accounts automatically.

Cloud sync requires Firebase project configuration plus Firestore and Cloud Storage. EPUB binaries, parsed chapters, metadata, folders, annotations, and reading progress need an explicit sync design. Google sign-in by itself does not back up files. Until cloud sync is configured and tested, the device's local library remains the source of truth and a manual export/restore path is required.

## Required project setup before enabling sign-in/sync

1. Create a Firebase project owned by the app owner.
2. Register the Folio web app and provide its Firebase web configuration (these client config values are not server secrets).
3. Enable Google as an Authentication provider and add the deployed Folio domain to Authorized domains.
4. Create Firestore and Cloud Storage, then apply UID-scoped security rules so users can access only records and objects under their own UID.
5. For native Android Google sign-in, register the Android application ID `com.sonalmirani.folio` and its signing certificate fingerprints. The final signing certificate is needed before production OAuth setup.

Do not commit service-account JSON, private keys, signing keystores, or keystore passwords to GitHub. Never treat an email address supplied by the client as an authorization boundary; enforce UID ownership in Firebase security rules.

## Current status

This repository branch contains the initial Capacitor configuration and native JavaScript bridge build step. It does not yet contain a generated Android project, a verified Android EPUB intent handler, Google sign-in, Firebase rules, cloud sync, or a distributable APK. Those steps require the Android project build and the owner's Firebase project configuration.
