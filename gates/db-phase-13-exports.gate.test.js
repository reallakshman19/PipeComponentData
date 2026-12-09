import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { legacyExportArtifacts, sortedExportArtifacts, reconcileLegacyExportManifest } from '../src/db/legacyExportScope.js';
import { buildAuditPack, collectExportArtifacts, validateExportManifest } from '../src/db/exportPack.js';

const manifest = JSON.parse(fs.readFileSync('data/exports/db-export-manifest.json', 'utf8'));
const readText = (path) => fs.readFileSync(path, 'utf8');

const index = JSON.parse(readText('data/indexes/component-search.index.json'));
const requiredArtifacts = legacyExportArtifacts(index);
const requiredPaths = requiredArtifacts.map(row => row.path);

test('DB Phase 13: export manifest covers data, indexes, overrides, and wave addenda', () => {
  const result = validateExportManifest(manifest);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.equal(manifest.exportMode, 'MANIFEST_WITH_RUNTIME_CHECKSUMS');
  assert.deepEqual(sortedExportArtifacts(manifest.artifacts), requiredArtifacts);
  assert.deepEqual(reconcileLegacyExportManifest(manifest, index), manifest);
});

test('DB Phase 13: artifact collection computes checksums', () => {
  const collected = collectExportArtifacts(manifest, readText);
  assert.equal(collected.ok, true, JSON.stringify(collected.diagnostics));
  assert.equal(collected.artifacts.length, requiredPaths.length);
  for (const artifact of collected.artifacts) {
    assert.match(artifact.checksum.value, /^[a-f0-9]{64}$/);
    assert.equal(artifact.checksum.algorithm, 'sha256');
    assert.equal(artifact.checksum.value, createHash('sha256').update(readText(artifact.path)).digest('hex'));
    assert.ok(artifact.summary.schema, artifact.path);
  }
});

test('DB Phase 13: audit pack summarizes rows and status counts', () => {
  const audit = buildAuditPack(manifest, readText);
  assert.equal(audit.ok, true, JSON.stringify(audit.diagnostics));
  assert.equal(audit.artifactCount, requiredPaths.length);
  assert.ok(audit.totalRows >= 77);
  assert.ok(audit.dataStatusCounts.READY >= 70);
  assert.ok(audit.dataStatusCounts.MISSING_DIMENSION >= 1);
  assert.ok(audit.dataStatusCounts.PROJECT_OVERRIDE >= 1);
});

test('DB Phase 13: unreadable export paths return diagnostics', () => {
  const other = structuredClone(manifest);
  other.artifacts = [{ path: 'data/normalized/no-file.json', kind: 'NORMALIZED_DATA' }];
  const audit = buildAuditPack(other, readText);
  assert.equal(audit.ok, false);
  assert.equal(audit.diagnostics[0].code, 'EXPORT_ARTIFACT_UNREADABLE');
});

test('DB Phase 13: export helper and gate stay under 220 lines', () => {
  for (const file of ['src/db/exportPack.js', 'gates/db-phase-13-exports.gate.test.js']) {
    const lines = fs.readFileSync(file, 'utf8').trimEnd().split('\n').length;
    assert.ok(lines <= 220, `${file} has ${lines} lines`);
  }
});

test('DB Phase 13: CF01 missing and duplicate export artifacts are detectable', () => {
  const target = 'data/normalized/valves-ball-expanded.json';
  const incomplete = { ...manifest, artifacts: manifest.artifacts.filter(row => row.path !== target) };
  assert.notDeepEqual(sortedExportArtifacts(incomplete.artifacts), requiredArtifacts);
  const corrected = reconcileLegacyExportManifest(incomplete, index);
  assert.deepEqual(sortedExportArtifacts(corrected.artifacts), requiredArtifacts);
  const duplicate = { ...manifest, artifacts: [...manifest.artifacts, manifest.artifacts.find(row => row.path === target)] };
  assert.equal(validateExportManifest(duplicate).ok, false);
  assert.deepEqual(sortedExportArtifacts(reconcileLegacyExportManifest(duplicate, index).artifacts), requiredArtifacts);
});

test('DB Phase 13: CF02 all indexed ball identities resolve to the actual source-backed pack', () => {
  const path = 'data/normalized/valves-ball-expanded.json';
  const pack = JSON.parse(readText(path));
  const ids = pack.rows.map(row => row.id).sort();
  assert.equal(ids.length, 302);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(pack.rows.every(row => row.valveType === 'BALL' && pack.metadata.sourceFiles.includes(row.source)));
  const entries = index.entries.filter(row => row.id.startsWith('VALVE|BALL|'));
  assert.ok(entries.every(row => row.source === path));
  assert.deepEqual(entries.map(row => row.id).sort(), ids);
});

test('DB Phase 13: CF03 a conflicting source family cannot silently redefine a pack', () => {
  const source = index.entries.find(row => row.source === 'data/normalized/valves-ball-expanded.json');
  assert.throws(() => legacyExportArtifacts({ ...index, entries: [...index.entries, { ...source, family: 'FITTING' }] }), /Conflicting legacy catalog families/);
});

test('DB Phase 13: GF01 repeat reconciliation and checksum collection are deterministic', () => {
  const reconciled = reconcileLegacyExportManifest(manifest, index);
  assert.deepEqual(reconcileLegacyExportManifest(reconciled, index), reconciled);
  assert.deepEqual(collectExportArtifacts(reconciled, readText), collectExportArtifacts(reconciled, readText));
});
