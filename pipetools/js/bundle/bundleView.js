import {currentRackStudy,renderRackStudy,bindRackStudy,releaseRackStudy} from './rackDesignView.js';
import { COMPONENT_TABLE } from './componentRouteModel.js';
import { renderComponentRouteTable } from './componentRouteTable.js';
import { bindComponentRouteWorkflow,componentStudyResult,currentComponentStudy } from './componentRouteWorkflow.js';
import { renderLinkedRackStatic } from './linkedRackStatic.js';
import {renderDesignNavigation,bindDesignNavigation} from '../common/designNavigation.js';
import {currentLoopStudy,renderLoopStudy,bindLoopStudy,releaseLoopStudy} from './loopDesignView.js';
import {bindStructuredCodeInputs,captureStructuredCodeFocus} from './basicCodeEditor.js';
import {basicBundleCalculation,basicSectionLoops} from '../common/basicCalculationCache.js';
import {advancedVisible,visibleBundleTab} from '../settings/analysisVisibility.js';
import {runWorkspace,rackJobInput,simplifiedJobInput,releaseWorkspace,retryWorkspace,executionControls,bindExecutionControls} from '../common/workspaceExecution.js';
import {rackCatalogAssets} from '../project/rackCatalogAssets.js';
import {renderSectionCatalogStatus,bindSectionCatalogRetry} from '../sectionDesigner/sectionCatalog.js';
import {renderRackOwnerControls,bindRackOwnerInputs} from '../common/rackOwnerControls.js';
import {renderRackResults,bindRackResults} from '../common/rackResultsView.js';
import { BUNDLE_SUBTABS } from './bundleConfig.js';
import { bindSolverLinks, renderSolverLinks, revealNewEditor } from '../common/solverNavigation.js';
import {
  adjustRackPlanZoom, clearBundleCanvases, mountAndDrawBundleCanvases, prepareBundleCanvasRender, resetBundleCanvas,
} from './bundleCanvasBridge.js';
import {
  solveLoop, solveRack, solveSimplified,
} from './bundleMath.js';
import { createRackRow, createSimpSegment, setBundleSubTab } from './bundleState.js';
import {
  renderConfigSubView, renderDbSubView, renderDebugSubView, renderLoopSubView, renderRackSubView, renderSimpSubView,
} from './bundleSubViews.js';
import { buildLoopSyncFromSectionLine, buildRackSyncFromSectionLine, readScreening2dValue, renderScreening2dSubView } from './bundleEngineBridge.js';
import {bundleSourceMode,selectBundleLinkedSource} from './bundleSourceSelection.js';
import {bindLinkedRoute} from './linkedRouteView.js';
import {sharedProjectReview,bindSharedProjectReview} from '../project/sharedProjectReview.js';
import {standaloneEngineeringRecord,bundleLineEngineeringRecord} from './standaloneEngineeringRecord.js';
import {bindEngineeringOutput,renderEngineeringOutput} from '../network3d/engineeringOutput.js';

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const toolNames = { loop: 'Thermal Loop', rack: 'Pipe Rack', simp: 'Simplified 3D', screening2d: '2D Screening' };
const toolHelp = {
  loop: 'Model an L, Z or U expansion loop and check thermal stress and reactions.',
  rack: 'Screen independent lines or solve the Section Designer project with shared supports.',
  simp: 'Build a connected route from straight legs, fittings and restraints.',
  screening2d: 'Check a loaded span, a planar expansion bend, or a linked rack line.',
};

export function renderBundleInfo(host, state = {}, actions = {}) {
  if (!host) return;
  const active = state.bundleState?.activeSubTab ?? 'loop';
  const buttons = (primary) => BUNDLE_SUBTABS.filter(tab => Boolean(toolNames[tab.id]) === primary && visibleBundleTab(tab.id, state.settings)).map(tab =>
    `<button class="bundle-nav-btn ${tab.id === active ? 'active' : ''}" type="button" data-bundle-nav="${tab.id}"${tab.id === active ? ' aria-current="page"' : ''}>${esc(tab.short)}</button>`).join('');
  host.innerHTML = `<nav class="solver-tools" aria-label="Analysis tools"><div>${buttons(true)}</div><div>${buttons(false)}</div></nav>`;
  host.querySelectorAll('[data-bundle-nav]').forEach(btn => btn.addEventListener('click', () => {
    if (btn.dataset.bundleNav === active) return;
    host.closest('.workspace')?.scrollTo({ top: 0 });
    actions.updateBundleState?.(prev => setBundleSubTab(prev, btn.dataset.bundleNav));
  }));
}

export function renderBundleMain(state, actions = {}, host = document.getElementById('module-stage')) {
  if (!host || !state?.bundleState) return;
  const bState = {...state.bundleState,pipeCatalogRows:state.pipeCatalogRows??[],advancedMethods:advancedVisible(state.settings)};
  const tab = visibleBundleTab(bState.activeSubTab,state.settings)?bState.activeSubTab||'loop':'simp';
  const showAdvanced=bState.advancedMethods, physicalLoop=tab==='loop'&&bState.loop.model!=='LEGACY_WORKBOOK';
  if(!physicalLoop)releaseLoopStudy(state);
  const loopStudy=physicalLoop?currentLoopStudy(state,bState,actions):null;
  const tabMeta = BUNDLE_SUBTABS.find((t) => t.id === tab) ?? BUNDLE_SUBTABS[0];
  const reviewMode=showAdvanced&&(tab==='project'||(['simp','screening2d'].includes(tab)&&bState.sharedProjectViews?.[tab]===true));
  const wholeRack=tab==='rack'&&bState.wholeRackView===true;
  const assets=rackCatalogAssets(state,actions.rerender),simpleActive=!reviewMode&&tab==='simp',linkedActive=!reviewMode&&tab==='screening2d'&&bState.screening2d?.mode==='RACK_LINKED_STATIC';
  const rackOwner=state.sectionDesigner??{};
  const tableStudy=!reviewMode&&tab==='screening2d'&&bState.screening2d?.mode===COMPONENT_TABLE?currentComponentStudy(bState,rackOwner,assets):null;
  if(!simpleActive)releaseWorkspace(state,'simplified');if(!linkedActive&&!tableStudy?.job)releaseWorkspace(state,'linked');if(!wholeRack)releaseWorkspace(state,'rack');
  if(!wholeRack)releaseRackStudy(state);
  const sourceLine=tab==='loop'?bState.loop.linkedLineId:linkedActive?(bState.screening2d?.rackLineId||rackOwner.selectedLineId):wholeRack?rackOwner.selectedLineId:null;
  const run=wholeRack?runWorkspace(state,'rack',rackJobInput(rackOwner,assets),rackOwner.globalSettings,actions.rerender):simpleActive?runWorkspace(state,'simplified',simplifiedJobInput(bState),bState,actions.rerender):tableStudy?.job?runWorkspace(state,'linked',tableStudy.job,bState,actions.rerender):linkedActive?runWorkspace(state,'linked',rackJobInput(state.sectionDesigner,assets,true,bState.screening2d?.rackCaseId??'BASE',bState.screening2d?.rackLineId,bState.screening2d?.rackResultBasis??'AUTO'),bState,actions.rerender):null;
  const rackStudy=wholeRack?currentRackStudy(state,rackOwner,assets,actions,run?.result):null;
  const basic=!wholeRack&&!reviewMode&&['loop','rack'].includes(tab)?basicBundleCalculation(state,tab,bState):null;
  const solved=wholeRack||reviewMode?{valid:true}:simpleActive?(run?.result??{valid:false,pending:run?.pending,executionError:!!run?.retryable,error:run?.warning??'Calculating current inputs in background…'}):basic?.result??solveActiveTab(tab, bState);
  const linked=tableStudy?componentStudyResult(tableStudy,run):linkedActive?(run?.result??{pending:run?.pending,warnings:[run?.warning??'Calculating current linked case in background…']}):null;
  const review=reviewMode?sharedProjectReview(state,actions,tab==='simp'?'STANDALONE_SHARED_PROJECT':tab==='screening2d'?'LINKED_SHARED_PROJECT':'BUNDLE_SHARED_PROJECT'):null;
  const standalone=tab==='simp'&&!reviewMode?standaloneEngineeringRecord(bState,solved):null;
  const lineRecords=tab==='rack'&&!wholeRack&&!reviewMode?(solved.rows??[]).flatMap(r=>['COMBINED','AUTHORED'].map(mode=>bundleLineEngineeringRecord(bState,r,mode)).filter(Boolean)):[];
  if(!wholeRack&&!(basic?.reused||run?.reused||run?.pending))pushDiagnostic(state.bundleState, tabMeta.label, solved);

  const hasDrawing = Boolean(linked) || ['loop', 'rack', 'simp'].includes(tab) && !wholeRack;
  const links = toolNames[tab] && !reviewMode ? renderSolverLinks('Calculation sections', [
    ['solver-inputs', 'Inputs'], ['solver-results', 'Results'], ...(hasDrawing ? [['solver-drawing', 'Drawing']] : []), ...(wholeRack ? [['rack-study', 'Alternatives']] : []), ...(run ? [['solver-execution', 'Run settings']] : []),
  ]) : '';
  const sdLines = state.sectionDesigner?.lines || [];
  const syncSelect = toolNames[tab]&&(tab!=='loop'||physicalLoop)&&!linked&&!reviewMode&&sdLines.length?`<label class="solver-source">Use a Section Designer line<select class="seg-select" data-bundle-sync-line>
    <option value="">Choose a line…</option>
    ${sdLines.map(l=>`<option value="${esc(l.id)}">${esc(l.id)} (${esc(l.sizeNps)}&quot; ${esc(l.service)}) — ${bundleSourceMode(tab,l)==='LINKED'?'live route':'editable copy'}</option>`).join('')}
  </select></label>`:'';
  const snapshotNotice=!wholeRack&&!reviewMode&&(tab==='loop'&&bState.loop?.linkedLineId||tab==='rack'&&bState.rackRows.some(r=>r.linkedLineId))?'<p class="solver-notice" role="status">Editable copy from Section Designer. Select the source line again to refresh its inputs.</p>':'';
  const banner = bState.handoffSource
    ? `<div class="handoff-banner"><span><strong>From PipeSpec DB:</strong> ${esc(bState.handoffSource.id)} · NPS ${esc(bState.handoffSource.nps)} · Sch ${esc(bState.handoffSource.schedule)}</span>
        <button class="detail-icon-btn" type="button" data-bundle-clear-handoff="true">Clear Handoff</button></div>`
    : '';
  const catalogStatus=['loop','rack','simp','db'].includes(tab)||linkedActive||reviewMode?renderSectionCatalogStatus(state):'';

  // Keep the source editor expanded during async rack calculation redraws.
  const rackOwnerOpen=host.querySelector('[data-bundle-whole-rack-panel] [data-rack-owner-controls]')?.open===true;
  captureStructuredCodeFocus(host,state);
  prepareBundleCanvasRender();
  host.innerHTML = `<div class="bundle-shell" data-bundle-inline="true" data-bundle-active="${esc(tab)}" data-basic-solves="${basic?.solves??''}" data-basic-reused="${basic?.reused??''}">
    <section class="bundle-content">
      <header class="bundle-subbar">
        <div class="bundle-subbar-title"><h2>${esc(toolNames[tab] ?? tabMeta.label)}</h2>${toolHelp[tab] ? `<p>${esc(toolHelp[tab])}</p>` : ''}</div>
        <button class="detail-icon-btn solver-unit" type="button" data-bundle-unit-toggle="true" aria-label="Switch display units to ${bState.units === 'SI' ? 'Imperial' : 'Metric'}">${bState.units === 'SI' ? 'Metric' : 'Imperial'}</button>
        <div class="bundle-subbar-actions">
          ${tab==='rack'?`<div class="solver-mode" role="group" aria-label="Rack model"><button type="button" data-bundle-independent aria-pressed="${!wholeRack}">Independent lines</button><button type="button" data-bundle-whole-rack aria-pressed="${wholeRack}">Whole rack</button></div>`:''}
          ${wholeRack?'':syncSelect}${showAdvanced&&['simp','screening2d'].includes(tab)?'<button type="button" data-bundle-shared-review>'+ (reviewMode?'Return to calculation':'Review shared 3D project')+'</button>':''}
        </div>
      </header>
      ${links}
      <div class="bundle-viewport">${catalogStatus}${wholeRack?'':banner}${snapshotNotice}
        ${wholeRack?`<div data-bundle-whole-rack-panel class="solver-stack"><section id="solver-inputs" tabindex="-1" class="bundle-card"><div class="bundle-card-head"><h3>Rack project inputs</h3><button type="button" data-bundle-open-rack-source>Edit in Section Designer</button></div><div class="solver-actions"><button type="button" data-bundle-rack-drawing="section">Section view</button><button type="button" data-bundle-rack-drawing="loopPlan">Plan view</button></div><p>Uses the geometry, materials and load cases from Section Designer. Set support stiffness to model shared supports.</p>${renderRackOwnerControls(rackOwner,run?.result,rackOwnerOpen,showAdvanced)}</section><div id="solver-results" tabindex="-1">${run?.result?renderRackResults(run.result):`<p role="status">${esc(run?.warning??'Calculating rack…')}</p>`}</div></div>`:review?review.html:tableStudy?renderLinkedRackStatic(bState.screening2d,rackOwner,assets,linked,bState.units,renderComponentRouteTable(bState,rackOwner,tableStudy.entry,tableStudy)):renderSubViewBody(tab, bState, solved, state.sectionDesigner, assets, linked)}
        ${run?`<div id="solver-execution" tabindex="-1" class="solver-execution">${executionControls(wholeRack?rackOwner.globalSettings:bState,run)}</div>`:''}
        ${standalone?renderEngineeringOutput(standalone.output):''}${lineRecords.map((r,i)=>'<section class="bundle-card" data-bundle-line-record="'+i+'"><h4>'+esc(r.details.sourceId)+' · '+esc(r.details.workspace)+'</h4>'+renderEngineeringOutput(r.output)+'</section>').join('')}${loopStudy?renderLoopStudy(bState,loopStudy):''}${rackStudy?renderRackStudy(rackOwner,rackStudy):''}${toolNames[tab]?`<details class="bundle-card solver-disclosure" data-n3-section="design-handoffs"><summary>Linked studies and design proposals</summary>${renderDesignNavigation(state,sourceLine,linkedActive?bState.screening2d?.rackCaseId:'BASE')}</details>`:''}
      </div>
    </section>
  </div>`;

  bindBundleEvents(host, bState, actions, state.sectionDesigner,assets,linked,state);
  bindComponentRouteWorkflow(host,state,bState,assets,tableStudy,actions);
  bindSolverLinks(host); if (linked) bindLinkedRoute(host, linked, bState.units);
  revealNewEditor(host);
  bindSectionCatalogRetry(host,actions.retrySectionCatalog);
  if(loopStudy)bindLoopStudy(host,state,bState,loopStudy,actions);
  if(rackStudy)bindRackStudy(host,state,rackOwner,rackStudy,actions);
  bindDesignNavigation(host,state,actions);
  if(run)bindExecutionControls(host,wholeRack?rackOwner.globalSettings:bState,patch=>{
   if(wholeRack){for(const [key,value] of Object.entries(patch))actions.updateSectionDesigner?.({type:'UPDATE_GLOBAL',key,value});}
   else actions.updateBundleState?.(prev=>({...prev,...patch}));
  },()=>retryWorkspace(state,wholeRack?'rack':simpleActive?'simplified':'linked',actions.rerender));
  host.querySelector('[data-bundle-whole-rack]')?.addEventListener('click',()=>actions.updateBundleState?.(prev=>({...prev,wholeRackView:!wholeRack})));
  host.querySelector('[data-bundle-independent]')?.addEventListener('click',()=>{if(wholeRack)actions.updateBundleState?.(prev=>({...prev,wholeRackView:false}));});
  host.querySelector('[data-bundle-open-rack-source]')?.addEventListener('click',()=>actions.setModule?.('Section Designer'));
  for(const button of host.querySelectorAll('[data-bundle-rack-drawing]'))button.addEventListener('click',()=>{
    actions.updateSectionDesigner?.({type:'UPDATE_UI',patch:{centerTab:button.dataset.bundleRackDrawing}});
    actions.setModule?.('Section Designer');
  });
  if(wholeRack){
   const panel=host.querySelector('[data-bundle-whole-rack-panel]');
   bindRackOwnerInputs(panel,rackOwner,a=>actions.updateSectionDesigner?.(a));
   bindRackResults(panel,()=>run?.result);
  }
  host.querySelector('[data-bundle-shared-review]')?.addEventListener('click',()=>actions.updateBundleState?.(prev=>({...prev,sharedProjectViews:{...prev.sharedProjectViews,[tab]:!reviewMode}})));
  if(review)bindSharedProjectReview(host,review,actions);
  if(standalone)bindEngineeringOutput(host,()=>standalone,actions);
  for(const el of host.querySelectorAll('[data-bundle-line-record]'))bindEngineeringOutput(el,()=>lineRecords[Number(el.dataset.bundleLineRecord)],actions);
  if(!review&&!wholeRack)void mountAndDrawBundleCanvases(tab, solved, state.settings?.theme ?? 'dark', physicalLoop ? (id, val) => {
    if (id === 'loop_inp_w') actions.updateBundleState?.((prev) => ({ ...prev, loop: { ...prev.loop, w: val } }));
    if (id === 'loop_inp_h') actions.updateBundleState?.((prev) => ({ ...prev, loop: { ...prev.loop, h: val } }));
  } : null, bState.units,host).catch(error=>{
    if(host.querySelector('[data-bundle-active]')?.dataset.bundleActive!==tab)return;
    const message=document.createElement('p');message.setAttribute('role','status');message.textContent='Drawing unavailable: '+String(error.message??error);
    host.querySelector('.bundle-viewport')?.prepend(message);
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
 if(linked?.output)bindEngineeringOutput(host,()=>({details:{workspace:bState.screening2d?.mode===COMPONENT_TABLE?'COMPONENT_ROUTE':'LINKED_SIMPLIFIED',sourceId:linked.id,selectedCaseId:linked.caseId,geometry:linked.geometry,inputs:{...linked.spec,rackResultBasis:linked.resultBasis,rackCoupling:linked.couplingRecords},result:linked.result,warnings:linked.warnings},output:linked.output,projectSpec:linked.spec}),actions);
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
    const field=el.dataset.scrField;
    const val=el.type==='checkbox'?el.checked:el.type==='number'?readScreening2dValue(field,el.value,bState.units):el.value;
    actions.updateBundleState?.((prev) => ({ ...prev, screening2d: { ...(prev.screening2d || {}), [field]: val } }));
  }));
  host.querySelector('[data-bundle-unit-toggle]')?.addEventListener('click', () => {
    actions.setBundleUnits?.(bState.units === 'SI' ? 'Imperial' : 'SI');
  });
  host.querySelector('[data-bundle-unit-select]')?.addEventListener('change', (e) => actions.setBundleUnits?.(e.target.value));
  host.querySelector('[data-bundle-clear-handoff]')?.addEventListener('click', () => {
    actions.updateBundleState?.((prev) => ({ ...prev, handoffSource:null,loop:{...prev.loop,sectionRef:null,materialLink:null,materialProps:null},simpHeader:{...prev.simpHeader,sectionRef:null,materialLink:null},rackRows:prev.rackRows.map(row=>({...row,sectionRef:null})) }));
  });

  bindLoopInputs(host, actions);
  bindRackInputs(host, actions);
  bindSimpInputs(host, actions);
  bindStructuredCodeInputs(host,owner);
  bindMiscActions(host, actions);
}

function bindLoopInputs(host, actions) {
  host.querySelector('[data-loop-code-spec]')?.addEventListener('change',e=>actions.updateBundleState?.(prev=>({...prev,loop:{...prev.loop,codeCaseSpecText:e.target.value}})));
  host.querySelector('[data-loop-use-physical]')?.addEventListener('click',()=>actions.updateBundleState?.(prev=>({...prev,loop:{...prev.loop,model:'FRAME_GEOMETRY'}})));
  host.querySelectorAll('[data-loop-field]').forEach(el=>el.addEventListener('change',()=>{
    const field=el.dataset.loopField,value=el.tagName==='SELECT'?el.value:el.value===''?null:Number(el.value);
    actions.updateBundleState?.(prev=>({...prev,loop:{...prev.loop,[field]:value,
      sectionRef:['nps','sch'].includes(field)?null:prev.loop.sectionRef,materialProps:['mat','temp','installTemp'].includes(field)?null:prev.loop.materialProps,
      materialLink:field==='mat'?null:prev.loop.materialLink}}));
  }));
}

function bindRackInputs(host, actions) {
  host.querySelectorAll('[data-rack-code-spec]').forEach(el=>el.addEventListener('change',()=>actions.updateBundleState?.(prev=>({...prev,rackRows:prev.rackRows.map(row=>String(row.id)===el.dataset.rackCodeSpec?{...row,codeCaseSpecText:el.value}:row)}))));
  host.querySelector('#rack_btn_add_row')?.addEventListener('click', () => {
    host.dataset.newSolverEditor = 'data-rack-row-id';
    actions.updateBundleState?.((prev) => ({ ...prev, rackRows: [...prev.rackRows, createRackRow({ units: prev.units })] }));
  });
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
        return { ...row, [field]: val, sectionRef:['nps','sch'].includes(field)?null:row.sectionRef,materialLink:field==='mat'?null:row.materialLink,materialProps:['mat','temp','installTemp'].includes(field)?null:row.materialProps };
      }),
    }));
  }));

}

function bindSimpInputs(host, actions) {
  host.querySelector('[data-simp-code-spec]')?.addEventListener('change',el=>actions.updateBundleState?.(prev=>({...prev,simpHeader:{...prev.simpHeader,codeCaseSpecText:el.target.value}})));
  host.querySelector('#simp_btn_add_seg')?.addEventListener('click', () => {
    host.dataset.newSolverEditor = 'data-simp-seg-id';
    actions.updateBundleState?.((prev) => ({ ...prev, simpSegments: [...prev.simpSegments, createSimpSegment('X', prev.units === 'SI' ? 3 : 10)] }));
  });
  host.querySelectorAll('[data-simp-field]').forEach((el) => el.addEventListener('change', () => {
    const field = el.dataset.simpField;
    const val = el.tagName === 'SELECT' ? el.value : (el.value===''?null:Number(el.value));
    actions.updateBundleState?.((prev) => {
      const next = { ...prev.simpHeader, [field]: val,sectionRef:['nps','sch'].includes(field)?null:prev.simpHeader.sectionRef,materialLink:field==='mat'?null:prev.simpHeader.materialLink,materialProps:['mat','temp','installTemp'].includes(field)?null:prev.simpHeader.materialProps };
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
      simpSegments: prev.simpSegments.map((seg) => seg.id === id ? { ...seg, [field]: val, ...(['nps','sch'].includes(field)?{sectionRef:null}:{}) } : seg),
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
  for(const btn of host.querySelectorAll('[data-rack-zoom],[data-canvas-reset]'))btn.addEventListener('click',()=>{
    const wrap=btn.closest('.bundle-canvas-wrap'),canvas=wrap?.querySelector('canvas');
    const action=btn.dataset.canvasReset?'reset':btn.dataset.rackZoom;
    const applied=canvas&&(action==='reset'?resetBundleCanvas(canvas.id):adjustRackPlanZoom(action,canvas.id));
    let status=wrap?.querySelector('[data-bundle-canvas-feedback]');
    if(!status&&wrap){status=document.createElement('span');status.dataset.bundleCanvasFeedback='true';status.setAttribute('role','status');wrap.querySelector('.bundle-canvas-bar')?.append(status);}
    if(status)status.textContent=applied?'Zoom '+Math.round(Number(canvas.dataset.viewScale)*100)+'% · Text '+Math.round(Number(canvas.dataset.viewFontScale)*100)+'%':'Drawing is loading or unavailable';
  });
  for (const frame of host.querySelectorAll('[data-formula-trace-frame]')) {
    for (const evt of ['selectstart', 'copy', 'cut']) frame.addEventListener(evt, (e) => e.preventDefault());
  }
}

function pushDiagnostic(bState, title, solved) {
  if (!solved || bState.activeSubTab === 'db' || bState.activeSubTab === 'config' || bState.activeSubTab === 'debug') return;
  const entry = { title, time: new Date().toLocaleTimeString(), payload: solved };
  bState.diagnosticsLog = [entry, ...bState.diagnosticsLog].slice(0, 10);
}
