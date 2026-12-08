import { createDefaultEngine } from '../../../src/engine/index.js';
import { runBenchmarkSuite } from '../../../src/validation/index.js';
import { triggerFileDownload } from '../sectionDesigner/exports.js';
import { SAMPLE_ORTHO_3D } from '../network3d/samples.js';

const engine = createDefaultEngine();
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export function runBuiltInEngineBenchmarks() {
  return runBenchmarkSuite([
    {
      id: 'BM-01-SPATIAL-EQUILIBRIUM',
      title: '3D Spatial Frame FEA: Orthogonal Loop Equilibrium & Stress Recovery',
      run: () => engine.runSolver('spatial-frame-3d', SAMPLE_ORTHO_3D),
      assertions: [
        { key: 'status', path: 'status', expected: 'CALCULATED' },
        { key: 'freeResidualMax <= 1e-6', extract: (r) => r.residualMetrics.freeResidualMax <= 1e-6, expected: true },
        { key: 'eqForce <= 1e-4', extract: (r) => Math.max(...r.results.globalEquilibrium.slice(0, 3).map(Math.abs)) <= 1e-4, expected: true },
      ],
    },
    {
      id: 'BM-02-2D-NONPLANAR-GATE',
      title: '2D Screening Rejects 3D Non-Planar & Evaluates L-Shape',
      run: () => ({
        nonPlanar: engine.runSolver('simplified-2d', { geometry: SAMPLE_ORTHO_3D, params: { tOperate: 300 } }),
        lShape: engine.runSolver('simplified-2d', {
          geometry: { unit: 'ft', nodes: { A: { pos: [0, 0, 0] }, B: { pos: [20, 0, 0] }, C: { pos: [20, 40, 0] } }, segments: [{ id: '1', startNode: 'A', endNode: 'B' }, { id: '2', startNode: 'B', endNode: 'C' }] },
          params: { tOperate: 300, od_in: 8.625, wt_in:0.322, Sa_psi: 20000 },
        }),
      }),
      assertions: [
        { key: 'nonPlanar NOT_QUALIFIED', path: 'nonPlanar.status', expected: 'NOT_QUALIFIED' },
        { key: 'lShape PASSED', path: 'lShape.status', expected: 'PASSED' },
      ],
    },
    {
      id: 'BM-03-CLAPEYRON-LIFTOFF',
      title: 'Continuous beam: overhang reactions and positive released-support gap',
      run: () => engine.runSolver('continuous-span-lift-off', {
        supports: [{ siteId: 'S1', chainageMm: 0, twoWay: true }, { siteId: 'S2', chainageMm: 12000 }, { siteId: 'S3', chainageMm: 14000 }],
        loads: [{ startMm: 0, endMm: 22000, forceN: 22000 }], EINmm2:1e12,
      }),
      assertions: [
        { key: 'status CALCULATED', path: 'status', expected: 'CALCULATED' },
        { key: 'S2 released by overhang', extract: (r) => r.results.releasedSiteIds.includes('S2'), expected: true },
        {key:'R1 N',path:'results.reactionsBySiteId.S1',expected:22000*3000/14000},
        {key:'R3 N',path:'results.reactionsBySiteId.S3',expected:22000*11000/14000},
        {key:'positive gap',extract:r=>r.results.clearanceBySiteId.S2>0,expected:true},
      ],
    },
    {
      id: 'BM-04-GC3D-QUANTITATIVE',
      title: 'Thermal frame: restrained and free axial expansion',
      run: () => {
        const a={id:'A',pos:[0,0,0],type:'anchor'},b={id:'B',pos:[100,0,0],type:'anchor'};
        const route={unit:'in',includeSIF:false,segments:[{id:'S',startNode:'A',endNode:'B'}],params:{od_in:8.625,wt_in:0.322,E_psi:28.3e6,expansionInPer100ft:1.82}};
        return {fixed:engine.runSolver('gc3d-cantilever',{...route,nodes:[a,b]}),free:engine.runSolver('gc3d-cantilever',{...route,nodes:[a,{...b,type:'free'}]})};
      },
      assertions: [
        {key:'restrained nominal stress psi',path:'fixed.results.legResults.0.SE_psi',expected:28.3e6*1.82/1200},
        {key:'free nominal stress psi',path:'free.results.legResults.0.SE_psi',expected:0,absTol:1e-5},
        {key:'free displacement mm',path:'free.results.nodeResults.1.displacementMm.0',expected:100*25.4*1.82/1200},
      ],
    },
  ]);
}

export function renderReportsStrip(host) {
  if (!host) return;
  host.innerHTML = `<section class="strip"><div class="strip-title">Unified Reports &amp; Benchmarks</div><div class="segment-row">
    <span class="chip">Solvers Registered: ${engine.registry.listSolvers().length}</span>
    <span class="chip">Rules Active: ${engine.validator.listRules().length}</span>
  </div></section>`;
}

export function renderReportsMain(state, target = document.getElementById('module-stage') || document.getElementById('table-frame')) {
  if (!target) return;
  const bench = runBuiltInEngineBenchmarks();
  const solvers = engine.registry.listSolvers();
  const sd = state.sectionDesigner;

  const benchRows = bench.cases.map((c) => `<tr>
    <td class="mono sky">${esc(c.id)}</td><td>${esc(c.title)}</td>
    <td><span class="bundle-status-pill ${c.passed ? 'pass' : 'fail'}">${c.passed ? 'PASSED' : 'FAILED'}</span></td>
    <td class="mono">${c.passedCount}/${c.totalCount}</td>
  </tr>`).join('');

  const solverRows = solvers.map((s) => `<tr>
    <td class="mono sky">${esc(s.id)}</td><td class="mono">${esc(s.domain)}</td><td class="mono">${esc(s.engineeringLevel)}</td><td class="mono">${esc(s.version)}</td>
  </tr>`).join('');

  target.innerHTML = `<div class="pipe-span-shell no-calculator-rail"><section class="pipe-span-main">
    <header class="pipe-span-header">
      <div><h3>Engineering Suite Reports &amp; Validation Benchmarks</h3><p>Live self-verification powered by <code>src/validation</code> &amp; <code>src/engine</code>.</p></div>
      <div class="pipe-span-header-actions">
        <button type="button" class="primary" id="rep-dl-json">Export Full Benchmark + Project JSON</button>
      </div>
    </header>
    <div class="pipe-span-scroll">
      <section class="bundle-card">
        <div class="bundle-card-head"><h4>Live Solver Benchmark Suite</h4><span class="bundle-status-pill ${bench.status === 'PASSED' ? 'pass' : 'fail'}">${bench.passed}/${bench.total} ${esc(bench.status)}</span></div>
        <div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Benchmark ID</th><th>Verification Scope</th><th>Result</th><th>Assertions</th></tr></thead><tbody>${benchRows}</tbody></table></div>
      </section>
      <section class="bundle-card">
        <div class="bundle-card-head"><h4>Registered Modular Solvers (${solvers.length})</h4></div>
        <div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Solver ID</th><th>Domain</th><th>Engineering Level</th><th>Version</th></tr></thead><tbody>${solverRows}</tbody></table></div>
      </section>
    </div>
  </section></div>`;

  target.querySelector('#rep-dl-json')?.addEventListener('click', () => {
    triggerFileDownload('pipetools-unified-report.json', JSON.stringify({ benchmarkReport: bench, rackLines: sd?.lines || [], globalSettings: sd?.globalSettings || {} }, null, 2), 'application/json');
  });
}
