// Explicit alternative profiles in native feet. No implicit dimension or stiffness.
export const lineAlternativeFields=['H_ft','W_ft','guideLeftFt','guideRightFt'];
function choices(raw,key){
 const s=String(raw??'').trim();if(!s)return [{}];
 return s.split(/[,;\s]+/).filter(Boolean).map(t=>{
  if(t.toLowerCase()==='keep')return {};
  if(key.startsWith('guide')&&t.toLowerCase()==='none')return {[key]:null};
  const n=Number(t);if(!Number.isFinite(n)||n<0||key!=='H_ft'&&n===0)throw Error(key+': invalid '+t);return {[key]:n};
 });
}
export function lineAlternatives(project,drafts={},mode='profiles'){
 if(!['profiles','combinations'].includes(mode))throw Error('Unknown alternative mode.');
 const lists=Object.entries(drafts).filter(([,d])=>lineAlternativeFields.some(k=>String(d[k]??'').trim())).map(([id,d])=>{
  if(!(project.lines??[]).some(l=>l.id===id&&!l.physicalRoute))throw Error(id+': schematic line unavailable.');
  const cols=lineAlternativeFields.map(k=>choices(d[k],k));let options=[{}];
  if(mode==='profiles'){const n=Math.max(...cols.map(c=>c.length));if(cols.some(c=>c.length!==1&&c.length!==n))throw Error(id+': aligned profile lists need one or equal counts.');options=Array.from({length:n},(_,i)=>Object.assign({},...cols.map(c=>c[c.length===1?0:i])));}
  else return {id,columns:cols,count:cols.reduce((n,c)=>n*c.length,1)};
  return {id,options,count:options.length};
 });
 const count=mode==='profiles'?Math.max(1,...lists.map(l=>l.options.length)):lists.reduce((n,l)=>n*l.count,1);
 if(!Number.isSafeInteger(count))throw Error('Use aligned profiles for this alternative count.');
 if(mode==='profiles'&&lists.some(l=>l.options.length!==1&&l.options.length!==count))throw Error('Line profiles must have one or the same number of entries.');
 return {lists,count,mode};
}
export function* individualPatches(plan){
 const lists=plan?.lists??[];
 if(plan?.mode!=='combinations'){for(let i=0;i<(plan?.count??1);i++)yield Object.fromEntries(lists.map(l=>[l.id,l.options[l.options.length===1?0:i]]));return;}
 function* options(cols,i,p){if(i===cols.length){yield p;return;}for(const v of cols[i])yield* options(cols,i+1,{...p,...v});}
 function* walk(i,p){if(i===lists.length){yield p;return;}const l=lists[i];for(const v of options(l.columns,0,{}))yield* walk(i+1,{...p,[l.id]:v});}yield* walk(0,{});
}
export function rackLinePatches(patch){
 const common=Object.fromEntries([['H_ft',patch.height],['W_ft',patch.width]].filter(([,v])=>v!=null)),out=new Map();
 for(const id of patch.lineIds??[])if(Object.keys(common).length)out.set(id,{...common});
 for(const [id,c] of Object.entries(patch.individual??{})){const v={...out.get(id)};for(const k of lineAlternativeFields)if(Object.hasOwn(c,k))v[k]=c[k];if(Object.keys(v).length)out.set(id,v);}return out;
}
export const describeLinePatches=p=>[...rackLinePatches(p)].map(([id,v])=>id+': '+Object.entries(v).map(([k,n])=>k+' '+(n===null?'none':n+' ft')).join(', '));
