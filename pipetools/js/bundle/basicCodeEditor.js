// Shared structured editor of the existing native specification, not a second state model.
import {appendCaseFamily,caseFamilies} from '../../../src/engine/frame/caseFamilies.js';
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const present=v=>v!==undefined&&v!==null&&v!=='';
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const categories=['OPERATING','SUSTAINED','OCCASIONAL','HYDROTEST'];
const caseFields=['pressureMPa','allowableMPa'],settingFields=['caseOperateF','caseInstallF','caseThermalStrain','comparisonModulusMPa','fluidDensityOverrideKgM3'];
const pressureFields=['allowableMPa','qualityFactor','weldStrengthFactor','coefficientY','corrosionMm','millTolerancePct'];
const propertyFields=['internalAllowanceMm','externalAllowanceMm','referenceModulusMPa','sustainedAllowableMPa','rangeAllowableMPa','occasionalAllowableMPa',...['sustained','range'].flatMap(p=>['Axial','InPlane','OutOfPlane','Torsion'].map(k=>p+k))];
function numberPatch(values,keys,prefix=''){
 const out={};for(const k of keys){const v=values[prefix+k];if(!present(v))continue;const n=Number(v);if(!Number.isFinite(n))throw Error(k+' must be finite.');out[k]=n;}return out;
}
function textPatch(values,keys){return Object.fromEntries(keys.filter(k=>present(values[k])).map(k=>[k,String(values[k]).trim()]));}
const bool=(v,k)=>v===true||v==='true'?true:v===false||v==='false'?false:undefined;
function updateRow(rows,id,patch){const old=rows.find(x=>x.id===id);return old?rows.map(x=>x.id===id?{...x,...patch}:x):[...rows,{id,...patch}];}
export function patchBasicCaseSpec(text,kind,values){
 const spec=text?.trim()?JSON.parse(text):{cases:[],ranges:[],codeProperties:{}};
 if(!object(spec)||!Array.isArray(spec.cases??[])||!Array.isArray(spec.ranges??[])||!object(spec.codeProperties??{}))throw Error('Existing native specification is not a case object; correct the JSON without losing the original.');
 const edition=values.edition||spec.edition;if(!edition)throw Error('Select nominal linear static or the equation edition explicitly.');
 if(spec.edition&&spec.edition!==edition)throw Error('Changing the edition requires reviewing the existing source properties in native JSON.');
 const next={...spec,edition,cases:spec.cases??[],ranges:spec.ranges??[],codeProperties:spec.codeProperties??{}};
 const id=String(values.id??'').trim();if(!id)throw Error('Enter an exact case, range or member ID.');
 if(kind==='family'){
  next.cases=appendCaseFamily(next.cases,values);
 }else if(kind==='case'){
  const old=next.cases.find(c=>c.id===id)??{},category=values.category||old.category;
  if(!categories.includes(category))throw Error('Select the actual case category.');
  const settings={...old.settings,...numberPatch(values,settingFields)};
  const accel=numberPatch(values,['ax','ay','az']);
  if(Object.keys(accel).length)settings.accelerationMmS2=['ax','ay','az'].map((k,i)=>accel[k]??old.settings?.accelerationMmS2?.[i]??null);
  if(present(values.thermalEnabled))settings.thermalEnabled=bool(values.thermalEnabled);
  const patch={category,...numberPatch(values,caseFields),...textPatch(values,['pressureAxialBasis']),settings};
  if(present(values.occasionalIncludesSustained))patch.occasionalIncludesSustained=bool(values.occasionalIncludesSustained);
  const pd={...numberPatch(values,pressureFields,'pd_'),...(present(values.pd_source)?{source:String(values.pd_source).trim()}:{})};
  if(Object.keys(pd).length)patch.pressureDesign={...old.pressureDesign,...pd};
  next.cases=updateRow(next.cases,id,patch);
 }else if(kind==='member'){
  next.codeProperties={...next.codeProperties,[id]:{...next.codeProperties[id],edition,...textPatch(values,['material','allowableSource','factorSource']),...numberPatch(values,propertyFields)}};
 }else if(kind==='range'){
  const old=next.ranges.find(r=>r.id===id)??{},from=values.from||old.from,to=values.to||old.to,ids=new Set(next.cases.map(c=>c.id));
  if(!ids.has(from)||!ids.has(to)||from===to)throw Error('Select two distinct existing case IDs.');
  next.ranges=updateRow(next.ranges,id,{from,to,...numberPatch(values,['allowableMPa']),...(present(values.displacementOnly)?{displacementOnly:bool(values.displacementOnly)}:{})});
 }else throw Error('Unknown structured input group.');
 return JSON.stringify(next,null,2);
}
const options=(items,value='')=>'<option value="">Select / retain</option>'+items.map(v=>'<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(v)+'</option>').join('');
const input=(key,label,type='text')=>'<label>'+esc(label)+'<input data-code-field="'+esc(key)+'" type="'+type+'" '+(type==='number'?'step="any"':'')+'></label>';
const select=(key,label,items,value='')=>'<label>'+esc(label)+'<select data-code-field="'+esc(key)+'">'+options(items,value)+'</select></label>';
const nums=(keys,prefix='')=>keys.map(k=>input(prefix+k,k,'number')).join('');
const group=(kind,title,body)=>'<details data-code-group="'+kind+'"><summary>'+title+'</summary><div class="bundle-form-grid">'+body+'</div><button type="button" data-code-apply>Apply '+kind+' input</button><p role="status" data-code-status></p></details>';
export function renderStructuredCodeInputs(text){
 let spec={};try{spec=JSON.parse(text||'{}')??{};}catch{}
 const ids=(Array.isArray(spec.cases)?spec.cases:[]).map(c=>c.id),members=Object.keys(spec.codeProperties??{});
 return '<div data-code-structured><p class="muted">Add or update by exact ID; blank fields retain existing values or remain unspecified. To remove individual fields or use advanced native settings, edit the JSON below.</p>'+select('edition','Calculation / equation basis',['NOMINAL_LINEAR_STATIC','ASME B31.3-2022'],spec.edition)+
 group('family','Generate native load-case family',input('id','Unique case ID / prefix')+select('family','Case family',caseFamilies)+nums(['pressureMPa','fluidDensityOverrideKgM3'])+select('pressureAxialBasis','Axial pressure basis',['MEMBRANE','ALREADY_IN_FRAME','CLOSED_END_EXTENSION','OPEN_END','UNSPECIFIED'])+input('accelerationPlus','Occasional + total acceleration X,Y,Z mm/s²')+input('accelerationMinus','Occasional − total acceleration X,Y,Z mm/s²')+'<p>Operating and filled retain source temperature; sustained, empty, hydrotest and occasional recipes explicitly exclude thermal strain. Edit generated cases for other actual states. No automatic allowable or pressure load factor.</p>')+
 group('case','Load case and pressure design',input('id','Case ID (existing: '+ids.join(', ')+')')+select('category','Category',categories)+nums(caseFields)+nums(settingFields)+nums(['ax','ay','az'])+select('thermalEnabled','Thermal loading',['true','false'])+select('pressureAxialBasis','Pressure stress ownership',['MEMBRANE','ALREADY_IN_FRAME','CLOSED_END_EXTENSION','OPEN_END','UNSPECIFIED'])+select('occasionalIncludesSustained','Occasional includes sustained',['true','false'])+nums(pressureFields,'pd_')+input('pd_source','Pressure factors source / edition'))+
 group('member','Component allowable and stress indices',input('id','Exact member ID (existing: '+members.join(', ')+')')+input('material','Exact material / product form')+input('allowableSource','Allowable source')+input('factorSource','Stress index source')+nums(propertyFields))+
 group('range','Signed displacement range',input('id','Range ID')+select('from','From case',ids)+select('to','To case',ids)+input('allowableMPa','Range allowable MPa','number')+select('displacementOnly','Displacement-only basis',['true','false']))+'</div>';
}
// Transient presentation drafts only. The native textarea remains the sole
// committed engineering specification; owner and exact JSON basis isolate edits.
const editorMemory=new WeakMap();
const rawSelector='[data-loop-code-spec],[data-rack-code-spec],[data-simp-code-spec]';
const ownerMemory=owner=>{let m=editorMemory.get(owner);if(!m){m={drafts:new Map(),focus:null};editorMemory.set(owner,m);}return m;};
const editorKey=raw=>raw.hasAttribute('data-rack-code-spec')?'rack:'+raw.dataset.rackCodeSpec:raw.hasAttribute('data-loop-code-spec')?'loop':'simplified';
const fieldKey=el=>(el.closest('[data-code-group]')?.dataset.codeGroup??'root')+':'+el.dataset.codeField;
const fields=root=>[...root.querySelectorAll('[data-code-field]')];
const groups=root=>[...root.querySelectorAll('[data-code-group]')];
const rawFor=root=>root.parentElement.querySelector(rawSelector);
export function captureStructuredCodeFocus(host,owner){
 const m=ownerMemory(owner),el=host.ownerDocument.activeElement,root=el?.closest('[data-code-structured]'),raw=root&&host.contains(root)?rawFor(root):null;
 m.focus=raw&&el.hasAttribute('data-code-field')?{key:editorKey(raw),base:raw.value,field:fieldKey(el),start:el.selectionStart,end:el.selectionEnd}:null;
}
export function bindStructuredCodeInputs(host,owner=host){
 const m=ownerMemory(owner);
 host.querySelectorAll('[data-code-structured]').forEach(root=>{
  const raw=rawFor(root);
  if(!raw)return;
  const key=editorKey(raw),old=m.drafts.get(key),saved=old?.base===raw.value?old:null;
  if(old&&!saved)m.drafts.delete(key);
  if(saved){
   for(const el of fields(root))if(Object.hasOwn(saved.values,fieldKey(el)))el.value=saved.values[fieldKey(el)];
   for(const group of groups(root)){group.open=saved.open[group.dataset.codeGroup]===true;const status=group.querySelector('[data-code-status]');if(status)status.textContent=saved.status[group.dataset.codeGroup]??'';}
   root.parentElement.open=saved.editorOpen;
  }
  let applied=false;
  const remember=()=>{
   if(applied||!root.isConnected)return;
   m.drafts.set(key,{base:raw.value,values:Object.fromEntries(fields(root).map(el=>[fieldKey(el),el.value])),open:Object.fromEntries(groups(root).map(g=>[g.dataset.codeGroup,g.open])),status:Object.fromEntries(groups(root).map(g=>[g.dataset.codeGroup,g.querySelector('[data-code-status]')?.textContent??''])),editorOpen:root.parentElement.open});
  };
  // A direct native JSON change establishes a new editing basis. Never carry
  // structured values from the previous spec into it.
  raw.addEventListener('change',()=>{
   m.drafts.delete(key);
   if(applied)return;
   let edition='';try{edition=JSON.parse(raw.value||'{}')?.edition??'';}catch{}
   for(const el of fields(root))el.value=el.dataset.codeField==='edition'?edition:'';
   for(const g of groups(root)){const status=g.querySelector('[data-code-status]');if(status)status.textContent='';}
  });
  root.addEventListener('input',remember);
  root.addEventListener('change',remember);
  root.parentElement.addEventListener('toggle',remember);
  groups(root).forEach(group=>{
   group.addEventListener('toggle',remember);
   group.querySelector('[data-code-apply]')?.addEventListener('click',()=>{
    const status=group.querySelector('[data-code-status]'),values=Object.fromEntries([...group.querySelectorAll('[data-code-field]')].map(el=>[el.dataset.codeField,el.value]));
    values.edition=root.querySelector('[data-code-field="edition"]').value;
    try{const next=patchBasicCaseSpec(raw.value,group.dataset.codeGroup,values);applied=true;m.drafts.delete(key);raw.value=next;raw.dispatchEvent(new Event('change',{bubbles:true}));}catch(e){status.textContent=e.message+' Original input retained.';remember();}
   });
  });
  const focus=m.focus;
  if(focus?.key===key&&focus.base===raw.value){
   const el=fields(root).find(x=>fieldKey(x)===focus.field);
   if(el){el.focus({preventScroll:true});if(focus.start!=null&&typeof el.setSelectionRange==='function')el.setSelectionRange(focus.start,focus.end);}
  }
 });
 m.focus=null;
}
