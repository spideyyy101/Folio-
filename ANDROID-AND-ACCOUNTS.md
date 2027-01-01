# Folio Android — local library architecture

## Product requirements

The Android app is a separate native package around the existing Folio reader. The published website on `main` must remain unchanged.

- One personal library stored on the Samsung device.
- Import EPUBs from Downloads / My Files and offer Folio as an Android “Open with” option.
- Persist books, reading progress, bookmarks, highlights, notes, folders and preferences locally.
- Provide manual backup and restore initiated by the user.
- No Google sign-in, Firebase, accounts, subscriptions or cloud sync.
- Start with an empty phone library; website sample books remain web-only.

## Android packaging

The Android build uses Capacitor 7. The web app is copied into `www/`; Capacitor App and Filesystem APIs are bundled into `www/js/native-bridge.bundle.js`. The website continues to run without the native bridge.

The build workflow generates the Android project, adds EPUB document intent filters to the main activity, and builds a debug APK. The intent handler and content-URI intake still require end-to-end verification on a Samsung device. In particular, Android `content://` URIs must be read through Android's content resolver; they must not be treated as ordinary filesystem paths.

## Local persistence and backup

The existing IndexedDB layer stores book metadata, parsed chapters, folders and annotations. Preferences are stored in localStorage. This is the intended local-only persistence model for the phone app.

Manual backup/restore is not yet implemented. A backup must include books, chapters, folders, annotations and preferences, and restore must validate the backup before replacing the local library. No cloud service or account identity is required.

## Current status

- Capacitor configuration and initial native bridge build step exist.
- Android build workflow exists.
- Android project generation and APK build have not yet been verified.
- EPUB intent filters are added during the build, but opening an EPUB from Samsung My Files has not yet been verified end to end.
- Phone app sample seeding is disabled.
- Manual backup/restore remains to be implemented.
- No sign-in or cloud-sync functionality is part of the product scope.
