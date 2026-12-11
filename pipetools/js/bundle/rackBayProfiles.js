// Explicit per-line/bay center fractions. Actual imported routes never receive schematic edits.
export function parseBayProfiles(project,text){
 const bays=project.globalSettings?.bays?.length?project.globalSettings.bays:[{id:'B1'}],profiles=new Map(),seen=new Set();
 for(const [i,raw] of String(text??'').split(/\r?\n/).entries()){
  if(!raw.trim()||raw.trim().startsWith('#'))continue;
  const [profile,bay,line,rawCenter,...extra]=raw.split(',').map(v=>v.trim());
  if(extra.length||!profile||!bay||!line||!rawCenter)throw Error('Bay profile row '+(i+1)+': profile,bay ID,line ID,center fraction.');
  if(!bays.some(b=>b.id===bay)||!project.lines?.some(l=>l.id===line&&!l.physicalRoute))throw Error('Unknown schematic bay/line '+bay+'/'+line);
  const center=Number(rawCenter);if(!Number.isFinite(center)||center<=0||center>=1)throw Error('Center fraction must be between 0 and 1.');
  const key=JSON.stringify([profile,bay,line]);if(seen.has(key))throw Error('Duplicate bay profile row '+bay+'/'+line);seen.add(key);
  const p=profiles.get(profile)??{id:profile,centers:{}};(p.centers[line]??={})[bay]=center;profiles.set(profile,p);
 }
 return [...profiles.values()];
}
export function applyBayCenters(project,centers={}){
 const bays=project.globalSettings?.bays?.length?project.globalSettings.bays:[{id:'B1'}];
 for(const [id,values] of Object.entries(centers)){
  if(!project.lines?.some(l=>l.id===id&&!l.physicalRoute))throw Error('Bay profile source unavailable: '+id);
  for(const [bay,v] of Object.entries(values))if(!bays.some(b=>b.id===bay)||!Number.isFinite(v)||v<=0||v>=1)throw Error('Invalid bay center '+id+'/'+bay);
 }
 return {...project,lines:project.lines.map(l=>!Object.hasOwn(centers,l.id)?l:{...l,loopOverrides:{...l.loopOverrides,bayCenterFractions:{...l.loopOverrides?.bayCenterFractions,...centers[l.id]}}})};
}
export function bayCenterViolations(bays,centers={}){
 const result=[];for(const [line,entries] of Object.entries(centers))for(const [bay,center] of Object.entries(entries)){
  const realized=bays.find(b=>b.id===bay)?.lines?.find(l=>l.id===line)?.centerFraction;
  if(!Number.isFinite(realized)||Math.abs(realized-center)>1e-9)result.push(line+'/'+bay+': requested loop center not realized');
 }return result;
}
export const describeBayCenters=centers=>Object.entries(centers??{}).flatMap(([line,bays])=>Object.entries(bays).map(([bay,v])=>line+'/'+bay+': center '+(v*100).toPrecision(4)+'%'));

export function editBayCenter(project,lineId,bayId,raw){
 const line=project.lines.find(l=>l.id===lineId&&!l.physicalRoute);if(!line)throw Error('Schematic source unavailable.');
 const bays=project.globalSettings?.bays?.length?project.globalSettings.bays:[{id:'B1'}];if(!bays.some(b=>b.id===bayId))throw Error('Bay unavailable.');
 const values={...line.loopOverrides?.bayCenterFractions},s=String(raw??'').trim();if(!s)delete values[bayId];else{const n=Number(s);if(!Number.isFinite(n)||n<=0||n>=1)throw Error('Center fraction must be between 0 and 1.');values[bayId]=n;}
 const loopOverrides={...line.loopOverrides};if(Object.keys(values).length)loopOverrides.bayCenterFractions=values;else delete loopOverrides.bayCenterFractions;return loopOverrides;
}
