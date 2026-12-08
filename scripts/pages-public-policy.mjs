import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

function listFiles(root, dir) {
  const abs = path.join(root, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs, { withFileTypes: true }).flatMap(entry => {
    const rel = path.posix.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(root, rel) : [rel];
  });
}

export function auditPublicData(repo, dest, contract, missing) {
  const allowed = new Set();
  for (const policy of contract.requiredCopyPolicies.filter(p => p.startsWith('data/'))) {
    if (policy.endsWith('/*.json')) {
      const folder = path.posix.dirname(policy);
      for (const entry of readdirSync(path.join(repo, folder), { withFileTypes: true })) {
        if (entry.isFile() && entry.name.endsWith('.json')) allowed.add(path.posix.join(folder, entry.name));
      }
    } else allowed.add(policy);
  }
  const actual = new Set(listFiles(dest, 'data'));
  for (const rel of allowed) if (!actual.has(rel)) missing.add('public data missing -> ' + rel);
  for (const rel of actual) if (!allowed.has(rel)) missing.add('Unapproved public data -> ' + rel);

  const manifestPath = 'data/exports/public-export-pack.manifest.json';
  const manifestFile = path.join(dest, manifestPath);
  if (!existsSync(manifestFile)) return 0;
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  const forbidden = [...contract.forbiddenPublishedPaths, ...manifest.forbiddenArtifacts.map(a => a.path)];
  for (const rel of forbidden) {
    if (existsSync(path.join(dest, rel))) missing.add('Forbidden publication -> ' + rel);
  }
  for (const artifact of manifest.publicArtifacts) {
    const { path: source, pagesPath: rel } = artifact;
    if (!allowed.has(rel) || !allowed.has(source) || forbidden.some(prefix =>
      [source, rel].some(p => p === prefix || p.startsWith(prefix + '/')))) {
      missing.add('Public export outside approved data -> ' + rel);
      continue;
    }
    const target = path.join(dest, rel);
    const original = path.join(repo, source);
    if (!existsSync(target) || !statSync(target).isFile()) missing.add('Public export missing -> ' + rel);
    else if (!existsSync(original) || !readFileSync(target).equals(readFileSync(original))) missing.add('Public export differs from source -> ' + rel);
  }
  return manifest.publicArtifacts.length;
}
