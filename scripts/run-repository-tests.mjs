import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const pkg = JSON.parse(readFileSync(path.join(repo, 'package.json'), 'utf8'));

// Expand the existing phase script chains without dropping or repeating test files.
export function repositoryTestFiles({ extended = false } = {}) {
  const files = new Set(), visited = new Set();
  function collect(name) {
    if (visited.has(name)) return;
    visited.add(name);
    const script = pkg.scripts[name];
    if (!script) throw Error('Missing repository verification script: ' + name);
    for (const segment of script.split(/\s*&&\s*/)) {
      const tokens = segment.trim().split(/\s+/);
      if (tokens[0] === 'npm' && tokens[1] === 'run' && tokens.length === 3) collect(tokens[2]);
      else if (tokens[0] === 'node' && tokens[1] === '--test' && tokens.length > 2 && tokens.slice(2).every(p => /^gates\/[\w.-]+\.js$/.test(p))) {
        for (const file of tokens.slice(2)) files.add(file);
      } else throw Error('Unsupported repository test command in ' + name + ': ' + segment);
    }
  }
  for (const name of ['gate:phase13', 'db:test', 'ui:gate']) collect(name);
  if (extended) {
    // Existing CI extension: DB phases 37-60 and 64-87, unchanged scope.
    const names = readdirSync(path.join(repo, 'gates'));
    for (const phase of [...Array.from({length:24}, (_, i) => i + 37), ...Array.from({length:24}, (_, i) => i + 64)]) {
      const matches = names.filter(n => n.startsWith('db-phase-' + phase + '-') && n.endsWith('.gate.test.js')).sort();
      if (!matches.length) throw Error('Missing existing CI DB phase ' + phase);
      for (const name of matches) files.add('gates/' + name);
    }
  }
  return [...files];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = repositoryTestFiles({ extended: process.argv.includes('--ci') });
  console.log('Repository verification:', files.length, 'unique test files');
  if (process.argv.includes('--list')) console.log(files.join('\n'));
  else {
    const result = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...files], { cwd: repo, stdio: 'inherit' });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  }
}
