import {loopDecision,renderDesignDecision} from '../common/designDecision.js';
import {staticMethodOptions,staticMethodDescription} from '../common/analysisMethodView.js';
import { SPL2_DB } from '../../../spl2-bundle/js/spl2/spl2_database.js';
import { materialList, scheduleListForNps, sortedNpsList, unitLabels } from './bundleMath.js';

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const num = (v, digits = 2) => v!=null&&v!==''&&Number.isFinite(Number(v)) ? Number(v).toFixed(digits) : '—';
const intFmt = (v) => v!=null&&v!==''&&Number.isFinite(Number(v)) ? Math.round(Number(v)).toLocaleString() : '—';
const kv = (label, value, id = '') => `<div class="bundle-kv-row"><span>${esc(label)}</span><strong${id ? ` id="${esc(id)}"` : ''}>${esc(value)}</strong></div>`;
const opts = (list, sel, labelFn = (x) => x) => [...new Set([...list,...(sel!=null&&sel!==''?[sel]:[])])].map((v) => `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(labelFn(v))}</option>`).join('');
const scheduleOptions=(nps,sch,rows)=>opts(['',...scheduleListForNps(nps,rows)],sch??'',v=>v===''?'Select schedule / unknown':v);

import {renderStructuredCodeInputs} from './basicCodeEditor.js';
function renderBasicCodeEditor(text,assessment,attr,label,surface='loop'){
 const ids=assessment?.inputs?.geometry?.segments?.map(s=>s.id).join(', ');
 return '<details '+(text?'open':'')+'><summary>'+esc(label)+'</summary><p class="muted">Native JSON: select nominal linear static or an explicit equation edition, codeProperties keyed by modeled member ID, cases and ranges. SI engineering inputs; case temperatures °F. Loop base gravity is zero unless specified; Bundle inherits line gravity, dry/fluid/insulation basis. No automatic allowable or compliance determination. '+(ids?'Modeled IDs: '+esc(ids):surface==='simplified'?'Use actual segment IDs; generated elbow IDs end in :ELBOW.':'Use S0, S1 etc. and E1–E4 for physical loop members; exact IDs depend on route and guides.')+'</p>'+renderStructuredCodeInputs(text)+'<textarea rows="8" '+attr+'>'+esc(text??'')+'</textarea><p class="muted">Leaving the field applies the specification; blank disables it.</p>'+(assessment?'<p>'+esc(assessment.status)+' · '+esc(assessment.methodId??'')+'</p>'+assessment.warnings.map(w=>'<p class="warn">'+esc(w)+'</p>').join('')+(assessment.result?renderNetworkCaseResults(assessment.result)+renderComponentCoverage(assessment.result.componentCoverage):''):'')+'</details>';
}

function renderComponentCoverage(rows){return rows?.length?'<div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Member</th><th>Family</th><th>Code applicability</th><th>Pressure design</th><th>Allowable source</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.id)+'</td><td>'+esc(r.family)+'</td><td>'+esc(r.equationApplicability)+'</td><td>'+esc(r.pressureApplicability)+'</td><td>'+(r.sourceRecorded?'Recorded':'Not supplied')+'</td></tr>').join('')+'</tbody></table></div>':'';}

export function renderLoopSubView(state, solved) {
  const u = unitLabels(state.units);
  const lp = state.loop;
  const npsOpts = opts(sortedNpsList(state.pipeCatalogRows), lp.nps);
  const schOpts = scheduleOptions(lp.nps,lp.sch,state.pipeCatalogRows);
  const matOpts = opts([...new Set([...materialList(),lp.mat])], lp.mat, (m) => m.slice(0, 32));
  return `<div class="bundle-grid-2">
    <section class="bundle-card">
      <div class="bundle-card-head"><h4>Loop Inputs</h4><button class="primary" type="button" id="loop_btn_run">Calculate Loop</button></div>
      <div class="bundle-form-grid">
        <label>Plan geometry<select data-loop-field="shape">${opts(['U','L','Z'],lp.shape??'U',v=>v+'-shape')}</select></label><label>Calculation model<select data-loop-field="model">${opts(['FRAME_GEOMETRY','LEGACY_WORKBOOK'],lp.model??'FRAME_GEOMETRY')}</select></label><label>Static method (physical loop)<select data-loop-field="staticAnalysisMethod">${staticMethodOptions(lp.staticAnalysisMethod)}</select></label><span class="muted">${staticMethodDescription(lp.staticAnalysisMethod)}</span>
        <label>Temperature (${esc(u.temp)})<input type="number" step="any" data-loop-field="temp" id="loop_inp_temp" value="${esc(lp.temp)}"></label>
        <label>Install temperature (${esc(u.temp)})<input type="number" step="any" data-loop-field="installTemp" value="${esc(lp.installTemp??state.globals.ambientTemp)}"></label><label>NPS (${esc(u.lenSm)})<select data-loop-field="nps" id="loop_inp_nps">${npsOpts}</select></label>
        <label>Schedule<select data-loop-field="sch" id="loop_inp_sch">${schOpts}</select></label>
        <label>Material<select data-loop-field="mat" id="loop_inp_mat">${matOpts}</select></label>
        <label>Allowable Stress (${esc(u.stress)})<input type="number" step="any" data-loop-field="stress" id="loop_inp_stress" value="${esc(lp.stress)}"></label>
        <label>Projected X distance S (${esc(u.lenLg)})<input type="number" step="any" data-loop-field="s" id="loop_inp_s" value="${esc(lp.s)}"></label>
        <label>Guide Distance G — legacy only (${esc(u.lenLg)})<input type="number" step="any" data-loop-field="g" id="loop_inp_g" value="${esc(lp.g)}"></label>
        <label>End restraint (physical loop)<select data-loop-field="endRestraint">${opts(['ANCHOR','FREE'],lp.endRestraint??'ANCHOR',v=>v==='FREE'?'Free expansion':'Both ends anchored')}</select></label>
        <label>Left run to corner (U/Z) (${esc(u.lenLg)})<input type="number" step="any" data-loop-field="leftRun" value="${esc(lp.leftRun)}" placeholder="Centered if blank"></label>
        <label>Elbow centerline radius (${esc(u.lenSm)})<input type="number" step="any" data-loop-field="elbowRadius" value="${esc(lp.elbowRadius)}" placeholder="Nominal corners if blank"></label>
        <label>Elbow factors<select data-loop-field="bendFactorMethod">${opts(['NOMINAL','B31J2017_UNFLANGED_90'],lp.bendFactorMethod??'NOMINAL',v=>v==='NOMINAL'?'Nominal section only':'B31J-2017 unflanged 90°, no pressure correction')}</select></label>
        <label>Left guide from anchor (${esc(u.lenLg)})<input type="number" step="any" data-loop-field="guideLeft" value="${esc(lp.guideLeft)}" placeholder="No guide"></label><label>Right guide from end (${esc(u.lenLg)})<input type="number" step="any" data-loop-field="guideRight" value="${esc(lp.guideRight)}" placeholder="No guide"></label>
        <label>Loop Depth H (${esc(u.lenLg)})<input type="number" step="any" data-loop-field="h" id="loop_inp_h" value="${esc(lp.h)}"></label>
        <label>U-loop width W (${esc(u.lenLg)})<input type="number" step="any" data-loop-field="w" id="loop_inp_w" value="${esc(lp.w)}"></label>
      </div>
    </section>
    <section class="bundle-canvas-wrap">
      <div class="bundle-canvas-bar"><span>Physical plan · double-click applicable dimensions to edit</span>
        <button class="detail-icon-btn" type="button" data-canvas-reset="canvas-loop">Reset View</button></div>
      <canvas id="canvas-loop"></canvas>
    </section>
  </div>
  <section class="bundle-card">
    <div class="bundle-card-head"><h4>Results / Output — ${solved.physical?esc(solved.shape??'')+' · '+esc(solved.stressBasis):'legacy workbook'}</h4>
      <span class="bundle-status-pill ${solved.valid && solved.status === 'PASS' ? 'pass' : 'fail'}" id="loop_out_status">${esc(solved.valid ? solved.status : 'INVALID')}</span></div>
    ${solved.valid ? `<div class="bundle-kv-cols">
      <div>${kv(`Young's Modulus Ec (${u.mod})`, num(solved.ecDisplay, 2), 'loop_out_ec')}${kv(`Expansion (${u.exp})`, num(solved.expDisplay, 3), 'loop_out_exp')}${kv(`Pipe OD (${u.lenSm})`, num(solved.odDisplay, 2), 'loop_out_d')}${kv(`Wall Thickness (${u.lenSm})`, num(solved.wallDisplay, 2), 'loop_out_t')}${kv(`Moment of Inertia (${u.inertia})`, intFmt(solved.inertiaDisplay), 'loop_out_i')}${kv('In-Plane SIF (β)', num(solved.beta, 2), 'loop_out_beta')}${kv(`Total Loop Length (${u.lenLg})`, num(solved.totalLengthDisplay, 2), 'loop_out_l')}</div>
      <div>${kv(`Free thermal X expansion Δs (${u.lenSm})`, num(solved.netExpDisplay, 2), 'loop_out_ds')}${kv(`${solved.physical?'Peak |Fx|':'Anchor Force Fx'} (${u.force})`, intFmt(solved.fxDisplay), 'loop_out_fx')}${kv(`Hot Anchor Force (${u.force})`, intFmt(solved.fhotDisplay), 'loop_out_fhot')}${kv(`Guide Force Fz (${u.force})`, intFmt(solved.fzDisplay), 'loop_out_fz')}${kv(`${solved.physical?'Governing screening stress':'Stress @ Elbow A'} (${u.stress})`, num(solved.saDisplay, 1), 'loop_out_stress_a')}${kv(`Stress @ Elbow B (${u.stress})`, num(solved.sbDisplay, 1), 'loop_out_stress_b')}</div>
    </div>` : `<p class="warn">${esc(solved.error)}</p>`}
    ${renderDesignDecision(loopDecision(solved),{loop:true,stressUnit:u.stress,forceUnit:u.force})}
    ${solved.physical&&solved.valid?renderLoopPhysicalDetails(solved,u):''}
    ${solved.physical&&solved.empiricalComparison?`<details><summary>Legacy empirical comparison — different assumptions</summary><p class="muted">${esc(solved.empiricalComparison.status)} · ${esc(u.stress)} ${num(solved.empiricalComparison.stressDisplay,2)} · ${esc(u.force)} ${num(solved.empiricalComparison.forceDisplay,2)}</p>${(solved.empiricalComparison.warnings??[]).map(w=>`<p class="muted">${esc(w)}</p>`).join('')}<p class="muted">Not a parity check: worksheet radius, guides and reference modulus may differ from the physical route.</p></details>`:''}
    ${renderBasicCodeEditor(lp.codeCaseSpecText,solved.codeAssessment,'data-loop-code-spec','Code equation assessment — physical loop')}
    ${(solved.warnings??[]).map(w=>`<p class="muted">${esc(w)}</p>`).join('')}
  </section>`;
}

function renderLoopPhysicalDetails(solved,u){
 const vec=a=>a?.map(v=>num(v,3)).join(' / ')??'Unavailable';
 return '<div class="bundle-kv-cols"><div>'+kv('Actual method',solved.methodId)+kv('Physical elbows',solved.elbowCount)+kv('Peak nominal stress ('+u.stress+')',num(solved.nominalStressDisplay,2))+kv('Elbow flexibility k',num(solved.bendFactors?.flexibilityInPlane,3))+kv('Elbow SIF i in / out',solved.bendFactors?num(solved.bendFactors.sifInPlane,3)+' / '+num(solved.bendFactors.sifOutOfPlane,3):'Not applied')+kv('Utilization',num(solved.utilization,4))+kv('End displacement XYZ ('+u.lenSm+')',vec(solved.endDisplacement))+'</div><div>'+solved.anchorReactions.map(n=>kv(n.nodeId+' force XYZ ('+u.force+')',vec(n.force))+kv(n.nodeId+' moment XYZ ('+u.moment+')',vec(n.moment))).join('')+'</div></div>';
}

export function renderRackSubView(state, solved) {
  const u = unitLabels(state.units);
  const npsList = sortedNpsList(state.pipeCatalogRows);
  const mats = materialList();
  const matrixRows = state.rackRows.map((row, idx) => {
    const out = solved.rows[idx] ?? {};
    return `<tr data-rack-row-id="${row.id}">
      <td class="sticky-col">${idx + 1}</td>
      <td><input type="number" step="any" data-rack-field="temp" value="${esc(row.temp)}" style="width:72px"></td>
      <td><select data-rack-field="mat" style="max-width:140px">${opts([...new Set([...mats,row.mat])], row.mat, (m) => String(m??'').slice(0, 22))}</select></td>
      <td><select data-rack-field="nps">${opts(npsList, row.nps)}</select></td>
      <td><select data-rack-field="sch">${scheduleOptions(row.nps,row.sch,state.pipeCatalogRows)}</select></td>
      <td>${num(out.od, 1)}</td><td>${num(out.thk, 2)}</td>
      <td><input type="number" step="0.05" data-rack-field="sg" value="${esc(row.sg)}" style="width:62px"></td>
      <td><input type="number" step="any" data-rack-field="insul" value="${esc(row.insul)}" style="width:66px"></td>
      <td>${num(out.pipeWt, 1)}</td><td>${num(out.opBent, 0)}</td>
      <td><input type="number" step="any" data-rack-field="startAnch" value="${esc(row.startAnch)}" style="width:66px"></td>
      <td><input type="number" step="any" data-rack-field="endAnch" value="${esc(row.endAnch)}" style="width:66px"></td>
      <td><input type="number" step="any" data-rack-field="spacing" value="${esc(row.spacing)}" style="width:66px"></td>
      <td>${out.noBents ?? '—'}</td>
      <td><input type="number" step="any" data-rack-field="loopWidth" value="${esc(row.loopWidth)}" style="width:66px"></td>
      <td><input type="number" step="any" data-rack-field="loopDepth" value="${esc(row.loopDepth)}" style="width:66px"></td>
      <td><input type="number" step="any" data-rack-field="guideDist" value="${esc(row.guideDist)}" style="width:66px"></td>
      ${['installTemp','corrosion','millTolerance','leftRun','elbowRadius','guideLeft','guideRight'].map(k=>'<td><input type="number" step="any" data-rack-field="'+k+'" value="'+esc(row[k])+'" style="width:66px"></td>').join('')}
      <td><select data-rack-field="bendFactorMethod">${opts(['NOMINAL','B31J2017_UNFLANGED_90'],row.bendFactorMethod??'NOMINAL')}</select></td>
      <td><select data-rack-field="staticAnalysisMethod">${staticMethodOptions(row.staticAnalysisMethod??state.globals.staticAnalysisMethod)}</select></td>
      <td><select data-rack-field="endRestraint">${opts(['ANCHOR','FREE'],row.endRestraint??'ANCHOR')}</select></td>
      <td><input type="number" step="any" data-rack-field="allowablePsi" value="${esc(Object.hasOwn(row,'allowablePsi')?row.allowablePsi:state.globals.rackAllowableStressPsi)}" style="width:82px" title="Line allowable in psi; blank means unassessed"></td>
      <td><select data-rack-field="loadCaseMode">${opts(['SEPARATE','COMBINED'],row.loadCaseMode??'SEPARATE')}</select></td>
      <td><input type="number" min="0" step="any" data-rack-field="pressureMPa" value="${esc(row.pressureMPa)}" style="width:78px" title="Internal pressure MPa; blank means unknown"></td>
      <td><select data-rack-field="pressureAxialBasis">${opts(['UNSPECIFIED','MEMBRANE_ONLY','CLOSED_END_EXTENSION','OPEN_END','AXIAL_INCLUDED_IN_FRAME'],row.pressureAxialBasis??'UNSPECIFIED')}</select></td>
      <td><button class="detail-icon-btn" type="button" data-rack-del="${row.id}">✕</button></td>
    </tr>`;
  }).join('');

  const outRows = solved.rows.map((out, idx) => `<tr>
    <td class="sticky-col">${idx + 1}</td><td>${intFmt(out.deadBent)}</td><td>${intFmt(out.opBent)}</td>
    <td>${intFmt(out.hydroBent)}</td><td>${intFmt(out.fricBent)}</td><td>${intFmt(out.fricAnch)}</td>
    <td>${intFmt(out.windBent)}</td><td>${num(out.thermalDisp, 2)}</td><td>${intFmt(out.force)}</td>
    <td>${num(out.stress, 1)}</td><td>${num(out.freq, 2)}</td>
    <td><span class="bundle-status-pill ${out.status === 'PASS' ? 'pass' : 'fail'}">${esc(out.status)}</span></td>
  </tr>`).join('');

  return `<div class="bundle-rack-canvases">
    <section class="bundle-canvas-wrap"><div class="bundle-canvas-bar"><span>Section View 1-1</span><button class="detail-icon-btn" type="button" data-canvas-reset="canvas-rack-section">Reset</button></div><canvas id="canvas-rack-section"></canvas></section>
    <section class="bundle-canvas-wrap"><div class="bundle-canvas-bar"><span>Plan View (U-Loops) · Status: <b>${esc(solved.globalStatus)}</b></span>
      <div class="source-svg-tools"><button class="detail-icon-btn" type="button" data-rack-zoom="zoom-out">−</button><button class="detail-icon-btn" type="button" data-rack-zoom="zoom-in">+</button><button class="detail-icon-btn" type="button" data-rack-zoom="font-out">F−</button><button class="detail-icon-btn" type="button" data-rack-zoom="font-in">F+</button><button class="detail-icon-btn" type="button" data-rack-zoom="reset">Reset</button></div></div><canvas id="canvas-rack-plan"></canvas></section>
  </div>
  <section class="bundle-card">
    <div class="bundle-card-head"><h4>Table A: Pipe Rack Matrix</h4>
      <div class="source-svg-tools"><button class="detail-icon-btn" type="button" id="rack_btn_add_row">+ Add Line</button><button class="primary" type="button" id="rack_btn_run">Analyze</button></div></div>
    <div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th class="sticky-col">Line</th><th>Temp (${esc(u.temp)})</th><th>Material</th><th>NPS</th><th>Sch</th><th>OD (${esc(u.lenSm)})</th><th>Thk (${esc(u.lenSm)})</th><th>SG</th><th>Insul (${esc(u.lenSm)})</th><th>Pipe Wt (${esc(u.weight)})</th><th>Op @ Bent (${esc(u.force)})</th><th>Start (${esc(u.lenLg)})</th><th>End (${esc(u.lenLg)})</th><th>Spacing (${esc(u.lenLg)})</th><th>Bents</th><th>Loop W (${esc(u.lenLg)})</th><th>Loop D (${esc(u.lenLg)})</th><th>Legacy G (${esc(u.lenLg)})</th><th>Install (${esc(u.temp)})</th><th>CA (${esc(u.lenSm)})</th><th>Mill tol %</th><th>Left run (${esc(u.lenLg)})</th><th>Radius (${esc(u.lenSm)})</th><th>Guide L (${esc(u.lenLg)})</th><th>Guide R (${esc(u.lenLg)})</th><th>Elbow basis</th><th>Static method</th><th>End restraint</th><th>Line allowable psi</th><th>Load cases</th><th>Pressure MPa</th><th>Axial basis</th><th>Del</th></tr></thead><tbody>${matrixRows}</tbody></table></div>
  </section>
  <section class="bundle-card">
    <div class="bundle-card-head"><h4>Table B: Frame thermal stress + empirical load/frequency estimates</h4><span class="bundle-status-pill ${solved.globalStatus === 'PASS' ? 'pass' : 'fail'}" id="rack_out_status">${esc(solved.globalStatus)}</span></div>
    <div class="bundle-form-grid"><label>Required section clearance (mm)<input type="number" step="any" data-bundle-global="rackClearanceMm" value="${esc(state.globals.rackClearanceMm)}"></label><label>Fallback metal density (kg/m³)<input type="number" step="any" data-bundle-global="rackPipeDensityKgM3" value="${esc(state.globals.rackPipeDensityKgM3)}"></label><label>Rack allowable stress (psi)<input type="number" step="any" data-bundle-global="rackAllowableStressPsi" value="${esc(state.globals.rackAllowableStressPsi)}"></label><label>Minimum estimated frequency (Hz)<input type="number" step="any" data-bundle-global="rackMinFrequencyHz" value="${esc(state.globals.rackMinFrequencyHz)}"></label></div><p class="muted">Thermal reactions use the existing loop solver with per-line inputs. Projected bent loads remain straight-span estimates. Developed-length gravity uses the separate physical anchor/guide route below; friction, wind and frequency remain screening estimates.</p>
    <div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th class="sticky-col">Line</th><th>Dead (${esc(u.force)})</th><th>Op (${esc(u.force)})</th><th>Hydro (${esc(u.force)})</th><th>Fric/Bent (${esc(u.force)})</th><th>Fric/Anch (${esc(u.force)})</th><th>Wind (${esc(u.force)})</th><th>Δs (${esc(u.lenSm)})</th><th>Force (${esc(u.force)})</th><th>Stress (${esc(u.stress)})</th><th>Freq (Hz)</th><th>Status</th></tr></thead><tbody>${outRows}</tbody></table></div>
    ${renderBundleLoadLedger(solved,u,state.units==='SI')}
    ${state.rackRows.map(row=>renderBasicCodeEditor(row.codeCaseSpecText,solved.rows.find(r=>r.id===row.id)?.codeAssessment,'data-rack-code-spec="'+esc(row.id)+'"','Native load cases / code assessment — line '+row.id)).join('')}
  </section>`;
}

function renderBundleLoadLedger(solved,u,isSI){
 const f=n=>n==null?null:isSI?n:n/4.4482216152605,mm=n=>n==null?null:isSI?n/1000:n/304.8,m=n=>n==null?null:isSI?n/1000:n/(4.4482216152605*304.8),vec=(v,fn)=>v?.map(x=>num(fn(x),2)).join(' / ')??'Unavailable';
 return renderCombinedCases(solved,f,m,vec)+renderDevelopedGravity(solved,u,isSI)+ '<p>Section envelope width: '+(solved.clearance?num(solved.clearance.widthMm,1)+' mm; required gap '+num(solved.clearance.gapMm,1)+' mm (straight cross-section only)':'Unavailable')+'</p><h4>Concurrent straight-span gravity estimates by common longitudinal station</h4><p class="muted">'+(solved.stationCoverageComplete?'All rows included.':'Partial coverage: missing rows excluded, not a complete bundle total.')+' Separate DEAD / OPERATING / HYDRO cases; negative vertical pipe-on-support force.</p><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Station ('+u.lenLg+')</th><th>Dead ('+u.force+')</th><th>Operating</th><th>Hydro</th><th>Lines</th></tr></thead><tbody>'+solved.stationLoads.map(r=>'<tr><td>'+num(mm(r.stationMm),3)+'</td><td>'+num(f(r.deadN),2)+'</td><td>'+num(f(r.operatingN),2)+'</td><td>'+num(f(r.hydroN),2)+'</td><td>'+r.lineIds.length+'</td></tr>').join('')+'</tbody></table></div><h4>Signed thermal pipe-on-support reactions — separate from gravity</h4><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Line / support</th><th>Station ('+u.lenLg+')</th><th>Force XYZ ('+u.force+')</th><th>Moment XYZ ('+u.moment+')</th></tr></thead><tbody>'+solved.thermalLoads.map(r=>'<tr><td>'+esc(r.lineId)+' / '+esc(r.nodeId)+'</td><td>'+num(mm(r.stationMm),3)+'</td><td>'+vec(r.forceN,f)+'</td><td>'+vec(r.momentNmm,m)+'</td></tr>').join('')+'</tbody></table></div>'+solved.rows.map(r=>'<p class="muted">Line '+esc(r.id)+' · '+esc(r.massBasis??'missing mass')+' · '+esc(r.methodId??'unavailable method')+' · '+esc((r.warnings??[]).join('; '))+'</p>').join('');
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
 const f=v=>isSI?v:v/4.4482216152605,m=v=>isSI?v/1000:v/(4.4482216152605*304.8),len=v=>isSI?v:v/.3048,vec=(v,fn)=>v?.map(x=>num(fn(x),2)).join(' / ')??'Unavailable';
 return '<h4>Developed-length gravity — separate physical load cases</h4><p class="muted">Uniform pipe-equivalent mass, actual anchors and guides; not common-bent allocation. '+(solved.developedGravityComplete?'All lines calculated.':'Partial or unavailable reactions on one or more lines.')+'</p><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Line</th><th>Developed ('+u.lenLg+')</th><th>Case</th><th>Mass (kg)</th><th>Weight ('+u.force+')</th><th>Support</th><th>Pipe-on-support XYZ ('+u.force+')</th><th>Moment XYZ ('+u.moment+')</th></tr></thead><tbody>'+solved.rows.flatMap(r=>(r.gravity?.cases??[]).flatMap(c=>(c.reactions??[null]).map(q=>'<tr><td>'+esc(r.id)+'</td><td>'+num(len(r.gravity.lengthM),3)+'</td><td>'+esc(c.name)+'</td><td>'+num(c.massKg,2)+'</td><td>'+num(f(c.weightN),2)+'</td><td>'+esc(q?.nodeId??'Unavailable')+'</td><td>'+vec(q?.forceN,f)+'</td><td>'+vec(q?.momentNmm,m)+'</td></tr>'))).join('')+'</tbody></table></div>';
}

import {simpleNodeFields,simpleLegFields,simpleHeaderFields,simpleLegHeaders} from './simpleInputView.js';
import {renderNetworkCaseResults} from '../network3d/analysisInputs.js';

export function renderSimpSubView(state, solved) {
  const u = unitLabels(state.units);
  const h = state.simpHeader;
  const axes = [['X', '+X (Right)'], ['-X', '-X (Left)'], ['Y', '+Y (Up)'], ['-Y', '-Y (Down)'], ['Z', '+Z (Forward)'], ['-Z', '-Z (Back)']];
  const legRows = state.simpSegments.map((seg, idx) => {
    const out = solved.valid ? solved.rows[idx] ?? {} : {};
    return `<tr data-simp-seg-id="${seg.id}">
      <td class="sticky-col">S${idx + 1}</td>
      <td><select data-simp-seg-field="axis">${axes.map(([val, lbl]) => `<option value="${val}" ${seg.axis === val ? 'selected' : ''}>${lbl}</option>`).join('')}</select></td>
      <td><input type="number" step="any" data-simp-seg-field="len" value="${esc(seg.len)}" style="width:82px"></td>
      ${simpleLegFields(seg,h,state)}
      <td>${solved.valid ? num(out.expDisplay, 2) : '—'}</td><td>${solved.valid ? intFmt(out.momentDisplay) : '—'}</td><td>${solved.valid ? num(out.stressDisplay, 1) : '—'}</td>
      <td><span class="bundle-status-pill ${out.status === 'PASS' ? 'pass' : 'fail'}">${esc(out.status ?? '—')}</span></td>
      <td><button class="detail-icon-btn" type="button" data-simp-del="${seg.id}">✕</button></td>
    </tr>`;
  }).join('');

  return `<div class="bundle-grid-2">
    <section class="bundle-canvas-wrap"><div class="bundle-canvas-bar"><span>3D Isometric Physical Route</span><button class="detail-icon-btn" type="button" data-canvas-reset="canvas-simp-3d">Reset View</button></div><canvas id="canvas-simp-3d"></canvas></section>
    <section class="bundle-card">
      <div class="bundle-card-head"><h4>${solved.frame?.methodId==='PHYSICAL_FORCE_FLEXIBILITY_3D'?'Connected piping — physical force/flexibility':'Connected Frame — linear static screening'}</h4><span class="bundle-status-pill ${solved.valid && solved.pass ? 'pass' : 'fail'}" id="simp_out_status">${esc(solved.valid ? solved.status : 'INVALID')}</span></div>
      ${solved.valid?`<p>Section basis: ${esc(solved.sectionBasis)} ${esc(solved.sourceId??'')} · Actual end displacement (${esc(u.lenSm)}): ${solved.actualEndDisplacement?.map(v=>num(v,3)).join(' / ')??'—'}</p>`:''}${solved.valid ? `<div>${kv(`System OD (${u.lenSm})`, num(solved.odDisplay, 2), 'simp_out_d')}${kv(`System I (${u.inertia})`, intFmt(solved.inertiaDisplay), 'simp_out_i')}${kv(`Free thermal Δx (${u.lenSm})`, num(solved.dxDisplay, 2), 'simp_out_dx')}${kv(`Free thermal Δy (${u.lenSm})`, num(solved.dyDisplay, 2), 'simp_out_dy')}${kv(`Free thermal Δz (${u.lenSm})`, num(solved.dzDisplay, 2), 'simp_out_dz')}${kv('Flexibility Metric (U)', num(solved.flexU, 1), 'simp_out_u')}${kv(`Max frame screening stress (${u.stress})`, num(solved.maxStressDisplay, 1), 'simp_out_max_se')}${kv(`Max Force (${u.force})`, intFmt(solved.maxForceDisplay), 'simp_out_max_fr')}</div>` : `<p class="warn">${esc(solved.error)}</p>`}
    </section>
  </div>
  <section class="bundle-card">
    <div class="bundle-card-head"><h4>3D Routing Segments</h4><div class="source-svg-tools"><button class="detail-icon-btn" type="button" id="simp_btn_add_seg">+ Add Segment</button><button class="primary" type="button" id="simp_btn_run">Analyze</button></div></div>
    <div class="bundle-inline-fields">
      <label>Analysis method<select data-simp-field="staticAnalysisMethod">${staticMethodOptions(h.staticAnalysisMethod)}</select></label><span class="muted">${staticMethodDescription(h.staticAnalysisMethod,solved.geometry)}</span><label>Temp (${esc(u.temp)})<input type="number" step="any" data-simp-field="temp" id="simp_inp_temp" value="${esc(h.temp)}"></label>
      <label>Material<select data-simp-field="mat" id="simp_inp_mat">${opts([...new Set([...materialList(),h.mat])], h.mat, (m) => m.slice(0, 28))}</select></label>
      <label>Install temperature (${esc(u.temp)})<input type="number" step="any" data-simp-field="installTemp" value="${esc(h.installTemp??state.globals.ambientTemp)}"></label><label>Start restraint<select data-simp-field="startRestraint">${opts(['ANCHOR','FREE','PIN','VERTICAL','GUIDE_X','GUIDE_Y','GUIDE_Z','STOP_X','STOP_Y','STOP_Z'],h.startRestraint??'ANCHOR')}</select></label><label>End restraint<select data-simp-field="endRestraint">${opts(['ANCHOR','FREE','PIN','VERTICAL','GUIDE_X','GUIDE_Y','GUIDE_Z','STOP_X','STOP_Y','STOP_Z'],h.endRestraint??'ANCHOR')}</select></label><label>NPS<select data-simp-field="nps" id="simp_inp_nps">${opts([...new Set([...sortedNpsList(state.pipeCatalogRows),h.nps])], h.nps)}</select></label>
      <label>Schedule<select data-simp-field="sch" id="simp_inp_sch">${scheduleOptions(h.nps,h.sch,state.pipeCatalogRows)}</select></label>
      <label>Max Stress (${esc(u.stress)})<input type="number" step="any" data-simp-field="sa" id="simp_inp_sa" value="${esc(h.sa)}"></label>
    </div>
    <details><summary>Mechanical loads, mass and equipment movements (SI inputs)</summary><div class="bundle-form-grid">${simpleHeaderFields(h)}${simpleNodeFields(h,'start')}${simpleNodeFields(h,'end')}</div></details>${renderBasicCodeEditor(h.codeCaseSpecText,solved.codeAssessment,'data-simp-code-spec','Code equation assessment — Simplified 3D','simplified')}<p class="muted">Intermediate support is at end of straight leg (incoming tangent if elbow specified). Final restraint and movement use header. Point mass is additional weight; select RIGID for an explicit rigid body. Gravity -Z; pressure extension follows the selected axial basis. Mechanical-only mode excludes thermal strain.</p>
    <div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th class="sticky-col">Seg</th><th>Axis</th><th>Length (${esc(u.lenLg)})</th>${simpleLegHeaders()}<th>Exp (${esc(u.lenSm)})</th><th>Moment (${esc(u.moment)})</th><th>Stress (${esc(u.stress)})</th><th>Status</th><th>Del</th></tr></thead><tbody>${legRows}</tbody></table></div>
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
      <label>Design Factor<input type="number" step="0.05" data-bundle-global="designFactor" id="global_inp_sf" value="${esc(g.designFactor)}"></label>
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
