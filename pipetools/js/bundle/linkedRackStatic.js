import {frameMassCoverage,formatKnownValue} from '../../../src/engine/frame/resultMeaning.js';
import {methodDescription} from '../common/analysisMethodView.js';
import {buildRackProjectGeometry,resolveRackLineInput} from '../../../src/engine/rack/rackProject.js';
import {rackBaseSettings} from '../../../src/engine/rack/caseSelection.js';
import {solveRackLineCaseSet} from '../../../src/engine/rack/rackCases.js';
import {rackDerivedAssessments,rackEndpointBasis} from '../../../src/engine/rack/caseProvenance.js';
import {summarizeAssessments} from '../../../src/engine/frame/resultMeaning.js';
import {linkedRackProject} from './bundleSourceSelection.js';
import {solveCommonCases} from '../../../src/engine/flexibility/staticDispatch.js';
import {engineeringOutput,renderEngineeringOutput} from '../network3d/engineeringOutput.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number.isFinite(v)?v.toFixed(3):'—';
// AUTO follows the rack owner's explicit coupling configuration. INDEPENDENT is a designer-selected screen.
export function solveLinkedRackStatic(sd,caseId='BASE',assets={},basis='AUTO'){
 const source=resolveRackLineInput(sd,assets,caseId),{id,geometry}=source;
 if(!geometry)return {...source,frame:null,warnings:[...source.warnings,source.error]};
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
 return {...source,spec,settings:calculation?.effectiveSettings??source.settings,frame,calculation,result,resultBasis:basisRecord?.basis??'INDEPENDENT_SUPPORTS',couplingRecords,output:engineeringOutput(geometry,frames,spec.baseSettings.nozzleDefinitions,result),warnings:[...new Set([...warnings,...(frame?.warnings??[]),...(calculation?.warnings??[])])]};
}
export function renderLinkedRackStatic(scr,sd,assets,solved=null){
 let r=solved;try{r??=solveLinkedRackStatic(linkedRackProject(sd,scr.rackLineId),scr.rackCaseId??'BASE',assets,scr.rackResultBasis??'AUTO');}catch(e){r={warnings:[e.message]};}
 const frames=r.frame?.results,rows=Object.entries(frames?.componentResults??frames?.memberResults??{}),supports=(r.geometry?.nodes??[]).filter(n=>n.meta?.rackGroup||frames?.nodeResults?.[n.id]?.fixed?.length||frames?.nodeResults?.[n.id]?.springs?.some(k=>k>0)||frames?.nodeResults?.[n.id]?.reaction?.some(v=>Math.abs(v)>1e-6));
 return `<section class="bundle-card"><h4>Linked rack static analysis</h4><label>Calculation method<select data-scr-field="mode"><option value="RACK_LINKED_STATIC" selected>Linked rack static case</option><option value="L_SHAPE">L-Shape Thermal Bend</option><option value="Z_SHAPE">Z-Shape Expansion Offset</option><option value="CANTILEVER_END_LOAD">Cantilever End Load</option><option value="SIMPLE_SPAN_DISTRIBUTED">Simple Span UDL</option></select></label><label>Rack source line<select data-scr-field="rackLineId"><option value="">Follow Section Designer selection</option>${scr.rackLineId&&!(sd.lines??[]).some(l=>l.id===scr.rackLineId)?`<option value="${esc(scr.rackLineId)}" selected>${esc(scr.rackLineId)} (unavailable)</option>`:''}${(sd.lines??[]).map(l=>`<option value="${esc(l.id)}" ${l.id===scr.rackLineId?'selected':''}>${esc(l.id)}</option>`).join('')}</select></label><label>Rack source case<select data-scr-field="rackCaseId">${['BASE',...(sd.globalSettings?.rackCases??[]).map(c=>c.id)].map(id=>`<option value="${esc(id)}" ${id===(scr.rackCaseId??'BASE')?'selected':''}>${esc(id)}</option>`).join('')}</select></label><label>Rack result basis<select data-scr-field="rackResultBasis"><option value="AUTO" ${scr.rackResultBasis!=='INDEPENDENT'?'selected':''}>Follow rack owner</option><option value="INDEPENDENT" ${scr.rackResultBasis==='INDEPENDENT'?'selected':''}>Independent line screening</option></select></label><p>Result basis: ${esc(r.resultBasis??'—')}</p><p>Selected rack line: ${esc(r.id)} · Case: ${esc(r.caseId)} · Method: ${esc(r.frame?.methodId??'—')} · Frame: ${esc(r.frame?.status??'UNAVAILABLE')} · Case: ${esc(r.calculation?.status??'UNAVAILABLE')}. Geometry and engineering loads are read from the rack project. Edit them there.</p><p class="muted">${methodDescription(r.result?.analysisMethod)}</p><p>Physical mass: ${esc(formatKnownValue(frameMassCoverage(r.frame).knownMassKg,frameMassCoverage(r.frame).state,'kg',3))}</p><table class="bundle-table"><thead><tr><th>Member</th><th>Nominal VM MPa (sampled for non-FEA)</th></tr></thead><tbody>${rows.map(([id,v])=>`<tr><td>${esc(id)}</td><td>${num(v.nominalMaxEquivalentStressMPa??v.sampledNominalVMMPa)}</td></tr>`).join('')}</tbody></table><table class="bundle-table"><thead><tr><th>Support</th><th>Reaction N (X/Y/Z)</th><th>Moment Nm (X/Y/Z)</th></tr></thead><tbody>${supports.map(n=>{const q=frames?.nodeResults?.[n.id]?.reaction;return `<tr><td>${esc(n.id)}</td><td>${q?q.slice(0,3).map(num).join(' / '):'—'}</td><td>${q?q.slice(3).map(v=>num(v/1000)).join(' / '):'—'}</td></tr>`;}).join('')}</tbody></table>${r.output?renderEngineeringOutput(r.output):''}${(r.warnings??[]).map(w=>'<p class="muted">'+esc(w)+'</p>').join('')}</section>`;
}
