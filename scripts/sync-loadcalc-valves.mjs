// node scripts/sync-loadcalc-valves.mjs [--write]
import { readFileSync, writeFileSync } from 'node:fs';
import { buildLoadcalcValvePack } from '../src/db/sourceExpansionLoadcalcValves.js';

const root = new URL('../', import.meta.url), read = (p) => readFileSync(new URL(p, root), 'utf8');
const target = 'data/normalized/valves-loadcalc-expanded.json';
const text = JSON.stringify(buildLoadcalcValvePack(read), null, 2) + '\n';
if (process.argv.includes('--write')) writeFileSync(new URL(target, root), text, 'utf8');
else if (read(target).replace(/\r\n/g, '\n') !== text) throw Error('Regenerate ' + target + ' with --write');
