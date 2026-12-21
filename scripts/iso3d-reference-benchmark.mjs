import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { readIsoProject } from '../pipetools/js/iso3d/isoProjectState.js';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { compareFullReference, traceIsoCase } from './iso3d-full-reference.mjs';

const { values: opts, positionals } = parseArgs({ allowPositionals: true, options: {
  output: { type: 'string' }, config: { type: 'string' }, 'reference-revision': { type: 'string' },
  stages: { type: 'boolean' }, strict: { type: 'boolean' },
} });
if (positionals.length !== 2) {
  console.error('Usage: node scripts/iso3d-reference-benchmark.mjs project.json full-report.json [--config solver-settings.json] [--reference-revision revision] [--stages] [--output report.json] [--strict]');
  process.exit(2);
}

const json = async file => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/u, ''));
const [project, reference, overrides] = await Promise.all([
  json(positionals[0]).then(readIsoProject), json(positionals[1]), opts.config ? json(opts.config) : {},
]);
if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) throw Error('Solver settings must be an object.');
const config = { ...project.solverConfig, ...overrides };
const solve = doc => {
  const out = runIsoSolver(doc, 'ISO_CASES', config);
  if (!out.ok) throw Error(out.warnings.join('\n'));
  return out;
};
const out = solve(project.doc);
const report = compareFullReference(out, reference, opts['reference-revision']);
if (opts.stages) {
  const gravityDoc = { ...project.doc, segments: project.doc.segments.map(s => ({
    ...s, meta: { ...s.meta, internalMPa: 0, externalMPa: 0 },
  })) };
  const gravity = solve(gravityDoc);
  report.stages = [
    traceIsoCase(gravity, 'SUS', 'Gravity only'), traceIsoCase(out, 'SUS', 'Gravity and pressure'),
    traceIsoCase(out, 'OPE1', 'Gravity, pressure and thermal'),
  ];
}
const text = JSON.stringify(report, null, 2) + '\n';
if (opts.output) {
  await writeFile(opts.output, text);
  console.log(`Response ${report.responseStatus} · Qualification ${report.status} · ${opts.output}`);
} else {
  process.stdout.write(text);
}
if (opts.strict && report.responseStatus !== 'PASS') process.exitCode = 1;
