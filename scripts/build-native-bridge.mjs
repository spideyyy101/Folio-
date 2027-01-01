import { build } from 'esbuild';
import { mkdir } from 'node:fs/promises';

await mkdir('www/js', { recursive: true });
await build({
  entryPoints: ['js/native-bridge-entry.js'],
  outfile: 'www/js/native-bridge.bundle.js',
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: ['es2020'],
  minify: true,
});
console.log('Bundled Capacitor App and Filesystem bridges.');
