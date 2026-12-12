const keys=['H_ft','W_ft'];
const baysOf=p=>p.globalSettings?.bays?.length?p.globalSettings.bays:[{id:'B1'}];
function source(p,line,bay){const l=p.lines?.find(l=>l.id===line&&!l.physicalRoute);if(!l||!baysOf(p).some(b=>b.id===bay))throw Error('Unknown schematic line/bay '+line+'/'+bay);return l;}
function dimension(raw,key){const n=Number(raw);if(!Number.isFinite(n)||n<0||key==='W_ft'&&n===0)throw Error(key+' must be finite, '+(key==='H_ft'?'nonnegative':'positive'));return n;}
export function parseBayDimensions(project,text){
 const profiles=new Map(),seen=new Set();for(const [i,raw] of String(text??'').split(/\r?\n/).entries()){
  if(!raw.trim()||raw.trim().startsWith('#'))continue;
  const [name,bay,line,h,w,...extra]=raw.split(',').map(s=>s.trim());
  if(!name||!bay||!line||extra.length||!h&&!w)throw Error('Bay dimensions row '+(i+1)+': profile,bay,line,loop leg Y in ft,loop width X in ft. Blank inherits the source.');
  source(project,line,bay);const id=JSON.stringify([name,line,bay]);if(seen.has(id))throw Error('Duplicate bay dimension row '+line+'/'+bay);seen.add(id);
  const p=profiles.get(name)??{id:name,dimensions:{}};((p.dimensions[line]??={})[bay])={...(h?{H_ft:dimension(h,'H_ft')}:{}),...(w?{W_ft:dimension(w,'W_ft')}: {})};profiles.set(name,p);
 }return [...profiles.values()];
}
export function applyBayDimensions(project,dimensions={}){
 for(const [id,bays] of Object.entries(dimensions))for(const [bay,fields] of Object.entries(bays)){source(project,id,bay);for(const [k,v] of Object.entries(fields)){if(!keys.includes(k)||typeof v!=='number')throw Error('Invalid bay dimension '+k);dimension(v,k);}}
 return {...project,lines:project.lines.map(l=>{if(!Object.hasOwn(dimensions,l.id))return l;const map={...l.loopOverrides?.bayDimensions};for(const [bay,v] of Object.entries(dimensions[l.id]))map[bay]={...map[bay],...v};return {...l,loopOverrides:{...l.loopOverrides,bayDimensions:map}};})};
}
export function editBayDimension(project,id,bay,key,raw){
 const l=source(project,id,bay);if(!keys.includes(key))throw Error('Unknown bay dimension');
 const map={...l.loopOverrides?.bayDimensions},v={...map[bay]},s=String(raw??'').trim();if(s)v[key]=dimension(s,key);else delete v[key];if(Object.keys(v).length)map[bay]=v;else delete map[bay];const out={...l.loopOverrides};if(Object.keys(map).length)out.bayDimensions=map;else delete out.bayDimensions;return out;
}
export function bayDimensionViolations(bays,dimensions={}){
 const issues=[];for(const [id,rows] of Object.entries(dimensions))for(const [bay,fields] of Object.entries(rows)){const r=bays.find(b=>b.id===bay)?.lines.find(l=>l.id===id);for(const [k,v] of Object.entries(fields)){const actual=r?.[k==='H_ft'?'heightMm':'widthMm'];if(!Number.isFinite(actual)||Math.abs(actual-v*304.8)>1e-6*Math.max(1,v*304.8))issues.push(id+'/'+bay+'/'+k+': requested bay dimension not realized');}}return issues;
}
export const describeBayDimensions=d=>Object.entries(d??{}).flatMap(([id,bays])=>Object.entries(bays).map(([bay,fields])=>id+'/'+bay+': '+Object.entries(fields).map(([k,v])=>k+' '+v+' ft').join(', ')));
