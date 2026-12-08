import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const contract = JSON.parse(fs.readFileSync('data/audit/pages-artifact-contract.json', 'utf8'));
const workflows = ['deploy.yml', 'pages.yml', 'pipetools-ci.yml'];

test('DB Phase 35: Pages artifact contract records minimal public artifact policy', () => {
  assert.equal(contract.schema, 'pipedata-pages-artifact-contract/v1');
  assert.equal(contract.phase, 'DB_PHASE_35');
  assert.equal(contract.publishRoot, '_site');
  assert.equal(contract.cachePolicy.cacheBustStudioCssAndJs, true);
  assert.deepEqual(contract.forbiddenPublishedPaths, ['docs/Pipedata/Database']);
});
test('DB Phase 35: all Pages workflows use the same artifact builder', () => {
  for (const name of workflows) {
    const workflow = fs.readFileSync('.github/workflows/' + name, 'utf8');
    assert.match(workflow, /node --experimental-vm-modules scripts\/build-pages\.mjs _site/);
    assert.doesNotMatch(workflow, /cp src\/db\/pipeGeometry\.js/);
  }
});
test('DB Phase 35: actual artifact resolves dependencies and excludes raw source', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pipe-pages-'));
  const run = (...args) => spawnSync(process.execPath, ['--experimental-vm-modules', 'scripts/build-pages.mjs', ...args], { encoding: 'utf8' });
  try {
    const result = run(dir);
    assert.equal(result.status, 0, result.stderr + result.stdout);
    const report = JSON.parse(result.stdout);
    assert.ok(report.scanned > 0 && report.edges > 0);
    for (const rel of contract.requiredPublishedArtifacts) assert.ok(fs.existsSync(path.join(dir, rel)), rel);
    for (const rel of contract.forbiddenPublishedPaths) assert.equal(fs.existsSync(path.join(dir, rel)), false);
    const db = JSON.parse(fs.readFileSync(path.join(dir, 'pipetools/data/db-index.json'), 'utf8'));
    const symbols = JSON.parse(fs.readFileSync(path.join(dir, 'pipetools/symbols/dxf/dxf-symbol-manifest.json'), 'utf8'));
    const missingPack = db.families[0].repositoryPaths[0];
    const missingSvg = 'pipetools/symbols/dxf/' + symbols.symbols[0].svg;
    assert.ok(report.catalogAssets >= 5);
    for (const rel of ['src/db/reducerMatrixDimensions.js', 'src/db/reducerMatrixOd.generated.js', 'favicon.svg', missingPack, missingSvg]) {
      const file = path.join(dir, rel), bytes = fs.readFileSync(file);
      assert.deepEqual(bytes, fs.readFileSync(rel));
      fs.rmSync(file);
      const negative = run('--verify', dir);
      assert.notEqual(negative.status, 0, 'Missing artifact went undetected: ' + rel);
      assert.ok(negative.stderr.includes(rel), negative.stderr);
      fs.writeFileSync(file, bytes);
    }
    assert.equal(run('--verify', dir).status, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
