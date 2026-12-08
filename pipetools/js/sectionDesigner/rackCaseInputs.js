import {esc} from './units.js';
const cats=['OPERATING','SUSTAINED','OCCASIONAL','HYDROTEST'];
const num=(key,v)=>`<input type="number" step="any" data-rack-case="${key}" value="${esc(v??'')}">`;
export function renderRackCaseInputs(sd){
 const cases=sd.globalSettings?.rackCases??[];
 return `<div class="sd-struct-card"><h5>Rack load-case inputs</h5><p>Blank fields inherit each line's properties and base settings. Modal calculation is optional for each case. Cases do not infer pressure thrust; actual pressure boundaries require a network model.</p><div class="bundle-table-scroll"><table class="sd-table"><thead><tr><th>ID</th><th>Category</th><th>Thermal</th><th>Temperature °F</th><th>Fluid kg/m³</th><th>Ax mm/s²</th><th>Ay mm/s²</th><th>Az mm/s²</th><th>Modes</th><th></th></tr></thead><tbody>${cases.map((c,i)=>{const s=c.settings??{},a=s.accelerationMmS2??[],modal=s.modalAnalysis;return `<tr data-rack-case-row="${i}"><td>${esc(c.id)}</td><td><select data-rack-case="category">${cats.map(k=>`<option ${k===c.category?'selected':''}>${k}</option>`).join('')}</select></td><td><input type="checkbox" data-rack-case="thermalEnabled" ${s.thermalEnabled!==false?'checked':''}></td><td>${num('tOperateOverrideF',s.tOperateOverrideF)}</td><td>${num('fluidDensityOverrideKgM3',s.fluidDensityOverrideKgM3)}</td><td>${num('ax',a[0])}</td><td>${num('ay',a[1])}</td><td>${num('az',a[2])}</td><td>${num('modes',modal===true?6:modal?.count)}</td><td><button type="button" data-rack-case-remove="${i}">Remove</button></td></tr>`;}).join('')}</tbody></table></div><button type="button" data-rack-case-add>Add case</button></div>`;
}
export function updateRackCase(c,key,value,baseAcceleration){
 if(key==='category')return {...c,category:value};
 const s={...c.settings};
 if(['ax','ay','az'].includes(key)){
  const a=[...(s.accelerationMmS2??baseAcceleration??[0,0,-9806.65])];a[['ax','ay','az'].indexOf(key)]=value;
  if(a.every(v=>v==null))delete s.accelerationMmS2;else s.accelerationMmS2=a;
 }else if(key==='modes'){if(value==null)delete s.modalAnalysis;else s.modalAnalysis={count:value};}
 else if(value==null)delete s[key];else s[key]=value;
 return {...c,settings:s};
}
export function bindRackCaseInputs(root,sd,onDispatch){
 const g=sd.globalSettings??{},cases=g.rackCases??[],patch=value=>onDispatch({type:'UPDATE_GLOBAL',key:'rackCases',value});
 root.querySelectorAll('[data-rack-case]').forEach(el=>el.addEventListener('change',()=>{const i=Number(el.closest('[data-rack-case-row]').dataset.rackCaseRow),v=el.type==='checkbox'?el.checked:el.type==='number'?(el.value===''?null:Number(el.value)):el.value;patch(cases.map((c,j)=>i===j?updateRackCase(c,el.dataset.rackCase,v,g.frameSettings?.accelerationMmS2??g.accelerationMmS2):c));}));
 root.querySelector('[data-rack-case-add]')?.addEventListener('click',()=>{let i=1;while(cases.some(c=>c.id==='CASE'+i))i++;patch([...cases,{id:'CASE'+i,category:'OPERATING',settings:{thermalEnabled:true}}]);});
 root.querySelectorAll('[data-rack-case-remove]').forEach(el=>el.addEventListener('click',()=>patch(cases.filter((_,i)=>i!==Number(el.dataset.rackCaseRemove)))));
}
