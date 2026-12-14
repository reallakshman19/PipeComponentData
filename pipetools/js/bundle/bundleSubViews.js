import {loopDecision,renderDesignDecision} from '../common/designDecision.js';
import {staticMethodOptions,staticMethodLabel} from '../common/analysisMethodView.js';
import { SPL2_DB } from '../../../spl2-bundle/js/spl2/spl2_database.js';
import { materialList, sortedNpsList, unitLabels } from './bundleMath.js';
import { esc, fieldset, intFmt, kv, metrics, num, opts } from './bundleForm.js';
import { renderRackEditors } from './rackInputView.js';
import { renderSimpleLegEditor, simpleHeaderFields, simpleNodeFields } from './simpleInputView.js';
import { solverLink } from '../common/solverNavigation.js';
import { renderSolverDiagnostics } from '../common/solverDiagnostics.js';
import { bundleMaterialChoices, bundleScheduleChoices, fieldIssue } from './bundlePropertyOptions.js';

import {renderStructuredCodeInputs} from './basicCodeEditor.js';
function renderBasicCodeEditor(text,assessment,attr,label,surface='loop'){
 const ids=assessment?.inputs?.geometry?.segments?.map(s=>s.id).join(', ');
 return '<details '+(text?'open':'')+'><summary>'+esc(label)+'</summary><p class="muted">Native JSON: select nominal linear static or an explicit equation edition, codeProperties keyed by modeled member ID, cases and ranges. SI engineering inputs; case temperatures °F. Loop base gravity is zero unless specified; Bundle inherits line gravity, dry/fluid/insulation basis. No automatic allowable or compliance determination. '+(ids?'Modeled IDs: '+esc(ids):surface==='simplified'?'Use actual segment IDs; generated elbow IDs end in :ELBOW.':'Use S0, S1 etc. and E1–E4 for physical loop members; exact IDs depend on route and guides.')+'</p>'+renderStructuredCodeInputs(text)+'<textarea rows="8" '+attr+'>'+esc(text??'')+'</textarea><p class="muted">Leaving the field applies the specification; blank disables it.</p>'+(assessment?'<p>'+esc(assessment.status)+' · '+esc(assessment.methodId??'')+'</p>'+assessment.warnings.map(w=>'<p class="warn">'+esc(w)+'</p>').join('')+(assessment.result?renderNetworkCaseResults(assessment.result)+renderComponentCoverage(assessment.result.componentCoverage):''):'')+'</details>';
}

function renderComponentCoverage(rows){return rows?.length?'<div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Member</th><th>Family</th><th>Code applicability</th><th>Pressure design</th><th>Allowable source</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.id)+'</td><td>'+esc(r.family)+'</td><td>'+esc(r.equationApplicability)+'</td><td>'+esc(r.pressureApplicability)+'</td><td>'+(r.sourceRecorded?'Recorded':'Not supplied')+'</td></tr>').join('')+'</tbody></table></div>':'';}

export function renderLoopSubView(state, solved) {
  const u = unitLabels(state.units);
  const lp = state.loop;
  const ambientHint=lp.linkedLineId!=null||lp.materialLink?'Linked value unavailable':state.globals.ambientTemp==null?'Ambient unavailable':`Ambient ${state.globals.ambientTemp}`;
  const npsOpts = opts(sortedNpsList(state.pipeCatalogRows), lp.nps);
  const schedule = bundleScheduleChoices(lp,state.pipeCatalogRows);
  const material = bundleMaterialChoices(state,lp);
  const materialIssue = material.issues.find(issue=>issue.field==='mat')?.message;
  const legacy = lp.model === 'LEGACY_WORKBOOK';
  return `<div class="solver-split">
    <section class="bundle-card" id="solver-inputs" tabindex="-1">
      <div class="bundle-card-head"><h3>Loop inputs</h3></div>
      ${legacy ? '<div class="solver-notice solver-actions"><strong>Saved workbook study</strong><button type="button" data-loop-use-physical>Use physical route</button></div>' : ''}
      <fieldset class="loop-input-groups" ${legacy?'disabled':''}>
      ${fieldset('Shape and dimensions', `
        <label>Loop shape<select data-loop-field="shape">${opts(['U','L','Z'],lp.shape??'U',v=>v+'-shape')}</select></label>
        <label>Projected distance S (${esc(u.lenLg)})<input type="number" step="any" data-loop-field="s" id="loop_inp_s" value="${esc(lp.s)}"></label>
        <label>Loop leg (Y), ${esc(u.lenLg)}<input type="number" step="any" data-loop-field="h" id="loop_inp_h" value="${esc(lp.h)}"></label>
        ${(lp.shape ?? 'U') === 'U' ? `<label>Loop width W (${esc(u.lenLg)})<input type="number" step="any" data-loop-field="w" id="loop_inp_w" value="${esc(lp.w)}"></label>` : ''}
        ${legacy ? `<label>Workbook guide distance G (${esc(u.lenLg)})<input type="number" id="loop_inp_g" value="${esc(lp.g)}" readonly></label>` : ''}
        <label>End restraint<select data-loop-field="endRestraint">${opts(['ANCHOR','FREE'],lp.endRestraint??'ANCHOR',v=>v==='FREE'?'Free expansion':'Both ends anchored')}</select></label>`)}
      ${fieldset('Pipe and temperatures', `
        <label>Nominal pipe size<select data-loop-field="nps" id="loop_inp_nps">${npsOpts}</select></label>
        <label>Schedule<select data-loop-field="sch" id="loop_inp_sch" ${schedule.issue?'aria-invalid="true" aria-describedby="loop-schedule-issue"':''}>${schedule.html}</select>${fieldIssue('loop-schedule-issue',schedule.issue)}</label>
        <label>Material<select data-loop-field="mat" id="loop_inp_mat" ${materialIssue?'aria-invalid="true" aria-describedby="loop-material-issue"':''}>${material.options}</select>${fieldIssue('loop-material-issue',materialIssue)}</label>
        <label>Operating temperature (${esc(u.temp)})<input type="number" step="any" data-loop-field="temp" id="loop_inp_temp" value="${esc(lp.temp)}"></label>
        <label>Installation temperature (${esc(u.temp)})<input type="number" step="any" data-loop-field="installTemp" id="loop-install-temperature" value="${esc(lp.installTemp)}" placeholder="${esc(ambientHint)}"></label>
        <label>Allowable stress (${esc(u.stress)})<input type="number" step="any" data-loop-field="stress" id="loop_inp_stress" value="${esc(lp.stress)}" placeholder="Unassessed if blank"></label>`)}
      <details class="solver-disclosure" data-n3-section="loop-restraints"><summary>Guides, elbows and solver method</summary>
        <div class="bundle-form-grid">
          <label>Left guide offset (${esc(u.lenLg)})<input type="number" step="any" data-loop-field="guideLeft" id="loop-guide-left" value="${esc(lp.guideLeft)}" placeholder="No guide"></label>
          <label>Right guide offset (${esc(u.lenLg)})<input type="number" step="any" data-loop-field="guideRight" id="loop-guide-right" value="${esc(lp.guideRight)}" placeholder="No guide"></label>
          <label>Left run to corner, U/Z (${esc(u.lenLg)})<input type="number" step="any" data-loop-field="leftRun" value="${esc(lp.leftRun)}" placeholder="Centered if blank"></label>
          <label>Elbow centerline radius (${esc(u.lenSm)})<input type="number" step="any" data-loop-field="elbowRadius" value="${esc(lp.elbowRadius)}" placeholder="Nominal corners if blank"></label>
          <label>Elbow factors<select data-loop-field="bendFactorMethod">${opts(['NOMINAL','B31J2017_UNFLANGED_90'],lp.bendFactorMethod??'NOMINAL',v=>v==='NOMINAL'?'Nominal section only':'B31J-2017 unflanged 90°')}</select></label>
          <label>Static method<select data-loop-field="staticAnalysisMethod">${staticMethodOptions(lp.staticAnalysisMethod,state.advancedMethods)}</select></label>
        </div>
      </details>
      </fieldset>
    </section>
    <div class="solver-stack">
      <section class="bundle-card solver-result" id="solver-results" tabindex="-1">
        <div class="bundle-card-head"><h3>${legacy?'Archived worksheet result':'Loop results'}</h3><span class="bundle-status-pill ${solved.valid && solved.status === 'PASS' ? 'pass' : !solved.valid || solved.status === 'FAIL' ? 'fail' : ''}" id="loop_out_status" role="status">${esc(solved.valid ? solved.status : legacy ? 'NOT APPLICABLE' : 'INPUTS NEEDED')}</span></div>
        <p class="solver-result-basis">${solved.physical?'Physical '+esc(solved.shape??'')+(solved.stressBasis?' · '+esc(solved.stressBasis):''):'Four-elbow U worksheet'}</p>
        ${solved.valid ? `<p class="solver-result-basis">Method used · ${esc(staticMethodLabel(solved.methodId))} · Stress ${solved.utilization==null?'unassessed':'assessed'}</p>${metrics([[`Screening stress (${u.stress})`, num(solved.saDisplay, 1), 'loop_out_stress_a'], [`Thermal growth (${u.lenSm})`, num(solved.netExpDisplay, 2), 'loop_out_ds'], [`Peak axial force (${u.force})`, intFmt(solved.fxDisplay), 'loop_out_fx']])}` : ''}
        ${renderSolverDiagnostics(solved,{targets:legacy?{}:{s:'loop_inp_s',h:'loop_inp_h',w:'loop_inp_w',sch:'loop_inp_sch',mat:'loop_inp_mat',temp:'loop_inp_temp',installTemp:'loop-install-temperature',guideLeft:'loop-guide-left',guideRight:'loop-guide-right'}})}
        ${solved.valid ? `<details class="solver-disclosure" data-n3-section="loop-decision"><summary>Governing case and engineering decision</summary>${renderDesignDecision(loopDecision(solved),{loop:true,stressUnit:u.stress,forceUnit:u.force})}</details>` : ''}
      </section>
      <section class="bundle-canvas-wrap" id="solver-drawing" tabindex="-1">
        <div class="bundle-canvas-bar"><h3>Loop plan</h3><div class="source-svg-tools"><button class="detail-icon-btn" type="button" data-rack-zoom="zoom-out" title="Zoom out" aria-label="Zoom out">−</button><button class="detail-icon-btn" type="button" data-rack-zoom="zoom-in" title="Zoom in" aria-label="Zoom in">+</button><button class="detail-icon-btn" type="button" data-rack-zoom="font-out" title="Decrease text size" aria-label="Decrease text size">F−</button><button class="detail-icon-btn" type="button" data-rack-zoom="font-in" title="Increase text size" aria-label="Increase text size">F+</button><button class="detail-icon-btn" type="button" data-canvas-reset="canvas-loop">Reset view</button></div></div>
        <canvas id="canvas-loop" aria-label="Plan of the expansion loop, dimensions in ${esc(u.lenLg)}"></canvas>
      </section>
    </div>
  </div>
  <section class="bundle-card">
    <div class="bundle-card-head"><h3>Engineering detail</h3></div>
    ${solved.valid ? `<details class="solver-disclosure" data-n3-section="loop-result-details"><summary>Section properties and reactions</summary><div class="bundle-kv-cols">
      <div>${kv(`Young's Modulus Ec (${u.mod})`, num(solved.ecDisplay, 2), 'loop_out_ec')}${kv(`Expansion (${u.exp})`, num(solved.expDisplay, 3), 'loop_out_exp')}${kv(`Pipe OD (${u.lenSm})`, num(solved.odDisplay, 2), 'loop_out_d')}${kv(`Wall Thickness (${u.lenSm})`, num(solved.wallDisplay, 2), 'loop_out_t')}${kv(`Moment of Inertia (${u.inertia})`, intFmt(solved.inertiaDisplay), 'loop_out_i')}${kv('In-Plane SIF (β)', num(solved.beta, 2), 'loop_out_beta')}${kv(`Total Loop Length (${u.lenLg})`, num(solved.totalLengthDisplay, 2), 'loop_out_l')}</div>
      <div>${kv(`Hot Anchor Force (${u.force})`, intFmt(solved.fhotDisplay), 'loop_out_fhot')}${kv(`Guide Force Fz (${u.force})`, intFmt(solved.fzDisplay), 'loop_out_fz')}${kv(`Stress @ Elbow B (${u.stress})`, num(solved.sbDisplay, 1), 'loop_out_stress_b')}</div>
    </div>${solved.physical?renderLoopPhysicalDetails(solved,u):''}</details>` : ''}
    ${solved.physical&&solved.empiricalComparison?`<details class="solver-disclosure"><summary>Archived worksheet comparison</summary>${metrics([['Worksheet stress',`${num(solved.empiricalComparison.stressDisplay,2)} ${u.stress}`],['Worksheet anchor force',`${num(solved.empiricalComparison.forceDisplay,2)} ${u.force}`],['Worksheet guide G',`${num(solved.empiricalComparison.guideDisplay,2)} ${u.lenLg}`]])}<p class="muted">Kellogg U-loop basis with an assumed elbow radius of 1.5 pipe outside diameters.</p></details>`:''}
    ${legacy?'':renderBasicCodeEditor(lp.codeCaseSpecText,solved.codeAssessment,'data-loop-code-spec','Code equation assessment — physical loop')}
  </section>`;
}

function renderLoopPhysicalDetails(solved,u){
 const vec=a=>a?.map(v=>num(v,3)).join(' / ')??'Unavailable';
 return '<div class="bundle-kv-cols"><div>'+kv('Actual method',solved.methodId)+kv('Physical elbows',solved.elbowCount)+kv('Peak nominal stress ('+u.stress+')',num(solved.nominalStressDisplay,2))+kv('Elbow flexibility k',num(solved.bendFactors?.flexibilityInPlane,3))+kv('Elbow SIF i in / out',solved.bendFactors?num(solved.bendFactors.sifInPlane,3)+' / '+num(solved.bendFactors.sifOutOfPlane,3):'Not applied')+kv('Utilization',num(solved.utilization,4))+kv('End displacement XYZ ('+u.lenSm+')',vec(solved.endDisplacement))+'</div><div>'+solved.anchorReactions.map(n=>kv(n.nodeId+' force XYZ ('+u.force+')',vec(n.force))+kv(n.nodeId+' moment XYZ ('+u.moment+')',vec(n.moment))).join('')+'</div></div>';
}

export function renderRackSubView(state, solved) {
  const u = unitLabels(state.units);

  const outRows = solved.rows.map((out, idx) => `<tr>
    <td class="sticky-col">${idx + 1}</td><td>${intFmt(out.deadBent)}</td><td>${intFmt(out.opBent)}</td>
    <td>${intFmt(out.hydroBent)}</td><td>${intFmt(out.fricBent)}</td><td>${intFmt(out.fricAnch)}</td>
    <td>${intFmt(out.windBent)}</td><td>${num(out.thermalDisp, 2)}</td><td>${intFmt(out.force)}</td>
    <td>${num(out.stress, 1)}</td><td>${num(out.freq, 2)}</td>
    <td><span class="bundle-status-pill ${out.status === 'PASS' ? 'pass' : 'fail'}">${esc(out.status)}</span></td>
  </tr>`).join('');

  return `<div class="solver-split">
    <section class="bundle-card" id="solver-inputs" tabindex="-1">
      <div class="bundle-card-head"><h3>Rack lines</h3><button class="solver-primary" type="button" id="rack_btn_add_row">Add line</button></div>
      ${state.rackRows.length ? renderRackEditors(state, solved, u) : '<p>Add a line or copy one from Section Designer to begin.</p>'}
      <details class="solver-disclosure" data-n3-section="rack-defaults"><summary>Rack defaults and screening limits</summary>
        <div class="bundle-form-grid"><label>Required section clearance (mm)<input type="number" step="any" data-bundle-global="rackClearanceMm" value="${esc(state.globals.rackClearanceMm)}"></label><label>Fallback metal density (kg/m³)<input type="number" step="any" data-bundle-global="rackPipeDensityKgM3" value="${esc(state.globals.rackPipeDensityKgM3)}"></label><label>Rack allowable stress (psi)<input type="number" step="any" data-bundle-global="rackAllowableStressPsi" value="${esc(state.globals.rackAllowableStressPsi)}"></label><label>Minimum estimated frequency (Hz)<input type="number" step="any" data-bundle-global="rackMinFrequencyHz" value="${esc(state.globals.rackMinFrequencyHz)}"></label></div>
      </details>
    </section>
    <div class="solver-stack">
      <section class="bundle-card solver-result" id="solver-results" tabindex="-1">
        <div class="bundle-card-head"><h3>Rack screening results</h3><span class="bundle-status-pill ${solved.globalStatus === 'PASS' ? 'pass' : solved.globalStatus === 'FAIL' ? 'fail' : ''}" id="rack_out_status" role="status">${esc(solved.globalStatus)}</span></div>
        ${solved.rows.map((result, index) => `<article class="solver-result-line"><div><strong>Line ${index + 1}</strong><span>${esc(result.status)}</span></div>${metrics([['Thermal stress', `${num(result.stress, 1)} ${u.stress}`], ['Operating load / bent', `${intFmt(result.opBent)} ${u.force}`], ['Frequency estimate', `${num(result.freq)} Hz`]])}</article>`).join('')}
        <details class="solver-disclosure" data-n3-section="rack-screening-table"><summary>All estimated loads and stresses</summary>
          <p class="muted">Bent loads use straight spans. Friction, wind and frequency are screening estimates.</p>
          <div class="bundle-table-scroll" tabindex="0" aria-label="Estimated loads by line"><table class="bundle-table"><thead><tr><th class="sticky-col">Line</th><th>Dead (${esc(u.force)})</th><th>Op (${esc(u.force)})</th><th>Hydro (${esc(u.force)})</th><th>Fric/Bent (${esc(u.force)})</th><th>Fric/Anch (${esc(u.force)})</th><th>Wind (${esc(u.force)})</th><th>Δs (${esc(u.lenSm)})</th><th>Force (${esc(u.force)})</th><th>Stress (${esc(u.stress)})</th><th>Freq (Hz)</th><th>Status</th></tr></thead><tbody>${outRows}</tbody></table></div>
        </details>
        ${solverLink('rack-support-schedules', 'View support schedules')}
      </section>
      <div id="solver-drawing" class="bundle-rack-canvases" tabindex="-1">
        <section class="bundle-canvas-wrap"><div class="bundle-canvas-bar"><h3>Rack cross-section</h3><div class="source-svg-tools"><button class="detail-icon-btn" type="button" data-rack-zoom="zoom-out" title="Zoom out" aria-label="Zoom out">−</button><button class="detail-icon-btn" type="button" data-rack-zoom="zoom-in" title="Zoom in" aria-label="Zoom in">+</button><button class="detail-icon-btn" type="button" data-rack-zoom="font-out" title="Decrease text size" aria-label="Decrease text size">F−</button><button class="detail-icon-btn" type="button" data-rack-zoom="font-in" title="Increase text size" aria-label="Increase text size">F+</button><button class="detail-icon-btn" type="button" data-canvas-reset="canvas-rack-section">Reset view</button></div></div><canvas id="canvas-rack-section" aria-label="Pipe arrangement in rack cross-section"></canvas></section>
        <section class="bundle-canvas-wrap"><div class="bundle-canvas-bar"><h3>Loop plan</h3><div class="source-svg-tools"><button class="detail-icon-btn" type="button" data-rack-zoom="zoom-out" aria-label="Zoom out">−</button><button class="detail-icon-btn" type="button" data-rack-zoom="zoom-in" aria-label="Zoom in">+</button><button class="detail-icon-btn" type="button" data-rack-zoom="font-out" aria-label="Decrease drawing text size">F−</button><button class="detail-icon-btn" type="button" data-rack-zoom="font-in" aria-label="Increase drawing text size">F+</button><button class="detail-icon-btn" type="button" data-rack-zoom="reset">Reset view</button></div></div><canvas id="canvas-rack-plan" aria-label="Plan view of the rack and expansion loops"></canvas></section>
      </div>
    </div>
  </div>
  <section class="bundle-card">
    <div class="bundle-card-head"><h3>Support schedules and load cases</h3></div>
    <details class="solver-disclosure" id="rack-support-schedules" tabindex="-1" data-n3-section="rack-support-schedules"><summary>Gravity and thermal support reactions</summary>${renderBundleLoadLedger(solved,u,state.units==='SI')}</details>
    ${state.rackRows.map(row=>renderBasicCodeEditor(row.codeCaseSpecText,solved.rows.find(r=>r.id===row.id)?.codeAssessment,'data-rack-code-spec="'+esc(row.id)+'"','Native load cases / code assessment — line '+row.id)).join('')}
  </section>`;
}

function renderBundleLoadLedger(solved,u,isSI){
 const f=n=>n==null?null:isSI?n:n/4.4482216152605,mm=n=>n==null?null:isSI?n/1000:n/304.8,m=n=>n==null?null:isSI?n/1000:n/(4.4482216152605*304.8),vec=(v,fn)=>v?.map(x=>num(fn(x),2)).join(' / ')??'Unavailable';
 return renderCombinedCases(solved,f,m,vec)+renderDevelopedGravity(solved,u,isSI)+ '<p>Section envelope width: '+(solved.clearance?num(solved.clearance.widthMm,1)+' mm; required gap '+num(solved.clearance.gapMm,1)+' mm (straight cross-section only)':'Unavailable')+'</p><h4>Concurrent straight-span gravity estimates by common longitudinal station</h4><p class="muted">'+(solved.stationCoverageComplete?'All rows included.':'Partial coverage: each load column shows known contributions only.')+' Separate DEAD / OPERATING / HYDRO cases; negative vertical pipe-on-support force.</p><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Station ('+u.lenLg+')</th><th>Dead ('+u.force+')</th><th>Operating</th><th>Hydro</th><th>Lines</th></tr></thead><tbody>'+solved.stationLoads.map(r=>'<tr><td>'+num(mm(r.stationMm),3)+'</td><td>'+num(f(r.deadN),2)+'</td><td>'+num(f(r.operatingN),2)+'</td><td>'+num(f(r.hydroN),2)+'</td><td>'+r.lineIds.length+'</td></tr>').join('')+'</tbody></table></div><h4>Signed thermal pipe-on-support reactions — separate from gravity</h4><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Line / support</th><th>Station ('+u.lenLg+')</th><th>Force XYZ ('+u.force+')</th><th>Moment XYZ ('+u.moment+')</th></tr></thead><tbody>'+solved.thermalLoads.map(r=>'<tr><td>'+esc(r.lineId)+' / '+esc(r.nodeId)+'</td><td>'+num(mm(r.stationMm),3)+'</td><td>'+vec(r.forceN,f)+'</td><td>'+vec(r.momentNmm,m)+'</td></tr>').join('')+'</tbody></table></div>'+solved.rows.map(r=>'<p class="muted">Line '+esc(r.id)+' · '+esc(r.massBasis??'missing mass')+' · '+esc(staticMethodLabel(r.methodId))+' · Guide offsets L / R ('+esc(u.lenLg)+'): '+num(r.guideLeft,2)+' / '+num(r.guideRight,2)+'</p>'+renderSolverDiagnostics({errors:r.errors,warnings:r.warnings},{scope:'rack-'+r.id})).join('');
}

function renderCombinedCases(solved,f,m,vec){
 const lines=solved.rows.filter(r=>r.combined);
 if(!lines.length)return '';
 return '<h4>Concurrent native load cases — actual pipe-on-support wrenches</h4><p class="muted">Operating = thermal + gravity + entered pressure basis. Sustained = mechanical loads at operating-temperature stiffness. Separate bent estimates remain screening only.</p>'+lines.map(r=>{
  const c=r.combined,rows=c.result?.results?.reactionSchedule??[];
  return '<p>Line '+esc(r.id)+' · '+esc(c.status)+' · '+esc((c.warnings??[]).join('; '))+'</p>'+ (rows.length?'<div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Case</th><th>Support</th><th>Force XYZ</th><th>Moment XYZ</th></tr></thead><tbody>'+rows.map(x=>'<tr><td>'+esc(x.caseId)+'</td><td>'+esc(x.nodeId)+'</td><td>'+vec(x.forceN,f)+'</td><td>'+vec(x.momentNmm,m)+'</td></tr>').join('')+'</tbody></table></div>':'');
 }).join('');
}
function renderDevelopedGravity(solved,u,isSI){
 const f=v=>v==null?null:isSI?v:v/4.4482216152605,m=v=>isSI?v/1000:v/(4.4482216152605*304.8),len=v=>isSI?v:v/.3048,vec=(v,fn)=>v?.map(x=>num(fn(x),2)).join(' / ')??'Unavailable';
 return '<h4>Developed-length gravity — separate physical load cases</h4><p class="muted">Uniform pipe-equivalent mass, actual anchors and guides; not common-bent allocation. '+(solved.developedGravityComplete?'All lines calculated.':'Partial or unavailable reactions on one or more lines.')+'</p><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Line</th><th>Developed ('+u.lenLg+')</th><th>Case</th><th>Mass (kg)</th><th>Weight ('+u.force+')</th><th>Support</th><th>Pipe-on-support XYZ ('+u.force+')</th><th>Moment XYZ ('+u.moment+')</th></tr></thead><tbody>'+solved.rows.flatMap(r=>(r.gravity?.cases??[]).flatMap(c=>(c.reactions??[null]).map(q=>'<tr><td>'+esc(r.id)+'</td><td>'+num(len(r.gravity.lengthM),3)+'</td><td>'+esc(c.name)+'</td><td>'+num(c.massKg,2)+'</td><td>'+num(f(c.weightN),2)+'</td><td>'+esc(q?.nodeId??'Unavailable')+'</td><td>'+vec(q?.forceN,f)+'</td><td>'+vec(q?.momentNmm,m)+'</td></tr>'))).join('')+'</tbody></table></div>';
}

import {renderNetworkCaseResults} from '../network3d/analysisInputs.js';

export function renderSimpSubView(state, solved) {
  const u = unitLabels(state.units);
  const h = state.simpHeader;
  const schedule=bundleScheduleChoices(h,state.pipeCatalogRows), material=bundleMaterialChoices(state,h,h.thermalMode!=='MECHANICAL_ONLY');
  const materialIssue=material.issues.find(issue=>issue.field==='mat')?.message;
  const supports = ['ANCHOR','FREE','PIN','VERTICAL','GUIDE_X','GUIDE_Y','GUIDE_Z','STOP_X','STOP_Y','STOP_Z'];
  const status = solved.pending ? 'CALCULATING' : solved.valid ? solved.status : solved.executionError ? 'UNAVAILABLE' : 'INVALID';
  const legResults=solved.rows??[];
  const assessment=legResults.some(row=>row.status==='FAIL')?'exceeds allowable'
    :legResults.length&&legResults.every(row=>row.status==='PASS')?'within allowable':'unassessed';
  const tone = solved.valid && solved.pass ? 'pass' : ['INVALID', 'SCREEN EXCEEDS LIMIT', 'UNAVAILABLE'].includes(status) ? 'fail' : '';
  const legs = state.simpSegments.map((seg, index) => renderSimpleLegEditor(seg, h, state.pipeCatalogRows, u.lenLg, solved.rows?.[index], u, index, state.simpSegments.length));
  return `<div class="solver-split">
    <section class="bundle-card" id="solver-inputs" tabindex="-1">
      <div class="bundle-card-head"><h3>Route legs</h3><button class="solver-primary" type="button" id="simp_btn_add_seg">Add leg</button></div>
      <details class="solver-disclosure" data-n3-section="simple-pipe-defaults"><summary>Route settings · NPS ${esc(h.nps || '—')} · Sch ${esc(h.sch || '—')}</summary>
        ${fieldset('Pipe and thermal inputs', `
          <label>Nominal pipe size<select data-simp-field="nps" id="simp_inp_nps">${opts(sortedNpsList(state.pipeCatalogRows), h.nps)}</select></label>
          <label>Schedule<select data-simp-field="sch" id="simp_inp_sch" ${schedule.issue?'aria-invalid="true" aria-describedby="simp-schedule-issue"':''}>${schedule.html}</select>${fieldIssue('simp-schedule-issue',schedule.issue)}</label>
          <label>Material<select data-simp-field="mat" id="simp_inp_mat" ${materialIssue?'aria-invalid="true" aria-describedby="simp-material-issue"':''}>${material.options}</select>${fieldIssue('simp-material-issue',materialIssue)}</label>
          <label>Operating temperature (${esc(u.temp)})<input type="number" step="any" data-simp-field="temp" id="simp_inp_temp" value="${esc(h.temp)}"></label>
          <label>Installation temperature (${esc(u.temp)})<input type="number" step="any" data-simp-field="installTemp" id="simp-install-temperature" value="${esc(h.installTemp)}" placeholder="${esc(h.materialLink ? 'From linked material basis' : `Ambient ${state.globals.ambientTemp ?? 'unavailable'}`)}"></label>
          <label>Allowable stress (${esc(u.stress)})<input type="number" step="any" data-simp-field="sa" id="simp_inp_sa" value="${esc(h.sa)}" placeholder="Unassessed if blank"></label>`)}
        <div class="bundle-form-grid" id="simple-end-conditions" tabindex="-1">
          <label>Start restraint<select data-simp-field="startRestraint">${opts(supports,h.startRestraint??'ANCHOR')}</select></label>
          <label>Terminal restraint<select data-simp-field="endRestraint">${opts(supports,h.endRestraint??'ANCHOR')}</select></label>
        </div>
        <details class="solver-disclosure" data-n3-section="simple-loads" id="simple-terminal-loads" tabindex="-1"><summary>Loads, mass and equipment movement</summary>${simpleHeaderFields(h)}${simpleNodeFields(h,'start')}${simpleNodeFields(h,'end')}</details>
        <label>Static method<select data-simp-field="staticAnalysisMethod">${staticMethodOptions(h.staticAnalysisMethod,state.advancedMethods)}</select></label>
      </details>
      ${legs.join('') || '<p>Add a leg with a direction and length to start the route.</p>'}
    </section>
    <div class="solver-stack">
      <section class="bundle-card solver-result" id="solver-results" tabindex="-1">
        <div class="bundle-card-head"><h3>Route screening results</h3><span class="bundle-status-pill ${tone}" id="simp_out_status" role="status">${esc(status)}</span></div>
        ${solved.valid?`<p class="solver-result-basis">Connected Frame · Method used · ${esc(staticMethodLabel(solved.methodId))} · Stress ${assessment}</p>`:''}
        ${solved.valid ? `${metrics([[`Max stress (${u.stress})`, num(solved.maxStressDisplay, 1), 'simp_out_max_se'], [`Max force (${u.force})`, intFmt(solved.maxForceDisplay), 'simp_out_max_fr']])}<p>Actual end displacement X / Y / Z (${esc(u.lenSm)}) · ${solved.actualEndDisplacement?.map(v=>num(v,3)).join(' / ')??'—'}</p>` : solved.pending ? `<p>${esc(solved.error)}</p>` : ''}
        ${renderSolverDiagnostics({errors:solved.pending||solved.valid?[]:solved.errors??[solved.error],warnings:solved.warnings},{targets:{mat:'simp_inp_mat',sch:'simp_inp_sch',temp:'simp_inp_temp',installTemp:'simp-install-temperature'}})}
        ${solved.executionError ? solverLink('solver-execution', 'Open run settings to retry') : ''}
      </section>
      <section class="bundle-canvas-wrap" id="solver-drawing" tabindex="-1"><div class="bundle-canvas-bar"><h3>Isometric route</h3><div class="source-svg-tools"><button class="detail-icon-btn" type="button" data-rack-zoom="zoom-out" title="Zoom out" aria-label="Zoom out">−</button><button class="detail-icon-btn" type="button" data-rack-zoom="zoom-in" title="Zoom in" aria-label="Zoom in">+</button><button class="detail-icon-btn" type="button" data-rack-zoom="font-out" title="Decrease text size" aria-label="Decrease text size">F−</button><button class="detail-icon-btn" type="button" data-rack-zoom="font-in" title="Increase text size" aria-label="Increase text size">F+</button><button class="detail-icon-btn" type="button" data-canvas-reset="canvas-simp-3d">Reset view</button></div></div><canvas id="canvas-simp-3d" aria-label="Isometric view of connected route"></canvas></section>
    </div>
  </div>
  <section class="bundle-card"><div class="bundle-card-head"><h3>Engineering detail</h3></div>
    ${solved.valid ? `<details class="solver-disclosure" data-n3-section="simple-details"><summary>Section basis and free thermal growth</summary><p>${esc(solved.sectionBasis)} ${esc(solved.sourceId??'')}</p><div>${kv(`System OD (${u.lenSm})`, num(solved.odDisplay, 2), 'simp_out_d')}${kv(`System I (${u.inertia})`, intFmt(solved.inertiaDisplay), 'simp_out_i')}${kv(`Free thermal Δx (${u.lenSm})`, num(solved.dxDisplay, 2), 'simp_out_dx')}${kv(`Free thermal Δy (${u.lenSm})`, num(solved.dyDisplay, 2), 'simp_out_dy')}${kv(`Free thermal Δz (${u.lenSm})`, num(solved.dzDisplay, 2), 'simp_out_dz')}${kv('Flexibility metric (U)', num(solved.flexU, 1), 'simp_out_u')}</div></details>` : ''}
    ${renderBasicCodeEditor(h.codeCaseSpecText,solved.codeAssessment,'data-simp-code-spec','Code equation assessment — Simplified 3D','simplified')}
  </section>`;
}

export function renderDbSubView(state) {
  const active = state.dbSubTab || 'db-sch';
  let tableHtml = '';
  if (active === 'db-sch') {
    const schedules = ['10S', 'STD', '40.0', 'XS', '80.0', '160.0', 'XXS'];
    const rows = sortedNpsList(state.pipeCatalogRows).slice(0, 32).map((nps) => {
      const entry = SPL2_DB.pipe_schedules[nps];
      return `<tr><td class="sticky-col">${esc(nps)}</td><td>${num(entry.od_in, 2)}</td>${schedules.map((s) => `<td>${entry.schedules?.[s] != null ? num(entry.schedules[s], 2) : '—'}</td>`).join('')}</tr>`;
    }).join('');
    tableHtml = `<table class="bundle-table"><thead><tr><th class="sticky-col">NPS</th><th>OD (mm)</th>${schedules.map((s) => `<th>${esc(s)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
  } else if (active === 'db-exp') {
    const mats = Object.keys(SPL2_DB.expansion.values);
    const rows = SPL2_DB.expansion.temperatures.map((t, i) => `<tr><td class="sticky-col">${t} °F</td>${mats.map((m) => `<td>${SPL2_DB.expansion.values[m][i] ?? '—'}</td>`).join('')}</tr>`).join('');
    tableHtml = `<table class="bundle-table"><thead><tr><th class="sticky-col">Temp</th>${mats.map((m) => `<th>${esc(m.slice(0, 18))}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
  } else {
    const temps = SPL2_DB.modulus.temperatures;
    const rows = materialList().map((m) => `<tr><td class="sticky-col">${esc(m.slice(0, 28))}</td>${temps.map((_, i) => `<td>${SPL2_DB.modulus.values[m][i] ?? '—'}</td>`).join('')}</tr>`).join('');
    tableHtml = `<table class="bundle-table"><thead><tr><th class="sticky-col">Material</th>${temps.map((t) => `<th>${t} °F</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`;
  }
  return `<section class="bundle-card">
    <div class="bundle-card-head"><h4>SPL2 Reference Database</h4>
      <div class="bundle-subtabs">
        <button class="seg-btn ${active === 'db-sch' ? 'active' : ''}" type="button" data-bundle-db="db-sch">Pipe Schedules</button>
        <button class="seg-btn ${active === 'db-exp' ? 'active' : ''}" type="button" data-bundle-db="db-exp">Thermal Expansion</button>
        <button class="seg-btn ${active === 'db-mod' ? 'active' : ''}" type="button" data-bundle-db="db-mod">Modulus of Elasticity</button>
      </div>
    </div>
    <div class="bundle-table-scroll">${tableHtml}</div>
  </section>`;
}

export function renderConfigSubView(state) {
  const u = unitLabels(state.units);
  const g = state.globals;
  return `<section class="bundle-card">
    <div class="bundle-card-head"><h4>Global Constants & Configuration</h4></div>
    <div class="bundle-form-grid">
      <label>Unit System<select id="global_inp_units" data-bundle-unit-select="true"><option value="SI" ${state.units === 'SI' ? 'selected' : ''}>SI Metric</option><option value="Imperial" ${state.units === 'Imperial' ? 'selected' : ''}>Imperial</option></select></label>
      <label>Insulation Density (${esc(u.dens)})<input type="number" step="any" data-bundle-global="insulationDensity" id="global_inp_ins_dens" value="${esc(g.insulationDensity)}"></label>
      <label>Ambient Temp (${esc(u.temp)})<input type="number" step="any" data-bundle-global="ambientTemp" id="global_inp_amb_temp" value="${esc(g.ambientTemp)}"></label>
      <label>Friction Factor (μ)<input type="number" step="0.05" data-bundle-global="frictionFactor" id="global_inp_fric" value="${esc(g.frictionFactor)}"></label>
      <label>Wind Force (${esc(u.wind)})<input type="number" step="any" data-bundle-global="windForce" id="global_inp_wind" value="${esc(g.windForce)}"></label>
      <label>Natural Frequency Factor C<input type="number" step="0.05" data-bundle-global="freqFactorC" id="global_inp_freq_c" value="${esc(g.freqFactorC)}"></label>
    </div>
  </section>`;
}

export function renderDebugSubView(state) {
  const entries = state.diagnosticsLog.length
    ? state.diagnosticsLog.map((item) => `<article class="bundle-diag-entry"><div class="bundle-card-head"><strong>${esc(item.title)}</strong><span>${esc(item.time)}</span></div><pre>${esc(JSON.stringify(item.payload, null, 2))}</pre></article>`).join('')
    : '<p class="muted">Run any Loop, Pipe Rack, or Simplified calculation to capture trace telemetry.</p>';
  return `<section class="bundle-card">
    <div class="bundle-card-head"><h4>Calculation Diagnostics & Native State</h4><button class="detail-icon-btn" type="button" data-bundle-clear-diag="true">Clear Log</button></div>
    <div class="bundle-diag-list">${entries}</div>
  </section>`;
}
