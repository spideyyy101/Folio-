import { readFile, writeFile } from 'node:fs/promises';

const manifestPath = 'android/app/src/main/AndroidManifest.xml';
let manifest = await readFile(manifestPath, 'utf8');
if (manifest.includes('com.sonalmirani.folio.EPUB_OPEN')) {
  console.log('Folio EPUB intent filters already present.');
  process.exit(0);
}
const filters = [
  '            <!-- com.sonalmirani.folio.EPUB_OPEN: offer Folio for EPUB documents -->',
  '            <intent-filter>',
  '                <action android:name="android.intent.action.VIEW" />',
  '                <category android:name="android.intent.category.DEFAULT" />',
  '                <data android:scheme="content" />',
  '                <data android:scheme="file" />',
  '                <data android:mimeType="application/epub+zip" />',
  '            </intent-filter>',
  '            <intent-filter>',
  '                <action android:name="android.intent.action.VIEW" />',
  '                <category android:name="android.intent.category.DEFAULT" />',
  '                <data android:scheme="content" />',
  '                <data android:scheme="file" />',
  '                <data android:mimeType="application/octet-stream" android:pathPattern=".*\\\\.epub" />',
  '            </intent-filter>',
].join('\\n') + '\\n';
const marker = '</activity>';
const activityEnd = manifest.indexOf(marker);
if (activityEnd < 0) throw new Error('Could not locate the MainActivity closing activity tag.');
manifest = manifest.slice(0, activityEnd) + filters + manifest.slice(activityEnd);
await writeFile(manifestPath, manifest, 'utf8');
console.log('Added EPUB document-open intent filters to MainActivity.');
