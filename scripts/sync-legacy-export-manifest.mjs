import { readFile, writeFile } from 'node:fs/promises';
import { reconcileLegacyExportManifest } from '../src/db/legacyExportScope.js';

const manifestPath = new URL('../data/exports/db-export-manifest.json', import.meta.url);
const indexPath = new URL('../data/indexes/component-search.index.json', import.meta.url);
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const index = JSON.parse(await readFile(indexPath, 'utf8'));
const next = reconcileLegacyExportManifest(manifest, index);
const current = JSON.stringify(manifest);
const reconciled = JSON.stringify(next);
if (process.argv.includes('--write')) {
  if (current !== reconciled) await writeFile(manifestPath, JSON.stringify(next, null, 2) + '\n');
  console.log('Legacy export manifest: ' + next.artifacts.length + ' artifacts');
} else if (current !== reconciled) {
  console.error('Legacy export manifest differs from its search catalog. Run node scripts/sync-legacy-export-manifest.mjs --write');
  process.exitCode = 1;
} else {
  console.log('Legacy export manifest synchronized: ' + next.artifacts.length + ' artifacts');
}
