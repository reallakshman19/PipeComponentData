import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
// Expand the existing phase script chains to their unique test files.
// One Node runner executes every group, reporting independent failures in one run.
const files = new Set(), visited = new Set();
function collect(name) {
  if (visited.has(name)) return;
  visited.add(name);
  const script = pkg.scripts[name];
  if (!script) throw Error('Missing repository verification script: ' + name);
  for (const segment of script.split(/\s*&&\s*/)) {
    const tokens = segment.trim().split(/\s+/);
    if (tokens[0] === 'npm' && tokens[1] === 'run' && tokens.length === 3) collect(tokens[2]);
    else if (tokens[0] === 'node' && tokens[1] === '--test' && tokens.slice(2).every(p => /^gates\/[\w.-]+\.js$/.test(p))) {
      for (const file of tokens.slice(2)) files.add(file);
    } else throw Error('Unsupported repository test command in ' + name + ': ' + segment);
  }
}
for (const name of ['gate:phase13', 'db:test', 'ui:gate']) collect(name);
console.log('Repository verification:', files.size, 'unique test files');
const result = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...files], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
