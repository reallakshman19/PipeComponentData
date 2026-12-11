import {currentRackStudy,renderRackStudy,bindRackStudy,releaseRackStudy} from './rackDesignView.js';
import {renderDesignNavigation,bindDesignNavigation} from '../common/designNavigation.js';
import {currentLoopStudy,renderLoopStudy,bindLoopStudy,releaseLoopStudy} from './loopDesignView.js';
import {bindStructuredCodeInputs,captureStructuredCodeFocus} from './basicCodeEditor.js';
import {basicBundleCalculation,basicSectionLoops} from '../common/basicCalculationCache.js';
import {advancedVisible,visibleBundleTab} from '../settings/analysisVisibility.js';
import {runWorkspace,rackJobInput,simplifiedJobInput,releaseWorkspace,executionControls,bindExecutionControls} from '../common/workspaceExecution.js';
import {rackCatalogAssets} from '../project/rackCatalogAssets.js';
import {renderRackOwnerControls,bindRackOwnerInputs} from '../common/rackOwnerControls.js';
import {renderRackResults,bindRackResults} from '../common/rackResultsView.js';
import { BUNDLE_SUBTABS, SPL2_BUNDLE, bundleSummary } from './bundleConfig.js';
import {
  adjustRackPlanZoom, clearBundleCanvases, mountAndDrawBundleCanvases, resetBundleCanvas,
} from './bundleCanvasBridge.js';
import {
  convertOut, scheduleListForNps, solveLoop, solveRack, solveSimplified,
} from './bundleMath.js';
import { createRackRow, createSimpSegment, setBundleSubTab } from './bundleState.js';
import {
  renderConfigSubView, renderDbSubView, renderDebugSubView, renderLoopSubView, renderRackSubView, renderSimpSubView,
} from './bundleSubViews.js';
import { buildLoopSyncFromSectionLine, buildRackSyncFromSectionLine, renderScreening2dSubView } from './bundleEngineBridge.js';
import {bundleSourceMode,selectBundleLinkedSource} from './bundleSourceSelection.js';
import {sharedProjectReview,bindSharedProjectReview} from '../project/sharedProjectReview.js';
import {standaloneEngineeringRecord,bundleLineEngineeringRecord} from './standaloneEngineeringRecord.js';
import {bindEngineeringOutput,renderEngineeringOutput} from '../network3d/engineeringOutput.js';

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export function renderBundleInfo(host, state = {}, actions = {}) {
  if (!host) return;
  const active = state.bundleState?.activeSubTab ?? 'loop';
  const units = state.bundleState?.units ?? 'SI';
  const pills = BUNDLE_SUBTABS.filter(t=>visibleBundleTab(t.id,state.settings)).map((tab) => `<button class="seg-btn ${tab.id === active ? 'active' : ''}" type="button" data-bundle-tab="${tab.id}">${esc(tab.short)}</button>`).join('');
  host.innerHTML = `<section class="strip"><div class="strip-title">${esc(SPL2_BUNDLE.label)}</div>
    <div class="segment-row">${pills}<span class="chip">${esc(bundleSummary())}</span>
      <button class="seg-btn ${units === 'SI' ? 'active' : ''}" type="button" data-bundle-unit-btn="SI">SI Metric</button>
      <button class="seg-btn ${units === 'Imperial' ? 'active' : ''}" type="button" data-bundle-unit-btn="Imperial">Imperial</button>
    </div></section>`;
  host.querySelectorAll('[data-bundle-tab]').forEach((btn) => btn.addEventListener('click', () => {
    actions.updateBundleState?.((prev) => setBundleSubTab(prev, btn.dataset.bundleTab));
  }));
  host.querySelectorAll('[data-bundle-unit-btn]').forEach((btn) => btn.addEventListener('click', () => {
    actions.setBundleUnits?.(btn.dataset.bundleUnitBtn);
  }));
}

export function renderBundleMain(state, actions = {}, host = document.getElementById('module-stage')) {
  if (!host || !state?.bundleState) return;
  const bState = {...state.bundleState,pipeCatalogRows:state.pipeCatalogRows??[]};
  const tab = visibleBundleTab(bState.activeSubTab,state.settings)?bState.activeSubTab||'loop':'simp';
   const showAdvanced=advancedVisible(state.settings);
  if(tab!=='loop')releaseLoopStudy(state);
  const loopStudy=tab==='loop'?currentLoopStudy(state,bState,actions):null;
  const tabMeta = BUNDLE_SUBTABS.find((t) => t.id === tab) ?? BUNDLE_SUBTABS[0];
  const reviewMode=showAdvanced&&(tab==='project'||(['simp','screening2d'].includes(tab)&&bState.sharedProjectViews?.[tab]===true));
  const wholeRack=tab==='rack'&&bState.wholeRackView===true;
  const assets=rackCatalogAssets(state,actions.rerender),simpleActive=!reviewMode&&tab==='simp',linkedActive=!reviewMode&&tab==='screening2d'&&bState.screening2d?.mode==='RACK_LINKED_STATIC';
  if(!simpleActive)releaseWorkspace(state,'simplified');if(!linkedActive)releaseWorkspace(state,'linked');if(!wholeRack)releaseWorkspace(state,'rack');
  const rackOwner=state.sectionDesigner??{};
  if(!wholeRack)releaseRackStudy(state);
  const rackStudy=wholeRack?currentRackStudy(state,rackOwner,assets,actions):null;
  const sourceLine=tab==='loop'?bState.loop.linkedLineId:linkedActive?(bState.screening2d?.rackLineId||rackOwner.selectedLineId):wholeRack?rackOwner.selectedLineId:null;
  const run=wholeRack?runWorkspace(state,'rack',rackJobInput(rackOwner,assets),rackOwner.globalSettings,actions.rerender):simpleActive?runWorkspace(state,'simplified',simplifiedJobInput(bState),bState,actions.rerender):linkedActive?runWorkspace(state,'linked',rackJobInput(state.sectionDesigner,assets,true,bState.screening2d?.rackCaseId??'BASE',bState.screening2d?.rackLineId,bState.screening2d?.rackResultBasis??'AUTO'),bState,actions.rerender):null;
  const basic=!wholeRack&&!reviewMode&&['loop','rack'].includes(tab)?basicBundleCalculation(state,tab,bState):null;
  const solved=wholeRack||reviewMode?{valid:true}:simpleActive?(run?.result??{valid:false,error:run?.warning??'Calculating current inputs in background…'}):basic?.result??solveActiveTab(tab, bState);
  const linked=linkedActive?(run?.result??{warnings:[run?.warning??'Calculating current linked case in background…']}):null;
  const review=reviewMode?sharedProjectReview(state,actions,tab==='simp'?'STANDALONE_SHARED_PROJECT':tab==='screening2d'?'LINKED_SHARED_PROJECT':'BUNDLE_SHARED_PROJECT'):null;
  const standalone=tab==='simp'&&!reviewMode?standaloneEngineeringRecord(bState,solved):null;
  const lineRecords=tab==='rack'&&!wholeRack&&!reviewMode?(solved.rows??[]).flatMap(r=>['COMBINED','AUTHORED'].map(mode=>bundleLineEngineeringRecord(bState,r,mode)).filter(Boolean)):[];
  if(!wholeRack&&!(basic?.reused||run?.reused||run?.pending))pushDiagnostic(state.bundleState, tabMeta.label, solved);

  const navHtml = BUNDLE_SUBTABS.filter(t=>visibleBundleTab(t.id,state.settings)).map((t) => `<button class="bundle-nav-btn ${t.id === tab ? 'active' : ''}" type="button" data-bundle-nav="${t.id}"><span>${esc(t.label)}</span></button>`).join('');
  const sdLines = state.sectionDesigner?.lines || [];
  const syncSelect = ['loop','rack','simp','screening2d'].includes(tab)&&!linkedActive&&!reviewMode?`<select class="seg-select" data-bundle-sync-line title="Linked source retains complete rack route; schematic copy is independently editable">
    <option value="">${['simp','screening2d'].includes(tab)?'Analyze linked rack line…':'Copy schematic / analyze actual route…'}</option>
    ${sdLines.map(l=>`<option value="${esc(l.id)}">${esc(l.id)} (${esc(l.sizeNps)}&quot; ${esc(l.service)}) — ${bundleSourceMode(tab,l)==='LINKED'?'linked route':'snapshot'}</option>`).join('')}
  </select>`:'';
  const snapshotNotice=!wholeRack&&!reviewMode&&(tab==='loop'&&bState.loop?.linkedLineId||tab==='rack'&&bState.rackRows.some(r=>r.linkedLineId))?'<p class="muted" role="status">Section Designer inputs copied as independently editable snapshots. Changes to the rack owner are not live here; select the line again to refresh. Actual physical routes use linked static analysis.</p>':'';
  const banner = bState.handoffSource
    ? `<div class="handoff-banner"><span><strong>From PipeSpec DB:</strong> ${esc(bState.handoffSource.id)} · NPS ${esc(bState.handoffSource.nps)} · Sch ${esc(bState.handoffSource.schedule)}</span>
        <button class="detail-icon-btn" type="button" data-bundle-clear-handoff="true">Clear Handoff</button></div>`
    : '';

  // Keep the source editor expanded during async rack calculation redraws.
  const rackOwnerOpen=host.querySelector('[data-bundle-whole-rack-panel] [data-rack-owner-controls]')?.open===true;
  captureStructuredCodeFocus(host,state);
  host.innerHTML = `<div class="bundle-shell" data-bundle-inline="true" data-bundle-active="${esc(tab)}" data-basic-solves="${basic?.solves??''}" data-basic-reused="${basic?.reused??''}">
    <aside class="bundle-rail">
      <div class="bundle-rail-head"><p class="eyebrow">Inline Engine</p><h3>${esc(SPL2_BUNDLE.label)}</h3></div>
      <nav class="bundle-rail-nav" aria-label="2D Bundle sub-modules">${navHtml}</nav>
      <div class="bundle-rail-meta"><span>Zero-iframe native runtime</span><span>Units: <strong>${esc(bState.units)}</strong></span></div>
    </aside>
    <section class="bundle-content">
      <header class="bundle-subbar">
        <div class="bundle-subbar-title"><span class="eyebrow">SPL2 Module</span><h2>${esc(tabMeta.label)}</h2></div>
        <div class="bundle-subbar-actions">
          ${wholeRack?'':syncSelect}${run?executionControls(wholeRack?rackOwner.globalSettings:bState,run):''}${tab==='rack'?'<button type="button" data-bundle-whole-rack aria-pressed="'+String(wholeRack)+'">'+ (wholeRack?'Return to independent bundle':'Whole rack — shared supports')+'</button>':''}${showAdvanced&&['simp','screening2d'].includes(tab)?'<button type="button" data-bundle-shared-review>'+ (reviewMode?'Return to original calculation':'Review shared 3D project')+'</button>':''}
          <span class="chip">Unit System: ${esc(bState.units)}</span>
          <button class="detail-icon-btn" type="button" data-bundle-unit-toggle="true">Switch to ${bState.units === 'SI' ? 'Imperial' : 'SI'}</button>
        </div>
      </header>
      <div class="bundle-viewport">${wholeRack?'':banner}${snapshotNotice}${wholeRack?'<section data-bundle-whole-rack-panel class="bundle-card"><h3>Whole rack — shared Section Designer project</h3><p>Uses the existing rack geometry, materials and cases; the independent Bundle inputs remain unchanged. Set shared support stiffness below, or leave blank for independent restraints.</p><button type="button" data-bundle-open-rack-source>Edit rack geometry in Section Designer</button>'+renderRackOwnerControls(rackOwner,run?.result,rackOwnerOpen)+(run?.result?renderRackResults(run.result):'<p role="status">'+esc(run?.warning??'Calculating current rack…')+'</p>')+'</section>':review?review.html:renderSubViewBody(tab, bState, solved, state.sectionDesigner, assets, linked)}${standalone?renderEngineeringOutput(standalone.output):''}${lineRecords.map((r,i)=>'<section class="bundle-card" data-bundle-line-record="'+i+'"><h4>'+esc(r.details.sourceId)+' · '+esc(r.details.workspace)+'</h4>'+renderEngineeringOutput(r.output)+'</section>').join('')}${loopStudy?renderLoopStudy(bState,loopStudy):''}${rackStudy?renderRackStudy(rackOwner,rackStudy):''}${['loop','rack','simp','screening2d'].includes(tab)?renderDesignNavigation(state,sourceLine,linkedActive?bState.screening2d?.rackCaseId:'BASE'):''}</div>
    </section>
  </div>`;

  bindBundleEvents(host, bState, actions, state.sectionDesigner,assets,linked,state);
  if(loopStudy)bindLoopStudy(host,state,bState,loopStudy,actions);
  if(rackStudy)bindRackStudy(host,state,rackOwner,rackStudy,actions);
  bindDesignNavigation(host,state,actions);
  if(run)bindExecutionControls(host,wholeRack?rackOwner.globalSettings:bState,patch=>{
   if(wholeRack){for(const [key,value] of Object.entries(patch))actions.updateSectionDesigner?.({type:'UPDATE_GLOBAL',key,value});}
   else actions.updateBundleState?.(prev=>({...prev,...patch}));
  });
  host.querySelector('[data-bundle-whole-rack]')?.addEventListener('click',()=>actions.updateBundleState?.(prev=>({...prev,wholeRackView:!wholeRack})));
  if(wholeRack){
   const panel=host.querySelector('[data-bundle-whole-rack-panel]');
   bindRackOwnerInputs(panel,rackOwner,a=>actions.updateSectionDesigner?.(a));
   bindRackResults(panel,()=>run?.result);
   panel.querySelector('[data-bundle-open-rack-source]')?.addEventListener('click',()=>actions.setModule?.('Section Designer'));
   clearBundleCanvases();
  }
  host.querySelector('[data-bundle-shared-review]')?.addEventListener('click',()=>actions.updateBundleState?.(prev=>({...prev,sharedProjectViews:{...prev.sharedProjectViews,[tab]:!reviewMode}})));
  if(review){bindSharedProjectReview(host,review,actions);clearBundleCanvases();}
  if(standalone)bindEngineeringOutput(host,()=>standalone,actions);
  for(const el of host.querySelectorAll('[data-bundle-line-record]'))bindEngineeringOutput(el,()=>lineRecords[Number(el.dataset.bundleLineRecord)],actions);
  if(!review&&!wholeRack)void mountAndDrawBundleCanvases(tab, solved, state.settings?.theme ?? 'dark', (id, val) => {
    const converted = bState.units === 'SI' ? Number(convertOut(Number(val), 'lenLg', true).toFixed(3)) : Number(val);
    if (id === 'loop_inp_w') actions.updateBundleState?.((prev) => ({ ...prev, loop: { ...prev.loop, w: converted } }));
    if (id === 'loop_inp_h') actions.updateBundleState?.((prev) => ({ ...prev, loop: { ...prev.loop, h: converted } }));
  });
}

export function disposeBundleMain() {
  clearBundleCanvases();
}

function solveActiveTab(tab, bState) {
  if (tab === 'loop') return solveLoop(bState);
  if (tab === 'rack') return solveRack(bState);
  if (tab === 'simp') return solveSimplified(bState);
  return { valid: true };
}

function renderSubViewBody(tab, bState, solved, sdState,assets,linked) {
  if (tab === 'loop') return renderLoopSubView(bState, solved);
  if (tab === 'rack') return renderRackSubView(bState, solved);
  if (tab === 'simp') return renderSimpSubView(bState, solved);
  if (tab === 'screening2d') return renderScreening2dSubView(bState, sdState,assets,linked);
  if (tab === 'db') return renderDbSubView(bState);
  if (tab === 'config') return renderConfigSubView(bState);
  return renderDebugSubView(bState);
}

function bindBundleEvents(host, bState, actions, sdState,assets,linked,owner) {
 if(linked?.output)bindEngineeringOutput(host,()=>({details:{workspace:'LINKED_SIMPLIFIED',sourceId:linked.id,selectedCaseId:linked.caseId,geometry:linked.geometry,inputs:{...linked.spec,rackResultBasis:linked.resultBasis,rackCoupling:linked.couplingRecords},result:linked.result,warnings:linked.warnings},output:linked.output,projectSpec:linked.spec}),actions);
  host.querySelectorAll('[data-bundle-nav]').forEach((btn) => btn.addEventListener('click', () => {
    actions.updateBundleState?.((prev) => setBundleSubTab(prev, btn.dataset.bundleNav));
  }));
  host.querySelector('[data-bundle-sync-line]')?.addEventListener('change', (e) => {
    const line = (sdState?.lines || []).find((l) => l.id === e.target.value);
    if (!line) return;
    actions.updateBundleState?.(prev=>{
      if(bundleSourceMode(prev.activeSubTab,line)==='LINKED')return selectBundleLinkedSource(prev,line.id);
      const current={...sdState,loopResults:basicSectionLoops(owner,sdState,assets).result};
      if(prev.activeSubTab==='rack'){
        const patch=buildRackSyncFromSectionLine(line,current,prev.units==='SI',assets),existing=prev.rackRows.find(r=>r.linkedLineId===line.id);
        return {...prev,rackRows:existing?prev.rackRows.map(r=>r.id===existing.id?{...r,...patch}:r):[...prev.rackRows,{...createRackRow({units:prev.units}),...patch}]};
      }
      return {...prev,activeSubTab:'loop',loop:{...prev.loop,...buildLoopSyncFromSectionLine(line,current,prev.units==='SI',assets)}};
    });
  });
  host.querySelectorAll('[data-scr-field]').forEach((el) => el.addEventListener('change', () => {
    const val = el.type==='checkbox'?el.checked:el.type==='number'?(el.value===''?null:Number(el.value)):el.value;
    actions.updateBundleState?.((prev) => ({ ...prev, screening2d: { ...(prev.screening2d || {}), [el.dataset.scrField]: val } }));
  }));
  host.querySelector('[data-bundle-unit-toggle]')?.addEventListener('click', () => {
    actions.setBundleUnits?.(bState.units === 'SI' ? 'Imperial' : 'SI');
  });
  host.querySelector('[data-bundle-unit-select]')?.addEventListener('change', (e) => actions.setBundleUnits?.(e.target.value));
  host.querySelector('[data-bundle-clear-handoff]')?.addEventListener('click', () => {
    actions.updateBundleState?.((prev) => ({ ...prev, handoffSource:null,loop:{...prev.loop,sectionRef:null,materialLink:null,materialProps:null},simpHeader:{...prev.simpHeader,sectionRef:null,materialLink:null},rackRows:prev.rackRows.map(row=>({...row,sectionRef:null})) }));
  });

  bindLoopInputs(host, bState, actions);
  bindRackInputs(host, bState, actions);
  bindSimpInputs(host, bState, actions);
  bindStructuredCodeInputs(host,owner);
  bindMiscActions(host, actions);
}

function bindLoopInputs(host, bState, actions) {
  host.querySelector('[data-loop-code-spec]')?.addEventListener('change',e=>actions.updateBundleState?.(prev=>({...prev,loop:{...prev.loop,codeCaseSpecText:e.target.value}})));
  const applyLoop = () => {
    const patch = {};
    host.querySelectorAll('[data-loop-field]').forEach((el) => {
      const k = el.dataset.loopField;
      patch[k] = el.tagName === 'SELECT' ? el.value : (el.value===''?null:Number(el.value));
    });
    actions.updateBundleState?.(prev=>{
      if(patch.nps!==prev.loop.nps){const valid=scheduleListForNps(patch.nps,bState.pipeCatalogRows);if(!valid.includes(patch.sch))patch.sch=valid[0]??patch.sch;}
      const changed=patch.nps!==prev.loop.nps||patch.sch!==prev.loop.sch;
      return {...prev,loop:{...prev.loop,...patch,sectionRef:changed?null:prev.loop.sectionRef,materialProps:patch.mat!==prev.loop.mat||patch.temp!==prev.loop.temp||patch.installTemp!==prev.loop.installTemp?null:prev.loop.materialProps,materialLink:patch.mat!==prev.loop.mat?null:prev.loop.materialLink}};
    });
  };
  host.querySelector('#loop_btn_run')?.addEventListener('click', applyLoop);
  host.querySelectorAll('[data-loop-field]').forEach((el) => el.addEventListener('change', applyLoop));
}

function bindRackInputs(host, bState, actions) {
  host.querySelectorAll('[data-rack-code-spec]').forEach(el=>el.addEventListener('change',()=>actions.updateBundleState?.(prev=>({...prev,rackRows:prev.rackRows.map(row=>String(row.id)===el.dataset.rackCodeSpec?{...row,codeCaseSpecText:el.value}:row)}))));
  host.querySelector('#rack_btn_add_row')?.addEventListener('click', () => {
    actions.updateBundleState?.((prev) => ({ ...prev, rackRows: [...prev.rackRows, createRackRow({ units: prev.units })] }));
  });
  host.querySelector('#rack_btn_run')?.addEventListener('click', () => actions.updateBundleState?.((prev) => ({ ...prev })));
  host.querySelectorAll('[data-rack-del]').forEach((btn) => btn.addEventListener('click', () => {
    const id = Number(btn.dataset.rackDel);
    actions.updateBundleState?.((prev) => ({ ...prev, rackRows: prev.rackRows.filter((r) => r.id !== id) }));
  }));
  host.querySelectorAll('[data-rack-field]').forEach((el) => el.addEventListener('change', () => {
    const id = Number(el.closest('[data-rack-row-id]')?.dataset.rackRowId);
    const field = el.dataset.rackField;
    const val = el.tagName === 'SELECT' ? el.value : (el.value===''?null:Number(el.value));
    actions.updateBundleState?.((prev) => ({
      ...prev,
      rackRows: prev.rackRows.map((row) => {
        if (row.id !== id) return row;
        const next = { ...row, [field]: val, sectionRef:['nps','sch'].includes(field)?null:row.sectionRef,materialLink:field==='mat'?null:row.materialLink,materialProps:['mat','temp','installTemp'].includes(field)?null:row.materialProps };
        if (field === 'nps') {
          const valid = scheduleListForNps(val,bState.pipeCatalogRows);
          next.sch = valid.includes('STD') ? 'STD' : (valid[0] ?? row.sch);
        }
        return next;
      }),
    }));
  }));
  host.querySelectorAll('[data-rack-zoom]').forEach((btn) => btn.addEventListener('click', () => adjustRackPlanZoom(btn.dataset.rackZoom)));
}

function bindSimpInputs(host, bState, actions) {
  host.querySelector('[data-simp-code-spec]')?.addEventListener('change',el=>actions.updateBundleState?.(prev=>({...prev,simpHeader:{...prev.simpHeader,codeCaseSpecText:el.target.value}})));
  host.querySelector('#simp_btn_add_seg')?.addEventListener('click', () => {
    actions.updateBundleState?.((prev) => ({ ...prev, simpSegments: [...prev.simpSegments, createSimpSegment('X', prev.units === 'SI' ? 3 : 10)] }));
  });
  host.querySelector('#simp_btn_run')?.addEventListener('click', () => actions.updateBundleState?.((prev) => ({ ...prev })));
  host.querySelectorAll('[data-simp-field]').forEach((el) => el.addEventListener('change', () => {
    const field = el.dataset.simpField;
    const val = el.tagName === 'SELECT' ? el.value : (el.value===''?null:Number(el.value));
    actions.updateBundleState?.((prev) => {
      const next = { ...prev.simpHeader, [field]: val,sectionRef:['nps','sch'].includes(field)?null:prev.simpHeader.sectionRef,materialLink:field==='mat'?null:prev.simpHeader.materialLink,materialProps:['mat','temp','installTemp'].includes(field)?null:prev.simpHeader.materialProps };
      if (field === 'nps') {
        const valid = scheduleListForNps(val,bState.pipeCatalogRows);
        next.sch = valid.includes('STD') ? 'STD' : (valid[0] ?? next.sch);
      }
      return { ...prev, simpHeader: next };
    });
  }));
  host.querySelectorAll('[data-simp-del]').forEach((btn) => btn.addEventListener('click', () => {
    const id = Number(btn.dataset.simpDel);
    actions.updateBundleState?.((prev) => ({ ...prev, simpSegments: prev.simpSegments.filter((s) => s.id !== id) }));
  }));
  host.querySelectorAll('[data-simp-seg-field]').forEach((el) => el.addEventListener('change', () => {
    const id = Number(el.closest('[data-simp-seg-id]')?.dataset.simpSegId);
    const field = el.dataset.simpSegField;
    const val = el.type==='number'?(el.value===''?null:Number(el.value)):el.value;
    actions.updateBundleState?.((prev) => ({
      ...prev,
      simpSegments: prev.simpSegments.map((seg) => seg.id === id ? { ...seg, [field]: val, ...(['nps','sch'].includes(field)?{sectionRef:null}:{}), ...(field==='nps'?{sch:''}:{}) } : seg),
    }));
  }));
}

function bindMiscActions(host, actions) {
  host.querySelectorAll('[data-bundle-db]').forEach((btn) => btn.addEventListener('click', () => {
    actions.updateBundleState?.((prev) => ({ ...prev, dbSubTab: btn.dataset.bundleDb }));
  }));
  host.querySelectorAll('[data-bundle-global]').forEach((el) => el.addEventListener('change', () => {
    actions.updateBundleState?.((prev) => ({ ...prev, globals: { ...prev.globals, [el.dataset.bundleGlobal]: el.value===''?null:Number(el.value) } }));
  }));
  host.querySelector('[data-bundle-clear-diag]')?.addEventListener('click', () => {
    actions.updateBundleState?.((prev) => ({ ...prev, diagnosticsLog: [] }));
  });
  host.querySelectorAll('[data-canvas-reset]').forEach((btn) => btn.addEventListener('click', () => resetBundleCanvas(btn.dataset.canvasReset)));
}

function pushDiagnostic(bState, title, solved) {
  if (!solved || bState.activeSubTab === 'db' || bState.activeSubTab === 'config' || bState.activeSubTab === 'debug') return;
  const entry = { title, time: new Date().toLocaleTimeString(), payload: solved };
  bState.diagnosticsLog = [entry, ...bState.diagnosticsLog].slice(0, 10);
}
