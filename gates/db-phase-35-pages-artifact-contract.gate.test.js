import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { pagesContract as contract, runPages, withPagesArtifact, assertPublishedCopy, assertForbiddenAbsent } from './utils/pagesArtifact.js';

test('DB Phase 35: Pages artifact contract records minimal public artifact policy', () => {
  assert.equal(contract.schema, 'pipedata-pages-artifact-contract/v1');
  assert.equal(contract.phase, 'DB_PHASE_35');
  assert.equal(contract.publishRoot, '_site');
  assert.equal(contract.cachePolicy.cacheBustStudioCssAndJs, true);
  assert.deepEqual(contract.forbiddenPublishedPaths, ['docs/Pipedata/Database']);
});
test('DB Phase 35: deployment and PR CI execute the same build/verification commands', () => {
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  assert.equal(pkg.scripts['pages:build'], 'node --experimental-vm-modules scripts/build-pages.mjs _site');
  assert.match(pkg.scripts['pages:verify'], /npm test/);
  assert.match(pkg.scripts['pages:verify'], /npm run pages:build$/);
  for (const name of ['deploy.yml', 'pipetools-ci.yml']) {
    const workflow = fs.readFileSync('.github/workflows/' + name, 'utf8');
    assert.match(workflow, /run: npm run pages:verify/);
    assert.doesNotMatch(workflow, /cp src\/db\/pipeGeometry\.js/);
  }
  const manual = fs.readFileSync('.github/workflows/pages.yml', 'utf8');
  assert.match(manual, /uses: \.\/\.github\/workflows\/deploy\.yml/);
});
test('DB Phase 35: actual artifact resolves dependencies and excludes raw source', () => {
  withPagesArtifact((dir, report) => {
    assert.ok(report.scanned > 0 && report.edges > 0);
    for (const rel of contract.requiredPublishedArtifacts) assert.ok(fs.existsSync(path.join(dir, rel)), rel);
    assertForbiddenAbsent(dir);
    const entry=fs.readFileSync(path.join(dir,'index.html'),'utf8');
    assert.match(entry,/location\.replace\(target\.href\)/);
    assert.match(entry,/target\.search=location\.search;target\.hash=location\.hash/);
    assert.doesNotMatch(entry,/<h1|Open Pipe Component Studio/);
    assert.match(entry,/<body><noscript>/);
    const db = JSON.parse(fs.readFileSync(path.join(dir, 'pipetools/data/db-index.json'), 'utf8'));
    const symbols = JSON.parse(fs.readFileSync(path.join(dir, 'pipetools/symbols/dxf/dxf-symbol-manifest.json'), 'utf8'));
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'data/exports/public-export-pack.manifest.json'), 'utf8'));
    assert.equal(report.publicArtifacts, manifest.publicArtifacts.length);
    const missingPack = db.families[0].repositoryPaths[0];
    const missingSvg = 'pipetools/symbols/dxf/' + symbols.symbols[0].svg;
    assert.ok(report.catalogAssets >= 5);

    function assertRejected(rel) {
      const negative = runPages('--verify', dir);
      assert.notEqual(negative.status, 0, 'Invalid artifact went undetected: ' + rel);
      assert.ok(negative.stderr.includes(rel), negative.stderr);
    }
    for (const rel of ['src/db/reducerMatrixDimensions.js', 'src/db/reducerMatrixOd.generated.js', 'favicon.svg', missingPack, missingSvg]) {
      const file = path.join(dir, rel), bytes = fs.readFileSync(file);
      assertPublishedCopy(dir, rel);
      fs.rmSync(file);
      assertRejected(rel);
      fs.writeFileSync(file, bytes);
    }
    // Reintroduce the forbidden raw-source directory, then remove it.
    const forbidden = 'docs/Pipedata/Database';
    fs.mkdirSync(path.join(dir, forbidden), { recursive: true });
    assertRejected(forbidden);
    fs.rmSync(path.join(dir, 'docs'), { recursive: true });
    // Unapproved extension and modified public export must not be published.
    const unexpected = 'data/exports/unapproved.txt';
    fs.writeFileSync(path.join(dir, unexpected), 'unapproved');
    assertRejected(unexpected);
    fs.rmSync(path.join(dir, unexpected));
    const exportPath = 'data/exports/exact-lookup-fixtures.json';
    const bytes = fs.readFileSync(path.join(dir, exportPath));
    fs.appendFileSync(path.join(dir, exportPath), '\n');
    assertRejected(exportPath);
    fs.writeFileSync(path.join(dir, exportPath), bytes);
    assert.equal(runPages('--verify', dir).status, 0);
  });
});
