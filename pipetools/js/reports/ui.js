import {benchmarkUnlocked,requestBenchmarkAccess} from './benchmarkAccess.js';
import {openProfessionalBenchmarks} from './professionalBenchmarkLibrary.js';
import { createDefaultEngine } from '../../../src/engine/index.js';
import { runBenchmarkSuite } from '../../../src/validation/index.js';
import { triggerFileDownload } from '../sectionDesigner/exports.js';
import {legacyBenchmarkSpecs} from './legacyBenchmarkSuite.js';
import {staticBenchmarkSpecs} from './staticBenchmarkSuite.js';
import {benchmarkSummary,renderBenchmarkDetails} from './benchmarkDetails.js';
import {activeProjectKey,runActiveProjectValidation} from './activeProjectValidation.js';
import {renderProjectValidation} from './projectValidationView.js';
import {engineeringViewScope,preserveEngineeringPanels} from '../engineeringPanelState.js';
import {bindIsoFittingReport} from '../iso3d/isoFittingReportView.js';

const engine = createDefaultEngine();
const latestReports=new WeakMap(),latestProjects=new WeakMap();
let validationSequence=0;
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export function runBuiltInEngineBenchmarks() {
  return runBenchmarkSuite([...legacyBenchmarkSpecs(),...staticBenchmarkSpecs()]);
}

export function renderReportsStrip(host) {
  if (!host) return;
  host.innerHTML = `<section class="strip"><div class="strip-title">Unified Reports &amp; Benchmarks</div><div class="segment-row">
    <span class="chip">Solvers Registered: ${engine.registry.listSolvers().length}</span>
    <span class="chip">Rules Active: ${engine.validator.listRules().length}</span>
  </div></section>`;
}

export function renderReportsMain(state, target = document.getElementById('module-stage') || document.getElementById('table-frame'),rerun=false,actions) {
  if (!target) return;
  return preserveEngineeringPanels(state,target,engineeringViewScope(state),()=>drawReports(state,target,rerun,actions));
}

function drawReports(state,target,rerun,actions) {
  const unlocked=benchmarkUnlocked();let bench=unlocked&&(!rerun&&latestReports.get(state));
  if(unlocked&&!bench){bench={...runBuiltInEngineBenchmarks(),runId:++validationSequence,runAt:new Date().toISOString()};latestReports.set(state,bench);}
  const summary=bench?benchmarkSummary(bench):null;
  if(rerun){const report=runActiveProjectValidation(state,bench?.runId??++validationSequence,bench?.runAt??new Date().toISOString(),()=>{if(state.activeModule==='Reports'&&target.isConnected)renderReportsMain(state,target,false,actions);});latestProjects.set(state,{report,key:activeProjectKey(state)});}
  const active=latestProjects.get(state),stale=Boolean(active&&active.key!==activeProjectKey(state));
  const solvers = engine.registry.listSolvers();
  const sd = state.sectionDesigner;

  const benchRows = (bench?.cases??[]).map((c) => `<tr>
    <td class="mono sky">${esc(c.id)}</td><td>${esc(c.title)}</td>
    <td><span class="bundle-status-pill ${c.passed ? 'pass' : 'fail'}">${c.passed ? 'PASSED' : 'FAILED'}</span></td>
    <td class="mono">${c.passedCount}/${c.totalCount}</td>
  </tr>`).join('');

  const solverRows = solvers.map((s) => `<tr>
    <td class="mono sky">${esc(s.id)}</td><td class="mono">${esc(s.domain)}</td><td class="mono">${esc(s.engineeringLevel)}</td><td class="mono">${esc(s.version)}</td>
  </tr>`).join('');

  target.innerHTML = `<div class="pipe-span-shell no-calculator-rail"><section class="pipe-span-main">
    <header class="pipe-span-header">
      <div><h3>Engineering Suite Reports &amp; Validation Benchmarks</h3><p>Independent reference comparisons and current project diagnostics.</p></div>
      <div class="pipe-span-header-actions">
        <button type="button" class="primary" id="rep-run-validation">Run validation</button> <button type="button" id="rep-professional-library" title="Open engineering benchmark library">Professional benchmarks</button> <button type="button" id="rep-dl-json">Export Full Benchmark + Project JSON</button>
      </div>
    </header>
    <div class="pipe-span-scroll">
      ${bench?`<section class="bundle-card">
        <div class="bundle-card-head"><h4>Live Solver Benchmark Suite</h4><span class="bundle-status-pill ${bench.status === 'PASSED' ? 'pass' : 'fail'}">${bench.passed}/${bench.total} ${esc(bench.status)}</span></div>
        <p data-validation-summary data-validation-run="${bench.runId}" data-validation-status="${esc(bench.status)}">${summary.physical} physical configurations · ${summary.signed.passed}/${summary.signed.total} signed reaction checks · ${summary.passed}/${summary.total} total assertions. Built-in references, not approval of the currently edited project.</p><p class="muted">Last run: ${esc(bench.runAt)}</p>
        <div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Benchmark ID</th><th>Verification Scope</th><th>Result</th><th>Assertions</th></tr></thead><tbody>${benchRows}</tbody></table></div>
      </section><section data-validation-details>${renderBenchmarkDetails(bench)}</section>`:'<section class="bundle-card"><h4>Live Solver Benchmark Suite</h4><button type="button" id="rep-unlock-benchmarks">Open benchmarks</button></section>'}
      ${renderProjectValidation(active?.report,stale)}
      <section class="bundle-card"><div class="bundle-card-head"><h4>3D Iso Draw</h4>
        <button type="button" data-iso-fitting-report aria-haspopup="dialog">SIF and flexibility report</button>
      </div></section>
      <section class="bundle-card">
        <div class="bundle-card-head"><h4>Registered Modular Solvers (${solvers.length})</h4></div>
        <div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Solver ID</th><th>Domain</th><th>Engineering Level</th><th>Version</th></tr></thead><tbody>${solverRows}</tbody></table></div>
      </section>
    </div>
  </section></div>`;

  bindIsoFittingReport(target,()=>state.iso3d?.job);
  target.querySelector('#rep-unlock-benchmarks')?.addEventListener('click',()=>requestBenchmarkAccess(target,()=>renderReportsMain(state,target,false,actions)));
  target.querySelector('#rep-professional-library')?.addEventListener('click',()=>openProfessionalBenchmarks(target,{openProject:actions?patch=>{actions.updateNetwork3d(patch);actions.setModule('3D Stress & Network');}:undefined}));
  target.querySelector('#rep-run-validation')?.addEventListener('click',()=>renderReportsMain(state,target,true,actions));
  target.querySelector('#rep-dl-json')?.addEventListener('click', () => {
    triggerFileDownload('pipetools-unified-report.json', JSON.stringify({ benchmarkReport: bench||null, scope:'REFERENCE_AND_SELECTED_PROJECT',summary,activeProjectValidation:active?.report??null,activeProjectStale:Boolean(active&&active.key!==activeProjectKey(state)), rackLines: sd?.lines || [], globalSettings: sd?.globalSettings || {} }, null, 2), 'application/json');
  });
}
