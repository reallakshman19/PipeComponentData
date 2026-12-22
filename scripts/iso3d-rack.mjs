import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';

function rack(count, mu) {
  const nodes = [{ id: 'A', x: 0, y: 0, z: 0, restraint: 'ANCHOR', meta: {} }];
  for (let i = 1; i <= count; i++) {
    const id = 'N' + i;
    const anchor = layout === 'bays' && i % 48 === 0;
    const contacts = anchor || i % 6 ? [] : [{
      id: id + ':rest', nodeId: id, axis: 'z', sign: 1, gapMm: 0,
      frictionCoefficient: mu, tangentialStiffnessNPerMm: 1000,
    }];
    nodes.push({ id, restraint: anchor ? 'ANCHOR' : undefined, x: i * 1000, y: Math.floor(i / 24) % 2 * 800, z: 0, meta: { contacts } });
  }
  const segments = nodes.slice(1).map(({ id }, i) => ({
    id: 'S' + i, startNodeId: nodes[i].id, endNodeId: id, type: 'PIPE',
    diameter: 219.1, thickness: 8.18, material: 'Carbon Steel',
    meta: { tOperate: 450, tInstall: 70, internalMPa: 1.5, pressure: { axialBasis: 'CLOSED_END_EXTENSION' },
      densityKgM3: 7850, insulationMm: 0, fluidDensityKgM3: 1000, allowFamilyScreening: true },
  }));
  return { nodes, segments };
}

const [size, friction, start, layout = 'bays'] = process.argv.slice(2);
if (!['bays', 'single'].includes(layout) || !['warm', 'cold'].includes(start)
    || !Number.isSafeInteger(+size) || +size < 48 || +size % 48 || !(+friction > 0 && +friction <= 1)) {
  throw Error('Expected a positive multiple of 48, friction in (0,1], warm|cold, and optional bays|single');
}
const doc = rack(+size, +friction);
const before = performance.now();
const out = runIsoSolver(doc, 'contact-history', {
  accelerationMmS2: [0, 0, -9806.65], contactWarmStart: start === 'warm',
});
const ms = performance.now() - before;
const rss = process.resourceUsage().maxRSS / 1024;
const r = out.raw?.results;
const frame = r?.steps.at(-1)?.frame?.results;
const rows = r?.convergence ?? [];
const frames = r?.steps.map(s => s.frame.results) ?? [];
const maxAbs = values => Math.max(...values.map(Math.abs));
const u = doc.nodes.flatMap(n => frame?.nodeResults?.[n.id]?.displacement.slice(0, 3) ?? [NaN]);
console.log(JSON.stringify({
  layout, size: +size, mu: +friction, start, ms: Math.round(ms), rss: Math.ceil(rss),
  status: out.raw?.status, last: r?.lastConvergedStep, algorithm: frame?.solverStatistics.algorithm,
  contacts: Object.keys(frame?.contactResults ?? {}).length,
  complete: frames.length > 0 && frames.every(f => f?.globalEquilibrium?.length === 6
    && f.globalEquilibrium.every(Number.isFinite) && Object.keys(f.contactResults).length === Object.keys(frame.contactResults).length)
    && rows.filter(x => x.accepted).every(x => x.supports.length === Object.keys(frame.contactResults).length
      && x.supports.every(s => Number.isFinite(s.forceResidualN) && Number.isFinite(s.gapResidualMm) && !s.issues.length)),
  converged: frames.every(f => f?.contactConverged), accepted: rows.filter(x => x.accepted).length,
  rejected: rows.filter(x => !x.accepted).length, warm: rows.filter(x => x.start.startsWith('warm')).length,
  iterations: rows.reduce((s, x) => s + x.iterations, 0),
  solves: rows.reduce((s, x) => s + x.linearSolves, 0),
  forceN: maxAbs(frames.flatMap(f => f?.globalEquilibrium?.slice(0, 3) ?? [NaN])),
  momentNmm: maxAbs(frames.flatMap(f => f?.globalEquilibrium?.slice(3) ?? [NaN])),
  contactRatio: maxAbs(rows.filter(x => x.accepted).map(x => x.governing?.ratio ?? 0)),
  failures: rows.filter(x => !x.accepted).map(x => ({
    id: x.id, start: x.start, support: x.supports.find(s => s.id === x.governing?.id),
  })),
  stop: r?.attempts?.at(-1)?.stop, governing: rows.at(-1)?.governing,
  dissipation: r?.totalDissipationNmm, u,
}));
