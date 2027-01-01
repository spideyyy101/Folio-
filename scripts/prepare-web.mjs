import { cp, mkdir, rm } from 'node:fs/promises';

const root = process.cwd();
const out = new URL('../www/', import.meta.url);
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

for (const entry of ['index.html', 'js', 'styles', 'assets']) {
  try {
    await cp(new URL(`../${entry}`, import.meta.url), new URL(`../www/${entry}`, import.meta.url), {
      recursive: true,
      force: true,
    });
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

console.log('Prepared Folio web assets in ./www');
