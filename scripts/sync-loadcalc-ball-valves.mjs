// node scripts/sync-loadcalc-ball-valves.mjs [--write]
import { readFileSync, writeFileSync } from 'node:fs';
import { buildLoadcalcBallPack } from '../src/db/sourceExpansionLoadcalcBall.js';

const root = new URL('../', import.meta.url), read = (p) => readFileSync(new URL(p, root), 'utf8');
const target = 'data/normalized/valves-ball-variants-expanded.json';
const text = JSON.stringify(buildLoadcalcBallPack(read), null, 2) + '\n';
if (process.argv.includes('--write')) writeFileSync(new URL(target, root), text, 'utf8');
else if (read(target).replace(/\r\n/g, '\n') !== text) throw Error('Regenerate ' + target + ' with --write');
