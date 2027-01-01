// Capacitor native APIs are bundled for the plain-script Folio application.
// This file is only included in the packaged Android build.
import { App } from '@capacitor/app';
import { Filesystem } from '@capacitor/filesystem';

window.FolioNative = { App, Filesystem };
