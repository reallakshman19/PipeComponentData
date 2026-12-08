import {buildRackProjectGeometry} from '../../../src/engine/rack/rackProject.js';
import {selectRackLineCase} from '../../../src/engine/rack/caseSelection.js';
import {solveSpatialFrameKernel} from '../../../src/engine/frame/solveSpatialFrame.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number.isFinite(v)?v.toFixed(3):'—';
export function solveLinkedRackStatic(sd,caseId='BASE',assets={}){
 const id=sd.selectedLineId??sd.lines?.[0]?.id,project=buildRackProjectGeometry(sd,assets);
 const geom=project.geometries[id],selected=selectRackLineCase(sd,id,caseId,assets);
 const warnings=[...project.warnings,...selected.warnings];
 if(!geom)return {id,caseId:selected.caseId,geometry:null,frame:null,warnings:[...warnings,'Selected rack route unavailable.']};
 try{const frame=solveSpatialFrameKernel(geom,{...selected.settings,modalAnalysis:false,responseSpectrum:undefined});return {id,caseId:selected.caseId,geometry:geom,frame,warnings:[...warnings,...frame.warnings]};}
 catch(e){return {id,caseId:selected.caseId,geometry:geom,frame:null,warnings:[...warnings,e.message]};}
}
export function renderLinkedRackStatic(scr,sd,assets){
 let r;try{r=solveLinkedRackStatic(sd,scr.rackCaseId??'BASE',assets);}catch(e){r={warnings:[e.message]};}
 const frames=r.frame?.results,rows=Object.entries(frames?.componentResults??{}),supports=(r.geometry?.nodes??[]).filter(n=>n.meta?.rackGroup);
 return `<section class="bundle-card"><h4>Linked rack static analysis</h4><label>Calculation method<select data-scr-field="mode"><option value="RACK_LINKED_STATIC" selected>Linked rack static case</option><option value="L_SHAPE">L-Shape Thermal Bend</option><option value="Z_SHAPE">Z-Shape Expansion Offset</option><option value="CANTILEVER_END_LOAD">Cantilever End Load</option><option value="SIMPLE_SPAN_DISTRIBUTED">Simple Span UDL</option></select></label><label>Rack source case<select data-scr-field="rackCaseId">${['BASE',...(sd.globalSettings?.rackCases??[]).map(c=>c.id)].map(id=>`<option value="${esc(id)}" ${id===(scr.rackCaseId??'BASE')?'selected':''}>${esc(id)}</option>`).join('')}</select></label><p>Selected rack line: ${esc(r.id)} · Case: ${esc(r.caseId)} · Status: ${esc(r.frame?.status??'UNAVAILABLE')}. Geometry and engineering loads are read from the rack project. Edit them there.</p><p>Total mass kg: ${num(frames?.totalMassKg)}</p><table class="bundle-table"><thead><tr><th>Member</th><th>Nominal VM MPa</th></tr></thead><tbody>${rows.map(([id,v])=>`<tr><td>${esc(id)}</td><td>${num(v.nominalMaxEquivalentStressMPa)}</td></tr>`).join('')}</tbody></table><table class="bundle-table"><thead><tr><th>Support</th><th>Reaction N (X/Y/Z)</th><th>Moment Nm (X/Y/Z)</th></tr></thead><tbody>${supports.map(n=>{const q=frames?.nodeResults?.[n.id]?.reaction;return `<tr><td>${esc(n.id)}</td><td>${q?q.slice(0,3).map(num).join(' / '):'—'}</td><td>${q?q.slice(3).map(v=>num(v/1000)).join(' / '):'—'}</td></tr>`;}).join('')}</tbody></table>${(r.warnings??[]).map(w=>'<p class="muted">'+esc(w)+'</p>').join('')}</section>`;
}
