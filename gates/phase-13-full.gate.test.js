import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { repositoryTestFiles } from '../scripts/run-repository-tests.mjs';

const MAX_SOURCE_OR_GATE_LINES = 300;

function capabilities() {
  return JSON.parse(fs.readFileSync('contracts/capabilities.json', 'utf8'));
}

test('Phase 13: capability matrix has supported output cells', () => {
  const supported = Object.values(capabilities()).flatMap((row) => Object.values(row)).filter((v) => v === 'SUPPORTED');
  assert.ok(supported.length >= 30);
});

test('Phase 13: all source and gate modules stay under 300 lines', () => {
  const files = listFiles(['src', 'gates']).filter((file) => file.endsWith('.js'));
  for (const file of files) {
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).length;
    assert.ok(lines <= MAX_SOURCE_OR_GATE_LINES, `${file} has ${lines} lines`);
  }
});

test('Phase 13: cumulative gate scripts are present through final phase', () => {
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  for (let phase = 0; phase <= 13; phase += 1) {
    assert.ok(pkg.scripts[`gate:phase${phase}`], `missing gate:phase${phase}`);
  }
  assert.equal(pkg.scripts.test, 'node scripts/run-repository-tests.mjs');
  const core = repositoryTestFiles(), extended = repositoryTestFiles({extended:true});
  assert.equal(new Set(core).size, core.length);
  assert.equal(new Set(extended).size, extended.length);
  assert.ok(core.every(file => extended.includes(file) && fs.existsSync(file)));
  for (let phase = 0; phase <= 13; phase++) {
    assert.ok(core.some(file => file.startsWith('gates/phase-' + String(phase).padStart(2,'0') + '-')));
  }
  for (const phase of [...Array.from({length:22},(_,i)=>i),...Array.from({length:14},(_,i)=>i+23)]) {
    assert.ok(core.some(file => file.startsWith('gates/db-phase-' + String(phase).padStart(2,'0') + '-')));
  }
  for (const file of ['gates/ui-component-studio.gate.test.js', 'gates/ui-browser-smoke.gate.test.js']) assert.ok(core.includes(file));
  for (const phase of [...Array.from({length:24},(_,i)=>i+37),...Array.from({length:24},(_,i)=>i+64)]) {
    assert.ok(extended.some(file => file.startsWith('gates/db-phase-' + phase + '-')));
  }
});

function listFiles(roots) {
  return roots.flatMap((root) => walk(root));
}

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}
