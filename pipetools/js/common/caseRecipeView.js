import {caseFamilies} from '../../../src/engine/frame/caseFamilies.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const input=(key,label,type='text')=>'<label>'+esc(label)+'<input data-recipe-field="'+key+'" type="'+type+'" '+(type==='number'?'step="any"':'')+'></label>';
const select=(key,label,values)=>'<label>'+esc(label)+'<select data-recipe-field="'+key+'"><option value="">Choose / unspecified</option>'+values.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join('')+'</select></label>';
const section=(kind,label,body)=>'<details data-native-recipe="'+kind+'"><summary>'+label+'</summary><div class="bundle-form-grid">'+body+'</div><button type="button" data-recipe-apply>Append native definition</button><p role="status" data-recipe-status></p></details>';
export function renderCaseRecipes(ids,{captured=false,ranges=[],families=true}={}){
 return (families?section('family','Generate native case family',input('id','Unique case ID / prefix')+select('family','Family',caseFamilies)+(captured?select('reference','Inherit physical inputs from exact captured case',ids):'')+input('pressureMPa','Pressure MPa','number')+input('fluidDensityOverrideKgM3','Fluid density kg/m³','number')+select('pressureAxialBasis','Axial pressure ownership',['MEMBRANE','ALREADY_IN_FRAME','CLOSED_END_EXTENSION','OPEN_END','UNSPECIFIED'])+input('accelerationPlus','Occasional + total XYZ mm/s²')+input('accelerationMinus','Occasional − total XYZ mm/s²')):'')+section('range','Append signed endpoint range',input('id','Unique range ID')+select('from','From case',ids)+select('to','To case',ids)+input('allowableMPa','Explicit allowable MPa','number')+select('displacementOnly','Displacement-only declaration',['false','true'])+'<p>Signed endpoint arithmetic; actual physical basis is checked by the existing solver. No assumed allowable.</p>'+ranges.map(r=>'<p>'+esc(r.id)+' · '+esc(r.from)+' → '+esc(r.to)+' <button type="button" data-recipe-remove="'+esc(r.id)+'">Remove range</button></p>').join(''));
}
export function bindCaseRecipes(host,apply,remove){
 host.querySelectorAll('[data-native-recipe]').forEach(root=>{
  root.querySelector('[data-recipe-apply]')?.addEventListener('click',()=>{const values=Object.fromEntries([...root.querySelectorAll('[data-recipe-field]')].map(el=>[el.dataset.recipeField,el.value]));try{apply(root.dataset.nativeRecipe,values);}catch(e){root.querySelector('[data-recipe-status]').textContent=e.message+' Prior input retained.';}});
  root.querySelectorAll('[data-recipe-remove]').forEach(el=>el.addEventListener('click',()=>remove?.(el.dataset.recipeRemove)));
 });
}
