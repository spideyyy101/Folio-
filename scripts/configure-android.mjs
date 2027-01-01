import { readFile, writeFile } from 'node:fs/promises';

const manifestUrl = new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url);
let xml = await readFile(manifestUrl, 'utf8');

if (xml.includes('com.sonalmirani.folio.EPUB_OPEN')) {
  console.log('Folio EPUB intent filters already present.');
  process.exit(0);
}

const activityMatch = xml.match(/<activity\b[^>]*android:name="[^"]*MainActivity"[^>]*>/);
if (!activityMatch || activityMatch.index == null) {
  throw new Error('Could not locate the Capacitor MainActivity in AndroidManifest.xml');
}
const activityContentStart = activityMatch.index + activityMatch[0].length;
const activityClose = xml.indexOf('</activity>', activityContentStart);
if (activityClose < 0) {
  throw new Error('Could not locate the MainActivity closing tag.');
}

const newline = String.fromCharCode(10);
const filters = [
  '            <!-- com.sonalmirani.folio.EPUB_OPEN -->',
  '            <intent-filter>',
  '                <action android:name="android.intent.action.VIEW" />',
  '                <category android:name="android.intent.category.DEFAULT" />',
  '                <data android:scheme="content" android:mimeType="application/epub+zip" />',
  '            </intent-filter>',
  '            <intent-filter>',
  '                <action android:name="android.intent.action.VIEW" />',
  '                <category android:name="android.intent.category.DEFAULT" />',
  '                <data android:scheme="file" android:mimeType="application/epub+zip" />',
  '            </intent-filter>',
  '            <intent-filter>',
  '                <action android:name="android.intent.action.VIEW" />',
  '                <category android:name="android.intent.category.DEFAULT" />',
  '                <data android:scheme="content" android:mimeType="application/octet-stream" android:pathPattern=".*\\.epub" />',
  '            </intent-filter>',
  '            <intent-filter>',
  '                <action android:name="android.intent.action.VIEW" />',
  '                <category android:name="android.intent.category.DEFAULT" />',
  '                <data android:scheme="file" android:mimeType="application/octet-stream" android:pathPattern=".*\\.epub" />',
  '            </intent-filter>',
].join(newline) + newline;

xml = xml.slice(0, activityClose) + filters + xml.slice(activityClose);
await writeFile(manifestUrl, xml, 'utf8');
console.log('Registered Folio as an EPUB file handler (content:// and file://).');
