import {frameMassCoverage,formatKnownValue} from '../../../src/engine/frame/resultMeaning.js';
import {N_PER_LBF,NMM_PER_INLBF,PSI_TO_MPA} from '../../../src/engine/units.js';
import {methodDescription} from '../common/analysisMethodView.js';
import {buildRackProjectGeometry,resolveRackLineInput} from '../../../src/engine/rack/rackProject.js';
import {rackBaseSettings} from '../../../src/engine/rack/caseSelection.js';
import {solveRackLineCaseSet} from '../../../src/engine/rack/rackCases.js';
import {rackDerivedAssessments,rackEndpointBasis} from '../../../src/engine/rack/caseProvenance.js';
import {summarizeAssessments} from '../../../src/engine/frame/resultMeaning.js';
import {linkedRackProject} from './bundleSourceSelection.js';
import {solveCommonCases} from '../../../src/engine/flexibility/staticDispatch.js';
import {engineeringOutput,renderEngineeringOutput} from '../network3d/engineeringOutput.js';
import {renderLinkedRoutePanel} from './linkedRouteView.js';
import {renderSolverDiagnostics} from '../common/solverDiagnostics.js';
import {screeningMethodOptions} from './screeningMethodOptions.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number.isFinite(v)?v.toFixed(3):'—';
// AUTO follows the rack owner's explicit coupling configuration. INDEPENDENT is a designer-selected screen.
export function solveLinkedRackStatic(sd,caseId='BASE',assets={},basis='AUTO'){
 const source=resolveRackLineInput(sd,assets,caseId),{id,geometry}=source;
 if(!geometry)return {...source,frame:null,warnings:[...source.warnings,source.error]};
 if(source.caseId!==caseId){
  return {...source,caseId,frame:null,error:`Load case ${caseId} is unavailable. Choose an existing case or restore it in Section Designer.`,
   warnings:source.warnings.filter(w=>!w.startsWith('Requested rack case '))};
 }
 let spec=source.spec,result,basisRecord=null,couplingRecords=null,warnings=source.warnings;
 const g=sd.globalSettings??{},configured=typeof g.rackCouplingJson==='string'?!!g.rackCouplingJson.trim():g.rackCouplingJson!=null;
 if(configured&&basis!=='INDEPENDENT'){
  const built=buildRackProjectGeometry(sd,assets),base=rackBaseSettings(g,assets);
  const solved=solveRackLineCaseSet(built.geometries,{...base,nozzleDefinitions:base.nozzleDefinitions??g.nozzleDefinitions},g.rackCases??[],{ranges:g.rackRanges??[],nozzlesJson:g.rackNozzlesJson,project:sd,assets,expectedLineIds:(sd.lines??[]).map(l=>l.id)});
  spec=solved.effectiveSpecs[id];result=solved.lineCalculations[id];
  couplingRecords=solved.coupling?.records??null;
  basisRecord=rackEndpointBasis(couplingRecords,[source.caseId]);
  warnings=[...source.warnings.filter(w=>!w.startsWith('Selected-line calculation is independent;')),...solved.warnings,'Linked result follows the rack owner; detached Network handoff preserves resolved support movements, not the coupled rack model.'];
  if(!result||!spec)return {...source,frame:null,resultBasis:'OWNER_UNAVAILABLE',warnings:[...warnings,'Selected rack owner calculation unavailable. Choose independent screening if required.']};
  if(couplingRecords){
   const derived=rackDerivedAssessments({[id]:result},{[id]:spec},couplingRecords);
   const ranges=Object.fromEntries(derived.ranges.map(r=>[r.id,r]));
   const cases=Object.fromEntries(Object.entries(result.results.cases).map(([key,c])=>{
    const provenance=rackEndpointBasis(couplingRecords,[key]);
    return [key,{...c,coupling:provenance,...(provenance.complete?{}:{status:'PARTIAL',warnings:[...(c.warnings??[]),'Requested coupled case unavailable or partial; independent/partial equilibrium retained as screening only.']})}];
   }));
   const assessment=summarizeAssessments(cases,ranges);
   result={...result,status:assessment.status,results:{...result.results,cases,ranges,assessment,equipment:{...result.results.equipment,rows:derived.equipment},rackCoupling:couplingRecords}};
  }
 }else{
  result=solveCommonCases(spec);warnings=[...warnings,configured?'Explicit independent-line screen: rack coupling is not applied.':'Independent line: no shared support stiffness configured.'];
 }
 const calculation=result.results.cases[source.caseId],frame=calculation?.frame??null;
 const frames=Object.fromEntries(Object.entries(result.results.cases).filter(([,c])=>c.frame).map(([key,c])=>[key,c.frame]));
 const output={...engineeringOutput(geometry,frames,spec.baseSettings.nozzleDefinitions,result),stationCaseId:source.caseId};
 return {...source,spec,settings:calculation?.effectiveSettings??source.settings,frame,calculation,result,resultBasis:basisRecord?.basis??'INDEPENDENT_SUPPORTS',couplingRecords,output,warnings:[...new Set([...warnings,...(frame?.warnings??[]),...(calculation?.warnings??[])])]};
}
export function renderLinkedRackStatic(scr,sd,assets,solved=null,units='SI',table=''){
 let r=solved;try{r??=solveLinkedRackStatic(linkedRackProject(sd,scr.rackLineId),scr.rackCaseId??'BASE',assets,scr.rackResultBasis??'AUTO');}catch(e){r={warnings:[e.message]};}
 const frames=r.frame?.results,rows=Object.entries(frames?.componentResults??frames?.memberResults??{}),supports=(r.geometry?.nodes??[]).filter(n=>n.meta?.rackGroup||frames?.nodeResults?.[n.id]?.fixed?.length||frames?.nodeResults?.[n.id]?.springs?.some(k=>k>0)||frames?.nodeResults?.[n.id]?.reaction?.some(v=>Math.abs(v)>1e-6));
 const imperial = units === 'Imperial';
 const forceUnit = imperial ? 'lbf' : 'N', momentUnit = imperial ? 'ft·lbf' : 'N·m';
 const forceScale = imperial ? N_PER_LBF : 1, momentScale = imperial ? 12 * NMM_PER_INLBF : 1000;
 const stressUnit = imperial ? 'psi' : 'MPa', stressScale = imperial ? PSI_TO_MPA : 1;
 const mass = frameMassCoverage(r.frame);
 const knownMass = Number.isFinite(mass.knownMassKg) ? mass.knownMassKg / (imperial ? .45359237 : 1) : null;
 const lineOptions = (sd.lines ?? []).map(line => `<option value="${esc(line.id)}" ${line.id === scr.rackLineId ? 'selected' : ''}>${esc(line.id)} · ${esc(line.service)}</option>`).join('');
 const missingLine = scr.rackLineId && !(sd.lines ?? []).some(line => line.id === scr.rackLineId);
 const selectedCase=scr.rackCaseId??'BASE',caseIds=['BASE', ...(sd.globalSettings?.rackCases ?? []).map(c => c.id)];
 const caseOptions = caseIds.map(id => `<option value="${esc(id)}" ${id === selectedCase ? 'selected' : ''}>${esc(id)}</option>`).join('')
  +(!caseIds.includes(selectedCase)?`<option value="${esc(selectedCase)}" selected>${esc(selectedCase)} (unavailable)</option>`:'');
 const linkedInputs = `<section class="bundle-card" id="solver-inputs" tabindex="-1">
     <div class="bundle-card-head"><h3>Live rack source</h3></div>
     <div class="bundle-form-grid">
       <label>Calculation method<select data-scr-field="mode">${screeningMethodOptions('RACK_LINKED_STATIC',sd.lines?.length)}</select></label>
       <label>Source line<select data-scr-field="rackLineId"><option value="">Follow Section Designer selection</option>${missingLine ? `<option value="${esc(scr.rackLineId)}" selected>${esc(scr.rackLineId)} (unavailable)</option>` : ''}${lineOptions}</select></label>
       <label>Load case<select id="linked-rack-case" data-scr-field="rackCaseId"${caseIds.includes(selectedCase)?'':' aria-invalid="true"'}>${caseOptions}</select></label>
       <label>Result basis<select data-scr-field="rackResultBasis"><option value="AUTO" ${scr.rackResultBasis!=='INDEPENDENT'?'selected':''}>Follow rack project</option><option value="INDEPENDENT" ${scr.rackResultBasis==='INDEPENDENT'?'selected':''}>Independent line screening</option></select></label>
     </div>
     <div class="solver-actions"><button type="button" class="solver-primary" data-component-copy="${esc(r.id)}"${r.geometry?.segments?.length?'':' disabled'}>Edit in component table</button>
       <button type="button" data-linked-open-owner="${esc(r.id??scr.rackLineId??sd.selectedLineId)}">Edit in Section Designer</button></div>
     <p class="muted" data-component-copy-status role="status">${esc(scr.componentMessage??'Use the component table to add or edit nodes, pipe, elbows, supports, tees and reducers.')}</p>
   </section>`;
 return `${table}<div class="solver-split">
   <div class="solver-stack">${table?'':linkedInputs}${renderLinkedRoutePanel(r,table?'Route drawing':'Linked route')}</div>
   <section class="bundle-card solver-result" id="solver-results" tabindex="-1">
     <div class="bundle-card-head"><h3>${table?'Component route results':'Linked static results'}</h3><span class="bundle-status-pill" role="status">${esc(r.pending ? 'CALCULATING' : r.inputErrors?.length?'INPUTS NEEDED':r.frame?.status ?? 'UNAVAILABLE')}</span></div>
     ${r.frame ? `<p class="solver-result-basis">${esc(r.id)} · ${esc(r.caseId)} · ${esc(r.resultBasis??'—')}</p><p>Physical mass · ${esc(formatKnownValue(knownMass,mass.state,imperial?'lb':'kg',3))}</p><p class="muted">${methodDescription(r.result?.analysisMethod)}</p>
       <h4>Member stress</h4><div class="bundle-table-scroll" tabindex="0" aria-label="Member stress"><table class="bundle-table"><thead><tr><th>Member</th><th>Nominal von Mises (${stressUnit})</th></tr></thead><tbody>${rows.map(([id,v])=>`<tr data-linked-member="${esc(id)}"><td>${esc(id)}</td><td>${num((v.nominalMaxEquivalentStressMPa??v.sampledNominalVMMPa??NaN)/stressScale)}</td></tr>`).join('')}</tbody></table></div>
       <h4>Support reactions</h4><div class="bundle-table-scroll" tabindex="0" aria-label="Signed support reactions"><table class="bundle-table"><thead><tr><th>Support</th><th>Reaction (${forceUnit}) X/Y/Z</th><th>Moment (${momentUnit}) X/Y/Z</th></tr></thead><tbody>${supports.map(n=>{const q=frames?.nodeResults?.[n.id]?.reaction;return `<tr data-linked-support="${esc(n.id)}"><td>${esc(n.id)}</td><td>${q?q.slice(0,3).map(v=>Number.isFinite(v)?num(v/forceScale):'—').join(' / '):'—'}</td><td>${q?q.slice(3).map(v=>Number.isFinite(v)?num(v/momentScale):'—').join(' / '):'—'}</td></tr>`;}).join('')}</tbody></table></div>` : ''}
     ${r.output ? renderEngineeringOutput(r.output) : ''}
     ${renderSolverDiagnostics({errors:r.inputErrors??(r.error?[r.error]:[]),diagnostics:r.frame?.diagnostics,warnings:r.warnings,assumptions:r.frame?.assumptions})}
   </section>
 </div>`;
}
