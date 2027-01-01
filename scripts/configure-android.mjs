import { readFile, writeFile } from 'node:fs/promises';

const manifestUrl = new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url);
let xml = await readFile(manifestUrl, 'utf8');

if (!xml.includes('application/epub+zip')) {
  const filters = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:scheme="content" android:mimeType="application/epub+zip" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:scheme="file" android:mimeType="application/epub+zip" />
            </intent-filter>`;
  const activityClose = /(<activity\\b[\\s\\S]*?android:name="[^"]*MainActivity"[^>]*>[\\s\\S]*?)(\\s*<\\/activity>)/;
  if (!activityClose.test(xml)) {
    throw new Error('Could not locate the Capacitor MainActivity in AndroidManifest.xml');
  }
  xml = xml.replace(activityClose, (whole, before, close) => before + filters + close);
  await writeFile(manifestUrl, xml, 'utf8');
  console.log('Registered Folio as an EPUB file handler.');
} else {
  console.log('EPUB intent filters already present.');
}
