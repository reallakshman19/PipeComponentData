import {industrialSample} from './industrialSamples.js';
import {localCaseModePatch,removeCapturedCasePatch} from './nativeCaseRecipes.js';
import {capturePortableProject,openPortableProject,portableExport,updateProjectCases,portableCatalogRefreshPatch} from './portableProject.js';
import {downloadCalculationFile} from './calculationArchive.js';
import {reviseEngineeringProject} from '../../../src/engine/project/engineeringProject.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderPortableProject(n3){
 const p=n3.sourceMode==='editableRoute'?n3.portableProject:null;
 return `<details class="bundle-card" data-n3-section="portable-project"><summary><strong>Engineering project</strong></summary><button type="button" data-portable-capture>Create editable project from source</button> <button type="button" data-portable-open>Open project JSON</button> <label>Analytical sample <select data-industrial-sample><option value="process">Pump/header/vessel — valve, tee, reducer</option><option value="rack">Two-line rack — shared bent loads</option><option value="loop">Closed 3D loop — released junction</option></select></label><button type="button" data-industrial-open>Open editable sample</button><input type="file" accept=".json,application/json" data-portable-file hidden>${p?`<label>Project name <input data-portable-name value="${esc(p.name)}"></label> Revision ${esc(p.revision)} <button type="button" data-portable-save>Export project JSON</button><p>Catalog: ${Array.isArray(n3.projectCatalogRows)?n3.projectCatalogRows.length+' captured rows':'live'}.</p><button type="button" data-portable-refresh-catalog>Refresh common catalog from live sources</button>${n3.projectCaseSpec?`<label>Explicit case definitions and ranges (JSON) <textarea rows="8" data-portable-cases style="width:100%">${esc(n3.projectCaseDraft??JSON.stringify(n3.projectCaseSpec,null,2))}</textarea></label><p>These case definitions own the case settings. Visible common input changes update only changed fields across resolved cases; the boundary editor targets a named case or all cases. Edit full definitions here or switch to local case editor.</p><div data-captured-case-list>${n3.projectCaseSpec.cases.map(c=>'<p>'+esc(c.id)+' <button type="button" data-portable-remove-case="'+esc(c.id)+'">Remove captured case</button></p>').join('')}</div><button type="button" data-portable-local-cases>Use local case editor</button>`:''}`:''}${p&&n3.retainedProjectCaseSpec&&!n3.projectCaseSpec?'<button type="button" data-portable-restore-cases>Restore retained captured case definitions</button>':''}${n3.projectMessage?'<p class="muted" role="status">'+esc(n3.projectMessage)+'</p>':''}</details>`;
}
export function bindPortableProject(host,n3,context,actions){
 const publish=patch=>actions.updateNetwork3d?.(patch),message=e=>publish({projectMessage:e.message});
 host.querySelector('[data-portable-capture]')?.addEventListener('click',()=>{try{
  const id='P-'+globalThis.crypto.randomUUID(),p=capturePortableProject({id,name:'Engineering project',n3,...context});publish(openPortableProject(p));
 }catch(e){message(e);}});
 host.querySelector('[data-industrial-open]')?.addEventListener('click',()=>{try{const id=host.querySelector('[data-industrial-sample]')?.value;publish(openPortableProject(industrialSample(id,'P-'+globalThis.crypto.randomUUID())));}catch(e){message(e);}});
 host.querySelector('[data-portable-open]')?.addEventListener('click',()=>host.querySelector('[data-portable-file]')?.click());
 host.querySelector('[data-portable-file]')?.addEventListener('change',async e=>{try{const file=e.target.files?.[0];if(file)publish(openPortableProject(await file.text()));}catch(err){message(err);}});
 host.querySelector('[data-portable-save]')?.addEventListener('click',()=>{try{const p=portableExport(n3);downloadCalculationFile(String(p.name??p.id).replace(/[^a-zA-Z0-9_-]+/g,'_')+'.engineering.json',JSON.stringify(p,null,2),'application/json');}catch(err){message(err);}});
 host.querySelector('[data-portable-name]')?.addEventListener('change',e=>{try{publish({portableProject:reviseEngineeringProject(n3.portableProject,{name:e.target.value})});}catch(err){message(err);}});
 host.querySelector('[data-portable-cases]')?.addEventListener('change',e=>publish(updateProjectCases(n3,e.target.value)));
 host.querySelector('[data-portable-restore-cases]')?.addEventListener('click',()=>{try{publish(localCaseModePatch(n3,true));}catch(e){message(e);}});
 host.querySelectorAll('[data-portable-remove-case]').forEach(el=>el.addEventListener('click',()=>{try{publish(removeCapturedCasePatch(n3,el.dataset.portableRemoveCase));}catch(e){message(e);}}));
 host.querySelector('[data-portable-local-cases]')?.addEventListener('click',()=>publish(localCaseModePatch(n3)));
 host.querySelector('[data-portable-refresh-catalog]')?.addEventListener('click',()=>{context.refreshCatalog?.();publish(portableCatalogRefreshPatch(n3));});
}
