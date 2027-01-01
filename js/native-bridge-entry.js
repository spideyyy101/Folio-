// Capacitor native APIs are bundled for the plain-script Folio application.
// This file is only included in the packaged Android build.
import { App } from '@capacitor/app';
import { Filesystem } from '@capacitor/filesystem';
import { StatusBar } from '@capacitor/status-bar';

window.FolioNative = { App, Filesystem };

// Keep the WebView below Android's system status bar instead of drawing
// Folio's library and reader toolbars underneath the clock and status icons.
StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
