import {frameMassCoverage,formatKnownValue} from '../../../src/engine/frame/resultMeaning.js';
import {methodDescription} from '../common/analysisMethodView.js';
import {resolveRackLineInput} from '../../../src/engine/rack/rackProject.js';
import {solveCommonCases} from '../../../src/engine/flexibility/staticDispatch.js';
import {engineeringOutput,renderEngineeringOutput} from '../network3d/engineeringOutput.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number.isFinite(v)?v.toFixed(3):'—';
export function solveLinkedRackStatic(sd,caseId='BASE',assets={}){
 const source=resolveRackLineInput(sd,assets,caseId),{id,geometry,warnings}=source;
 if(!geometry)return {...source,frame:null,warnings:[...warnings,source.error]};
 const result=solveCommonCases(source.spec);
 const calculation=result.results.cases[source.caseId],frame=calculation?.frame??null;
 const frames=Object.fromEntries(Object.entries(result.results.cases).filter(([,c])=>c.frame).map(([id,c])=>[id,c.frame]));
 return {...source,frame,calculation,result,output:engineeringOutput(geometry,frames,source.spec.baseSettings.nozzleDefinitions,result),warnings:[...new Set([...warnings,...(frame?.warnings??[]),...(calculation?.warnings??[])])]};
}
export function renderLinkedRackStatic(scr,sd,assets,solved=null){
 let r=solved;try{r??=solveLinkedRackStatic(sd,scr.rackCaseId??'BASE',assets);}catch(e){r={warnings:[e.message]};}
 const frames=r.frame?.results,rows=Object.entries(frames?.componentResults??frames?.memberResults??{}),supports=(r.geometry?.nodes??[]).filter(n=>n.meta?.rackGroup||frames?.nodeResults?.[n.id]?.fixed?.length||frames?.nodeResults?.[n.id]?.springs?.some(k=>k>0)||frames?.nodeResults?.[n.id]?.reaction?.some(v=>Math.abs(v)>1e-6));
 return `<section class="bundle-card"><h4>Linked rack static analysis</h4><label>Calculation method<select data-scr-field="mode"><option value="RACK_LINKED_STATIC" selected>Linked rack static case</option><option value="L_SHAPE">L-Shape Thermal Bend</option><option value="Z_SHAPE">Z-Shape Expansion Offset</option><option value="CANTILEVER_END_LOAD">Cantilever End Load</option><option value="SIMPLE_SPAN_DISTRIBUTED">Simple Span UDL</option></select></label><label>Rack source case<select data-scr-field="rackCaseId">${['BASE',...(sd.globalSettings?.rackCases??[]).map(c=>c.id)].map(id=>`<option value="${esc(id)}" ${id===(scr.rackCaseId??'BASE')?'selected':''}>${esc(id)}</option>`).join('')}</select></label><p>Selected rack line: ${esc(r.id)} · Case: ${esc(r.caseId)} · Method: ${esc(r.frame?.methodId??'—')} · Frame: ${esc(r.frame?.status??'UNAVAILABLE')} · Case: ${esc(r.calculation?.status??'UNAVAILABLE')}. Geometry and engineering loads are read from the rack project. Edit them there.</p><p class="muted">${methodDescription(r.result?.analysisMethod)}</p><p>Physical mass: ${esc(formatKnownValue(frameMassCoverage(r.frame).knownMassKg,frameMassCoverage(r.frame).state,'kg',3))}</p><table class="bundle-table"><thead><tr><th>Member</th><th>Nominal VM MPa (sampled for non-FEA)</th></tr></thead><tbody>${rows.map(([id,v])=>`<tr><td>${esc(id)}</td><td>${num(v.nominalMaxEquivalentStressMPa??v.sampledNominalVMMPa)}</td></tr>`).join('')}</tbody></table><table class="bundle-table"><thead><tr><th>Support</th><th>Reaction N (X/Y/Z)</th><th>Moment Nm (X/Y/Z)</th></tr></thead><tbody>${supports.map(n=>{const q=frames?.nodeResults?.[n.id]?.reaction;return `<tr><td>${esc(n.id)}</td><td>${q?q.slice(0,3).map(num).join(' / '):'—'}</td><td>${q?q.slice(3).map(v=>num(v/1000)).join(' / '):'—'}</td></tr>`;}).join('')}</tbody></table>${r.output?renderEngineeringOutput(r.output):''}${(r.warnings??[]).map(w=>'<p class="muted">'+esc(w)+'</p>').join('')}</section>`;
}
