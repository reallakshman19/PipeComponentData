import { serializeIsoCanvasSvg } from './isoSvgDownload.js';
import {buildIsoResultCsv,caseBasis} from './isoResultReceipt.js';
import { renderIsoSolveInputBasis } from './isoInputBasisView.js';
import { summarizeIsoInputBasis } from '../../../src/iso3d/isoInputBasis.js';
import { ISO3D_UI_SOLVER_MODES } from './isoUiModes.js';
import { evaluateIsoReadiness } from '../../../src/iso3d/isoSolverReadiness.js';
import { downloadIsoExchange } from './isoExchangeDownload.js';
import { cancelIsoSolveJob, startIsoSolveJob, invalidateIsoResults } from './isoSolveJob.js';
import { getIsoCanvasViewport, renderIsoCanvasSvg } from './isoCanvasRenderer.js';
import { pressurePillHtml } from './isoPressureCheckView.js';
import { closeIsoDrawer, openIsoDrawer } from './isoPresentation.js';
import { applyIsoCanvasAction, selectIsoCanvasTarget } from './isoCanvasGestureActions.js';
const SCALE_MODES = ['auto', 5, 25, 50];
let flexAnimId = null;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function readinessPill(ok, label, target) {
  return `<button type="button" class="iso-req-pill ${ok ? 'is-ok' : 'is-miss'}" data-iso-fix="${target}">${ok ? '✓' : '!'} ${label}</button>`;
}
export function renderIsoSolverPanelHtml(iso) {
  const ready = evaluateIsoReadiness(iso.doc, iso.solverMode, iso.solverConfig);
  const ck = ready.checklist;
  const res = iso.job?.result;
  const fresh=iso.job?.status==='DONE';
  const running = iso.job?.status === 'RUNNING';
  const modeAvail = ready.modeAvailability?.[iso.solverMode];
  const canSolve = ready.ready && (modeAvail?.enabled !== false);
  const reactions = Object.entries(res?.nodeReactions ?? {});
  const segRows = Object.entries(res?.elementStresses ?? {}).filter(([id])=>iso.doc.segments.some(s=>s.id===id));
  const blockers = modeAvail && !modeAvail.enabled
    ? [...ready.blockers, `Mode "${iso.solverMode}" inapplicable (${modeAvail.tag}). Select Auto (Combined Check).`]
    : ready.blockers;
  return `<div class="iso-solver-panel" data-iso-solver-panel>
    <div class="iso-drawer-head">
      <div><strong>Isolated 3D Solvers</strong> <span class="iso-pill">${esc(ready.resolvedSolverId)}</span></div>
      <button type="button" class="iso-mini-btn" data-iso-close-drawer>✕</button>
    </div>
    <div class="iso-readiness-strip" aria-label="Required solver settings">
      ${readinessPill(ck.geometryOk, 'Route', 'draw')}
      ${readinessPill(ck.specsOk, 'OD & Wall', 'spec')}
      ${readinessPill(ck.supportsOk, `Supports (${iso.doc.nodes.filter((n) => n.restraint && n.restraint !== 'FREE' || n.meta?.contacts?.length || Object.keys(n.meta?.springs ?? {}).length).length})`, 'support')}
      ${readinessPill(ck.thermalOk, 'T Operate', 'process')}
      ${readinessPill(ck.pressureOk, 'Pressure', 'process')}
      ${readinessPill(ck.allowableOk, 'Allowable', 'process')}
    </div>
    ${iso.livePreview ? `<div role="status">Screening preview · ${esc(iso.livePreview.solverId)}. Run Check for current reported results.</div>` : ''}
    ${ready.warnings?.length ? `<details class="iso-warn-box"><summary>${ready.warnings.length} input notices</summary><ul>${ready.warnings.map(w=>`<li>${esc(w)}</li>`).join('')}</ul></details>`:''}
    ${blockers.length ? `<details class="iso-warn-box"><summary>${blockers.length} issues block solving</summary><ul>${blockers.map(b=>`<li>${esc(b)}</li>`).join('')}</ul></details>` : ''}

    <div class="iso-solver-controls">
      <select data-iso-solver-select aria-label="Select 3D Iso Solver">
        ${ISO3D_UI_SOLVER_MODES.map((m) => {
          const av = ready.modeAvailability?.[m.id];
          const dis = av && !av.enabled ? 'disabled' : '';
          const tag = av?.tag ? ` [${av.tag}]` : '';
          return `<option value="${m.id}" ${iso.solverMode === m.id ? 'selected' : ''} ${dis}>${esc(m.label + tag)}</option>`;
        }).join('')}
      </select>
      ${running
        ? `<button type="button" class="iso-cancel-btn" data-iso-cancel-solve>Cancel</button>`
        : `<button type="button" class="iso-apply-btn" data-iso-run-solve ${canSolve ? '' : 'disabled'}>Solve Isolated</button>`}
      <button type="button" class="iso-mini-btn ${iso.overlay.heatmap ? 'is-on' : ''}" data-iso-overlay="heatmap">Stress</button>
      <button type="button" class="iso-mini-btn ${iso.overlay.displaced ? 'is-on' : ''}" data-iso-overlay="displaced">Displ</button>
      <button type="button" class="iso-mini-btn ${iso.overlay.reactions ? 'is-on' : ''}" data-iso-overlay="reactions">React</button>
      <button type="button" class="iso-mini-btn" data-iso-cycle-scale title="Cycle deflection scale">${(iso.overlay.dispScaleMode ?? 'auto') === 'auto' ? '×Auto' : `×${iso.overlay.dispScaleMode}`}</button>
    </div>
    ${res ? `<div class="iso-result-summary">
      <div role="status">${fresh ? `Current · ${esc(res.solverId??iso.job.solverId)} · ${esc(iso.job.identity?.inputFingerprint??'')}` : `STALE / ${esc(iso.job.status)} · prior result, not valid for current inputs`}</div>
      <div>${esc(caseBasis(iso.job))} ${res.governingSegmentId ? `· ${esc(res.governingSegmentId)}` : ''}</div>
      ${renderIsoSolveInputBasis(iso.job)}
      <div class="iso-kpi-row">
        <div><span>Status</span><strong>${fresh ? res.status==='PARTIAL' ? 'Partial results' : esc(res.status) : 'STALE'}</strong></div>
        <div><span>Max Disp</span><strong>${res.maxDispMm != null ? `${res.maxDispMm.toFixed(2)} mm` : '—'}</strong></div>
        <div><span>Max Stress</span><strong>${res.maxStressMPa != null ? `${res.maxStressMPa.toFixed(1)} MPa${res.governingSegmentId ? ` (${esc(res.governingSegmentId)})` : ''}` : '—'}</strong></div>
        <div><span>Ratio</span><strong>${res.maxRatio != null ? res.maxRatio.toFixed(3) : '—'}</strong></div>
      </div>
      ${(iso.overlay.displaced && Object.keys(res.nodeDisplacements ?? {}).length) ? `<div class="iso-flex-bar">
        <button type="button" class="iso-mini-btn" data-iso-animate-flex>${flexAnimId ? '❚❚ Stop' : '▶ Flex'}</button>
        <input type="range" min="0" max="100" value="${Math.round((iso.overlay.dispPhase ?? 1) * 100)}" data-iso-flex-slider aria-label="Deflection phase percent">
        <span data-iso-flex-pct>${Math.round((iso.overlay.dispPhase ?? 1) * 100)}%</span>
      </div>` : ''}
      ${(res.modalFrequenciesHz?.length || res.pressureDesign) ? `<div class="iso-combined-pills">
        ${res.modalFrequenciesHz?.length ? `<span class="iso-req-pill is-ok">Modes (Hz): ${res.modalFrequenciesHz.slice(0, 5).map((f) => f.toFixed(2)).join(', ')}</span>` : ''}
        ${pressurePillHtml(res.pressureDesign)}
      </div>` : ''}
      ${reactions.length ? `<div class="iso-reactions">
        <table><caption>Support on pipe · signed global axes</caption><thead><tr><th>Node</th><th>Fx (N)</th><th>Fy (N)</th><th>Fz (N)</th><th>Mx (N·m)</th><th>My (N·m)</th><th>Mz (N·m)</th></tr></thead><tbody>
        ${reactions.map(([nid, r]) => `<tr><td>${esc(nid)}</td><td>${r[0].toFixed(0)}</td><td>${r[1].toFixed(0)}</td><td>${r[2].toFixed(0)}</td><td>${(r[3] / 1000).toFixed(1)}</td><td>${(r[4] / 1000).toFixed(1)}</td><td>${(r[5] / 1000).toFixed(1)}</td></tr>`).join('')}
        </tbody></table></div>` : ''}
      ${segRows.length ? `<details class="iso-warns-details" data-iso-stress-list><summary>Segment Stresses (${segRows.length})</summary><div class="iso-reactions"><table><thead><tr><th>Seg</th><th>Stress (MPa)</th><th>Ratio</th></tr></thead><tbody>${segRows.map(([sid, st]) => `<tr ${fresh?`data-iso-pick-seg="${esc(sid)}" tabindex="0"`:''} class="${res.governingSegmentId === sid ? 'is-gov' : ''}${iso.doc.selectedSegmentId === sid ? ' is-picked' : ''}"><td>${esc(sid)}${st.peakStressMemberId||st.peakRatioMemberId?' (arc peaks)':''}</td><td>${st.stressMPa?.toFixed(2) ?? '—'}</td><td>${st.ratio != null ? st.ratio.toFixed(3) : '—'}</td></tr>`).join('')}</tbody></table></div></details>` : ''}
      ${res.warnings?.length ? `<details class="iso-warns-details"><summary>Solver Notes (${res.warnings.length})</summary>${res.warnings.map((w) => `<p>${esc(w)}</p>`).join('')}</details>` : ''}
    </div>` : ''}

    <div class="iso-sheet-foot">
      <button type="button" class="iso-mini-btn" data-iso-export-svg>Export ISO SVG</button>
      <button type="button" class="iso-mini-btn" data-iso-export-uxml>Export UXML</button>
      <button type="button" class="iso-mini-btn" data-iso-export-json>Export Model JSON</button>
      <button type="button" class="iso-mini-btn" data-iso-export-results ${res?'':'disabled'}>Results JSON</button>
      <button type="button" class="iso-mini-btn" data-iso-export-csv ${res?'':'disabled'}>Results CSV</button>
    </div>
  </div>`;
}

export function downloadText(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

export function bindIsoSolverPanel(host, state, rerender) {
  host.querySelector('[data-iso-solver-select]')?.addEventListener('change', (e) => {
    invalidateIsoResults(state);
    state.iso3d = { ...state.iso3d, solverMode: e.target.value };
    rerender();
  });
  host.querySelector('[data-iso-run-solve]')?.addEventListener('click', () => startIsoSolveJob(state, rerender));
  host.querySelector('[data-iso-cancel-solve]')?.addEventListener('click', () => {
    cancelIsoSolveJob(state);
    rerender();
  });
  host.querySelectorAll('[data-iso-overlay]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.isoOverlay;
      state.iso3d = { ...state.iso3d, overlay: { ...state.iso3d.overlay, [k]: !state.iso3d.overlay[k] } };
      rerender();
    });
  });
  host.querySelector('[data-iso-cycle-scale]')?.addEventListener('click', () => {
    const cur = state.iso3d.overlay.dispScaleMode ?? 'auto';
    const next = SCALE_MODES[(SCALE_MODES.indexOf(cur) + 1) % SCALE_MODES.length];
    state.iso3d = { ...state.iso3d, overlay: { ...state.iso3d.overlay, dispScaleMode: next } };
    rerender();
  });
  const paintPhase = (phase) => {
    state.iso3d = { ...state.iso3d, overlay: { ...state.iso3d.overlay, dispPhase: phase } };
    const pct = host.querySelector('[data-iso-flex-pct]');
    const sl = host.querySelector('[data-iso-flex-slider]');
    if (pct) pct.textContent = `${Math.round(phase * 100)}%`;
    if (sl) sl.value = String(Math.round(phase * 100));
    const ch = document.getElementById('iso3d-canvas-host');
    if (ch) ch._isoProj = renderIsoCanvasSvg(ch, state.iso3d);
  };
  host.querySelector('[data-iso-flex-slider]')?.addEventListener('input', (e) => {
    if (flexAnimId) { cancelAnimationFrame(flexAnimId); flexAnimId = null; }
    paintPhase(Number(e.target.value) / 100);
  });
  host.querySelector('[data-iso-animate-flex]')?.addEventListener('click', () => {
    if (flexAnimId) { cancelAnimationFrame(flexAnimId); flexAnimId = null; rerender(); return; }
    let t = 0;
    const step = () => {
      if (!document.querySelector('[data-iso-flex-slider]')) { flexAnimId = null; return; }
      t += 0.05;
      paintPhase(0.5 - 0.5 * Math.cos(t));
      flexAnimId = requestAnimationFrame(step);
    };
    flexAnimId = requestAnimationFrame(step);
  });
  host.querySelectorAll('[data-iso-pick-seg]').forEach(row => {
    const inspect = () => {
      const iso=state.iso3d, seg=iso.doc.segments.find(s=>s.id===row.dataset.isoPickSeg);
      if (!seg || iso.job?.status!=='DONE' || !iso.job.result?.ok) return;
      const canvas=host.querySelector('#iso3d-canvas-host');
      canvas?._isoCancelPointer?.();
      state.iso3d=applyIsoCanvasAction(iso,{kind:'result',seg,mode:'stress'},'result',getIsoCanvasViewport(canvas));
      rerender();
      [...host.querySelectorAll('[data-iso-pick-seg]')].find(item=>item.dataset.isoPickSeg===seg.id)?.focus({preventScroll:true});
    };
    row.addEventListener('click',inspect);
    row.addEventListener('keydown',event=>{
      if (!['Enter',' '].includes(event.key)) return;
      event.preventDefault();
      inspect();
    });
  });
  host.querySelectorAll('[data-iso-fix]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.isoFix;
      const iso = state.iso3d, seg = iso.doc.segments.find(s=>s.id===btn.dataset.isoFixSeg);
      const next = seg ? { ...selectIsoCanvasTarget(iso,{kind:'segment',seg}),procSection:'wall' } : iso;
      state.iso3d = target==='draw' ? closeIsoDrawer(next) : openIsoDrawer(next,target);
      rerender();
    });
  });
  host.querySelector('[data-iso-export-svg]')?.addEventListener('click', () =>
    downloadText('pipetools-3d-iso.svg', serializeIsoCanvasSvg(host.querySelector('#iso3d-svg')), 'image/svg+xml'));
  host.querySelector('[data-iso-export-uxml]')?.addEventListener('click', () => downloadIsoExchange(state,downloadText,rerender));
  host.querySelector('[data-iso-export-results]')?.addEventListener('click',()=>{
    const job=state.iso3d.job;
    downloadText('pipetools-iso-results.json',JSON.stringify({status:job.status,identity:job.identity,solverConfig:job.solverConfig,caseBasis:caseBasis(job),inputSources:summarizeIsoInputBasis(job.raw?.readiness?.geometry),units:{stress:'MPa',force:'N',moment:'N·mm',displacement:'mm'},result:job.result,raw:job.raw},null,2),'application/json');
  });
  host.querySelector('[data-iso-export-csv]')?.addEventListener('click',()=>downloadText('pipetools-iso-results.csv',buildIsoResultCsv(state.iso3d.job),'text/csv'));
  host.querySelector('[data-iso-export-json]')?.addEventListener('click', () => {
    downloadText('pipetools-3d-iso.json', JSON.stringify(state.iso3d.doc, null, 2), 'application/json');
  });
}
