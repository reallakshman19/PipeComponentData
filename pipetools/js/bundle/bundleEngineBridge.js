import {rackLineMethod} from '../../../src/engine/project/analysisMethod.js';
import {staticMethodOptions} from '../common/analysisMethodView.js';
import {renderLinkedRackStatic} from './linkedRackStatic.js';
import { resolveRackLineSection } from '../../../src/engine/props/catalogBridge.js';
import { toBundleHandoff } from '../handoff/pipeHandoff.js';
import { circularSection } from '../../../src/engine/props/sectionProps.js';
import { resolveMaterialProperties } from '../../../src/engine/props/materialProps.js';
import { createDefaultEngine } from '../../../src/engine/index.js';
import { scheduleListForNps } from './bundleMath.js';

const engine = createDefaultEngine();
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const num = (v, d = 2) => (v!=null&&v!==''&&Number.isFinite(Number(v)) ? Number(v).toFixed(d) : '—');

export function buildLoopSyncFromSectionLine(line = {}, sdState = {}, isSI = true, assets={}) {
  const gs = sdState.globalSettings || {};
  const lenConv=ft=>Number.isFinite(ft)?(isSI?ft*0.3048:ft):null;
  const npsStr = String(line.sizeNps ?? '');
  const schOpts = scheduleListForNps(npsStr);
  const rawSch = String(line.schedule ?? '');
  const sch = schOpts.includes(rawSch) ? rawSch : schOpts.includes(`${rawSch}.0`) ? `${rawSch}.0` : rawSch;
  const pipe=resolveRackLineSection(line,assets);
  const transfer=!pipe.missing?toBundleHandoff({componentType:'PIPE',id:pipe.sourceId,nps:line.sizeNps,schedule:line.schedule,odMm:pipe.odMm,wallMm:pipe.wallMm,material:line.material,source:pipe.source}):null;
  const materialLink={material:line.material??null,tOperateF:line.tOperate??null,tInstallF:line.tInstall??gs.tInstall??null,options:{modulusPsi:line.modulusPsi??line.materialProps?.modulusPsi,expansionInPer100ft:line.expansionInPer100ft??line.materialProps?.expansionInPer100ft,materialCurves:line.materialCurves??gs.materialCurves?.[line.material],rangePolicy:line.materialRangePolicy??gs.materialRangePolicy,allowFamilyScreening:line.allowFamilyScreening??gs.allowFamilyScreening}};
  const materialProps=materialLink.material&&Number.isFinite(materialLink.tOperateF)&&Number.isFinite(materialLink.tInstallF)?resolveMaterialProperties(materialLink.material,materialLink.tOperateF,materialLink.tInstallF,materialLink.options):null;
  const tOpF=materialLink.tOperateF,saPsi=line.allowableStressPsi??gs.allowableStressPsi??null,anchorFt=gs.anchorDistanceFt??null;
  const dims=(sdState.loopResults?.lineResults??sdState.loopResults?.lines??[]).find(x=>(x.lineId??x.id)===line.id)?.dimensions;
  const wFt=line.loopOverrides?.W_ft??dims?.W_ft??null,hFt=line.loopOverrides?.H_ft??dims?.H_ft??null;
  const temperature=v=>Number.isFinite(v)?(isSI?(v-32)*5/9:v):null;
  return {
    linkedLineId: line.id,
    shape:'U',model:'FRAME_GEOMETRY',
    leftRun:lenConv(line.loopOverrides?.leftRunFt),elbowRadius:line.loopOverrides?.elbowRadiusFt==null?null:line.loopOverrides.elbowRadiusFt*(isSI?304.8:12),guideLeft:lenConv(line.loopOverrides?.guideLeftFt),guideRight:lenConv(line.loopOverrides?.guideRightFt),bendFactorMethod:line.loopOverrides?.bendFactorMethod??'NOMINAL',endRestraint:line.loopOverrides?.endRestraint??'ANCHOR',
    ...(rackLineMethod(gs,line)!=null?{staticAnalysisMethod:rackLineMethod(gs,line)}:{}),
    temp:temperature(tOpF),
    installTemp:temperature(materialLink.tInstallF),
    nps: transfer?.bundlePatch?.nps??npsStr,
    sch:transfer?.bundlePatch?.schedule??sch,
    mat:line.material??transfer?.bundlePatch?.material??'',
    sectionRef:transfer?.ok?{...transfer.bundlePatch,id:pipe.sourceId,sectionBasis:pipe.sectionBasis,dryWeightKgPerM:pipe.weightKgPerM??null}: {nps:npsStr,schedule:sch,odMm:null,wallMm:null,id:null,sectionBasis:'UNAVAILABLE'},
    materialProps,materialLink,
    stress:Number.isFinite(saPsi)&&saPsi>0?(isSI?saPsi*0.006894757293168:saPsi):null,
    sourceAllowablePsi:Number.isFinite(saPsi)&&saPsi>0?saPsi:null,
    s: lenConv(anchorFt),
    g: null,
    h: lenConv(hFt),
    w: lenConv(wFt),
  };
}

// Transfer only known source quantities; rack spacing and SG are not inferred from service names.
export function buildRackSyncFromSectionLine(line,sdState,isSI,assets={}){
 const l=buildLoopSyncFromSectionLine(line,sdState,isSI,assets),gs=sdState.globalSettings??{},ov=line.loopOverrides??{},dims=(sdState.loopResults?.lineResults??sdState.loopResults?.lines??[]).find(x=>(x.lineId??x.id)===line.id)?.dimensions;
 const length=ft=>Number.isFinite(ft)?ft*(isSI?.3048:1):null,small=mm=>Number.isFinite(mm)?mm/(isSI?1:25.4):null;
 const pipe=resolveRackLineSection(line,assets);
 return {...l,allowablePsi:l.sourceAllowablePsi,sectionRef:{...l.sectionRef,dryWeightKgPerM:pipe.weightKgPerM??l.sectionRef?.dryWeightKgPerM??null},startAnch:length(line.startAnchorFt??0),endAnch:length(line.endAnchorFt??gs.anchorDistanceFt),spacing:length(line.supportSpacingFt??gs.supportSpacingFt),loopWidth:length(ov.W_ft??dims?.W_ft),loopDepth:length(ov.H_ft??dims?.H_ft),guideDist:null,insul:small(line.insulationThk),corrosion:small(line.corrosionMm),millTolerance:line.millTolerance??null,sg:Number.isFinite(line.sg)?line.sg:null};
}

export function renderScreening2dSubView(bState, sdState = {},assets={},linked=null) {
  const scr = {
    mode: 'L_SHAPE', legA_ft: 20, legB_ft: 40, offset_ft: 10, load_lbf: 500,
    w_lbf_ft: 40, pointA_ft: 12, tOperateF: 300, odIn: 8.625, wtIn: 0.322, material: 'Carbon Steel', allowablePsi: 20000,includeGravity:false,restraintPolicy:'ASSUME_ENDPOINT_ANCHORS',tInstallF:70, ...(bState.screening2d||{}),
  };
  const mode = scr.mode || 'L_SHAPE';
  if(mode==='RACK_LINKED_STATIC')return renderLinkedRackStatic(scr,sdState,assets,linked);
  const sec=circularSection({od:scr.odIn,wall:scr.wtIn});
  const mat=resolveMaterialProperties(scr.material,scr.tOperateF,scr.tInstallF,{modulusPsi:scr.modulusPsi,expansionInPer100ft:scr.expansionInPer100ft,allowFamilyScreening:scr.allowFamilyScreening});
  const E=mat?.E_psi,I=sec?.inertia,Z=sec?.sectionModulus;
  const matInfo=null;
  let res = null;
  if (mode === 'CANTILEVER_END_LOAD') {
    res = engine.runSolver('math-2d', { calculationType: 'CANTILEVER_END_LOAD', inputs: { P: scr.load_lbf, L: scr.legB_ft * 12, E,I,Z } });
  } else if (mode === 'SIMPLE_SPAN_DISTRIBUTED') {
    res = engine.runSolver('math-2d', { calculationType: 'SIMPLE_SPAN_DISTRIBUTED', inputs: { w: scr.w_lbf_ft / 12, L: scr.legB_ft * 12, E,I,Z } });
  } else {
    const A = Number(scr.legA_ft);
    const B = Number(scr.legB_ft);
    const nodes = mode === 'Z_SHAPE'
      ? { N1: { pos: [0, 0, 0] }, N2: { pos: [A, 0, 0] }, N3: { pos: [A, B, 0] }, N4: { pos: [A * 2, B, 0] } }
      : { N1: { pos: [0, 0, 0] }, N2: { pos: [A, 0, 0] }, N3: { pos: [A, B, 0] } };
    const segments = mode === 'Z_SHAPE'
      ? [{ id: 'S1', startNode: 'N1', endNode: 'N2' }, { id: 'S2', startNode: 'N2', endNode: 'N3' }, { id: 'S3', startNode: 'N3', endNode: 'N4' }]
      : [{ id: 'S1', startNode: 'N1', endNode: 'N2' }, { id: 'S2', startNode: 'N2', endNode: 'N3' }];
    res = engine.runSolver('simplified-2d', {
      geometry: { unit: 'ft', nodes, segments },settings:{staticAnalysisMethod:scr.staticAnalysisMethod,accelerationMmS2:scr.includeGravity?[0,0,-9806.65]:[0,0,0]},
      params: { tOperate: scr.tOperateF,tInstall:scr.tInstallF,restraintPolicy:scr.restraintPolicy, material: scr.material,E_psi:scr.modulusPsi,expansionInPer100ft:scr.expansionInPer100ft,allowFamilyScreening:scr.allowFamilyScreening, od_in: scr.odIn, wt_in:scr.wtIn, Sa_psi: scr.allowablePsi },
    });
  }
  const trace = res?.formulaTrace || matInfo?.formulaTrace || [];
  const stats = res?.results?.stats || res?.results?.outputs || {};
  const statRows = Object.entries(stats).map(([k, v]) => `<div class="bundle-kv-row"><span>${esc(k)}</span><strong>${typeof v === 'number' ? num(v, 3) : esc(v)}</strong></div>`).join('');
  const traceHtml = trace.map((t) => `<tr><td>${esc(t.name)}</td><td class="mono">${esc(t.expression)}</td><td class="mono">${esc(JSON.stringify(t.values || {}))}</td></tr>`).join('');

  return `<section class="bundle-card">
    <div class="bundle-card-head">
      <h4>Analytical 2D Screening Engine (src/engine/screening)</h4>
      <span class="bundle-status-pill ${res?.status === 'PASSED' ? 'pass' : 'fail'}">${esc(res?.status || 'UNKNOWN')}</span>
    </div>
    <div class="bundle-form-grid">
      <label>Calculation Method<select data-scr-field="mode">
        <option value="RACK_LINKED_STATIC">Linked rack static case</option>
        <option value="L_SHAPE" ${mode === 'L_SHAPE' ? 'selected' : ''}>L-Shape Thermal Bend</option>
        <option value="Z_SHAPE" ${mode === 'Z_SHAPE' ? 'selected' : ''}>Z-Shape Expansion Offset</option>
        <option value="CANTILEVER_END_LOAD" ${mode === 'CANTILEVER_END_LOAD' ? 'selected' : ''}>Cantilever End Load</option>
        <option value="SIMPLE_SPAN_DISTRIBUTED" ${mode === 'SIMPLE_SPAN_DISTRIBUTED' ? 'selected' : ''}>Simple Span UDL</option>
      </select></label>
      <label>Leg A (ft)<input type="number" step="1" data-scr-field="legA_ft" value="${esc(scr.legA_ft)}" /></label>
      <label>Leg B / Span (ft)<input type="number" step="1" data-scr-field="legB_ft" value="${esc(scr.legB_ft)}" /></label>
      <label>Static method<select data-scr-field="staticAnalysisMethod">${staticMethodOptions(scr.staticAnalysisMethod)}</select></label><label><input type="checkbox" data-scr-field="includeGravity" ${scr.includeGravity?'checked':''}>Include pipe self-weight in frame screen</label><label>Thermal end condition<select data-scr-field="restraintPolicy"><option value="ASSUME_ENDPOINT_ANCHORS" ${scr.restraintPolicy==='ASSUME_ENDPOINT_ANCHORS'?'selected':''}>Both ends anchored</option><option value="FREE_EXPANSION" ${scr.restraintPolicy==='FREE_EXPANSION'?'selected':''}>Free thermal expansion</option></select></label><label>Install Temp (°F)<input type="number" step="1" data-scr-field="tInstallF" value="${esc(scr.tInstallF)}" /></label>
      <label>Operate Temp (°F)<input type="number" step="10" data-scr-field="tOperateF" value="${esc(scr.tOperateF)}" /></label>
      <label>Material<input data-scr-field="material" type="text" value="${esc(scr.material)}"></label><label>Elastic modulus override (psi)<input type="number" data-scr-field="modulusPsi" value="${esc(scr.modulusPsi)}"></label><label>Differential expansion override (in/100ft)<input type="number" step="any" data-scr-field="expansionInPer100ft" value="${esc(scr.expansionInPer100ft)}"></label><label><input type="checkbox" data-scr-field="allowFamilyScreening" ${scr.allowFamilyScreening!==false?'checked':''}>Allow family screening</label>
      <label>Pipe OD (in)<input type="number" step="0.1" data-scr-field="odIn" value="${esc(scr.odIn)}" /></label>
      <label>Wall (in)<input type="number" step="0.001" data-scr-field="wtIn" value="${esc(scr.wtIn)}" /></label>
      <label>Allow Stress (psi)<input type="number" step="500" data-scr-field="allowablePsi" value="${esc(scr.allowablePsi)}" /></label>
      <label>Point Load P (lbf)<input type="number" step="50" data-scr-field="load_lbf" value="${esc(scr.load_lbf)}" /></label>
      <label>Dist Load w (lbf/ft)<input type="number" step="5" data-scr-field="w_lbf_ft" value="${esc(scr.w_lbf_ft)}" /></label>
    </div>
    <div class="bundle-kv-cols" style="margin-top:10px">${statRows}</div>${(res?.warnings??[]).map(w=>`<p class="muted">${esc(w)}</p>`).join('')}
  </section>
  <section class="bundle-card"><div class="bundle-card-head"><h4>Formula Trace</h4></div>
    <div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Step</th><th>Expression</th><th>Values</th></tr></thead><tbody>${traceHtml}</tbody></table></div>
  </section>`;
}
