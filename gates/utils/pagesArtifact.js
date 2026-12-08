import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../../', import.meta.url));
export const pagesContract = JSON.parse(fs.readFileSync(path.join(repo, 'data/audit/pages-artifact-contract.json'), 'utf8'));

export function runPages(...args) {
  return spawnSync(process.execPath, ['--experimental-vm-modules', 'scripts/build-pages.mjs', ...args], {
    cwd: repo, encoding: 'utf8'
  });
}

export function withPagesArtifact(check) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pipe-pages-'));
  try {
    const result = runPages(dir);
    assert.equal(result.status, 0, result.stderr + result.stdout);
    return check(dir, JSON.parse(result.stdout));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export function assertPublishedCopy(dir, source, destination = source) {
  assert.deepEqual(fs.readFileSync(path.join(dir, destination)), fs.readFileSync(path.join(repo, source)), destination);
}

export function assertForbiddenAbsent(dir, forbidden = pagesContract.forbiddenPublishedPaths) {
  for (const rel of forbidden) assert.equal(fs.existsSync(path.join(dir, rel)), false, 'Forbidden publication: ' + rel);
}
