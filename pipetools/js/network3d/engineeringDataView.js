import {repositoryInventory,readEngineeringData} from '../../../src/engine/props/engineeringData.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inv=repositoryInventory();
export function renderEngineeringData(settings={}){
 const data=settings.engineeringData;
 return '<details class="bundle-card" data-n3-section="engineering-data"><summary>Engineering material data — sources and exact identities</summary><p>Existing repository screening: '+inv.rowCount+' rows, '+inv.numeric+' numeric and '+inv.nulls+' unavailable cells. Source edition not independently reconciled.</p><p>Project registry: '+esc(data?.revision??'Not imported')+' · '+(data?.materials?.length??0)+' exact identities. Use the exact record ID in Material override. Source declarations are not independent verification.</p><label>Versioned material registry JSON<textarea rows="6" data-engineering-registry>'+esc(data?JSON.stringify(data,null,2):'')+'</textarea></label><button type="button" data-engineering-apply>Apply source registry</button> <button type="button" data-engineering-clear>Remove project registry</button><p role="status" data-engineering-import-status></p><p>Units: MPa, kg/m3, dimensionless strain and Poisson ratio; points use °F. Null cells are unavailable, no extrapolation. Strength and allowable data can be stored; not automatically used for code compliance.</p></details>';
}
export function bindEngineeringData(root,settings,patch){
 root.querySelector('[data-engineering-apply]')?.addEventListener('click',()=>{const status=root.querySelector('[data-engineering-import-status]');try{const {data,issues}=readEngineeringData(root.querySelector('[data-engineering-registry]').value);if(issues.length){status.textContent=issues.join('; ')+' — previous registry retained.';return;}patch({frameSettings:{...settings,engineeringData:data}});}catch(e){status.textContent=e.message+' — previous registry retained.';}});
 root.querySelector('[data-engineering-clear]')?.addEventListener('click',()=>{const {engineeringData,...rest}=settings;patch({frameSettings:rest});});
}
