import {normalizeIdentities,identityNotice} from './physicalIdentity.js';
// Keep stable engineering identity separate from the legacy solver/display siteId.
const id=i=>i===0?'S1 (Anchor)':'S'+(i+1);
const validPositions=(xs,end)=>xs.every((x,i)=>Number.isFinite(x)&&x>=0&&x<=end&&(!i||x>xs[i-1]));
const uidFor=(s,i,input)=>s.supportUid??input.supportIdentityRecords?.find(q=>q.siteId===s.siteId&&q.chainageMm===s.chainageMm)?.uid??'support-'+(i+1);
function previousRaw(model,input){
  const stored=input.supportIdentityRecords;
  const current=model.supports.map((s,i)=>({siteId:s.siteId,x:s.chainageMm,uid:uidFor(s,i,input),props:{twoWay:s.twoWay,...(input.supportOverrides?.[s.siteId]??{})}}));
  if(!validPositions(current.map(s=>s.x),model.endMm)&&Array.isArray(stored))return stored.map(s=>({siteId:s.siteId,x:s.chainageMm,uid:s.uid,props:{...(input.supportOverrides?.[s.siteId]??{})}}));
  if(input.supportIdentityDraft&&Array.isArray(stored))return stored.map(s=>({siteId:s.siteId,x:s.chainageMm,uid:s.uid,props:{...(input.supportOverrides?.[s.siteId]??{})}}));
  return current;
}
function previous(model,input){const repaired=normalizeIdentities(previousRaw(model,input),'support','uid',input.supportIdentitySequence);repaired.rows.identityNotice=identityNotice(repaired.repairs);return repaired.rows;}
function emit(list,input,extra={}){
  let seq=Math.max(Number(input.supportIdentitySequence)||0,...list.map(s=>Number(/^support-(\d+)$/.exec(s.uid??'')?.[1])||0),...(input.supportIdentityRecords??[]).map(s=>Number(/^support-(\d+)$/.exec(s.uid??'')?.[1])||0));
  const normalized=normalizeIdentities(list,'support','uid',seq);seq=normalized.sequence;
  const supportIdentityRecords=normalized.rows.map((s,i)=>({siteId:id(i),uid:s.uid,chainageMm:s.x}));
  const supportOverrides=Object.fromEntries(list.map((s,i)=>[id(i),s.props]));
  return {supportLayoutMode:'EXPLICIT',supportPositionsCsv:list.map(s=>String(s.x/1000)).join(','),supportOverrides,supportIdentityRecords,supportIdentitySequence:seq,supportIdentityDraft:false,supportIdentityNotice:identityNotice(normalized.repairs)||list.identityNotice||input.supportIdentityNotice||'',...extra};
}
export function editSupportLayout(model,input,edit){
  const list=previous(model,input),x=edit.chainageMm,index=list.findIndex(s=>s.siteId===edit.siteId);
  if(edit.type==='REMOVE'){if(index<0)throw Error('Select a support first.');list.splice(index,1);}
  else {
    if(model.geometryValid===false)throw Error('Enter valid span lengths to locate supports on the pipe.');
    if(!Number.isFinite(x)||x<0||x>model.endMm)throw Error('Support chainage must lie within the declared pipe.');
    if(edit.type==='MOVE'){if(index<0)throw Error('Select a support first.');list[index].x=x;}
    else if(edit.type==='ADD')list.push({uid:null,x,props:{twoWay:false}});
    else throw Error('Unknown support edit.');
  }
  list.sort((a,b)=>a.x-b.x);
  if(list.some((s,i)=>i&&s.x===list[i-1].x))throw Error('Coincident supports need an explicit shared-restraint model.');
  return emit(list,input);
}
// Bulk text edits retain exact chainage matches; a unique one-to-one move
// retains identity. Ambiguous replacements never inherit restraint properties.
export function reconcileSupportChainages(model,input,raw){
  const old=previous(model,input),text=String(raw),xs=text.trim()?text.trim().split(/[,\s]+/).map(v=>Number(v)*1000):[];
  if(!validPositions(xs,model.endMm))return {...emit(old,input),supportPositionsCsv:text,supportIdentityDraft:true};
  const used=new Set(),next=xs.map(x=>{const match=old.find(s=>!used.has(s.uid)&&Math.abs(s.x-x)<1e-6);if(match){used.add(match.uid);return {...match,x};}return {uid:null,x,props:{twoWay:false}};});
  const remaining=old.filter(s=>!used.has(s.uid)),fresh=next.filter(s=>s.uid===null);
  if(remaining.length===1&&fresh.length===1){const s=fresh[0];s.uid=remaining[0].uid;s.props=remaining[0].props;}
  const ambiguous=remaining.length>0&&fresh.some(s=>s.uid===null);
  return emit(next,input,{supportPositionsCsv:text,supportIdentityNotice:[old.identityNotice,ambiguous?'Bulk support edit replaced unmatched identities; review restraint properties at newly entered positions.':''].filter(Boolean).join(' ')});
}

export function automaticSupportPositions(raw){
  const tokens=String(raw??'').trim().split(/[,\s]+/).filter(Boolean).map(Number);
  if(!tokens.length||tokens.some(x=>!Number.isFinite(x)||x<=0))return null;
  const xs=[0];for(const length of tokens){xs.push(xs.at(-1)+length*1000);if(!Number.isFinite(xs.at(-1)))return null;}
  return xs;
}
// Declared bays are stiffness zones; explicit support moves do not move them.
// A same-count automatic bay edit deliberately moves the corresponding supports.
export function reconcileAutomaticLayout(model,input,raw,reset=false){
  const old=previous(model,input),text=String(raw),xs=automaticSupportPositions(text);
  const automatic=input.supportLayoutMode!=='EXPLICIT'&&!String(input.supportPositionsCsv??'').trim();
  const extra={continuousSpansCsv:text,supportLayoutMode:'AUTO',supportPositionsCsv:''};
  if(!xs)return {...emit(old,input),...extra,supportIdentityDraft:true,supportLastValidSpansCsv:input.supportLastValidSpansCsv??model.spansCsv};
  let patch;
  if(automatic&&!reset&&old.length===xs.length){
    patch=emit(old.map((s,i)=>({...s,x:xs[i]})),input);
  }else{
    const limit=xs.at(-1)+Math.max(0,Number(model.overhangM)||0)*1000;
    patch=reconcileSupportChainages({...model,endMm:limit},input,xs.map(x=>x/1000).join(','));
    if(!old.length&&patch.supportOverrides['S1 (Anchor)'])patch.supportOverrides['S1 (Anchor)'].twoWay=true;
  }
  // Existing EI factors are tied to declared bays, not physical support ordinal.
  const oldXs=automaticSupportPositions(input.supportIdentityDraft?input.supportLastValidSpansCsv:model.spansCsv);
  const overrides=input.spanEIOverrides??{};
  if(oldXs&&oldXs.length!==xs.length){
    const oldEnds=[...oldXs],newEnds=[...xs],oh=Number(model.overhangM);
    if(oh>0){oldEnds.push(oldEnds.at(-1)+oh*1000);newEnds.push(newEnds.at(-1)+oh*1000);}
    const mapped={};
    for(let i=0;i<newEnds.length-1;i++){const j=oldEnds.findIndex((a,k)=>a===newEnds[i]&&oldEnds[k+1]===newEnds[i+1]);if(j>=0&&Object.hasOwn(overrides,j))mapped[i]=overrides[j];}
    patch.spanEIOverrides=mapped;
    if(Object.keys(mapped).length<Object.keys(overrides).length)patch.supportIdentityNotice=[patch.supportIdentityNotice,'Declared stiffness zones changed; unmatched EI overrides were not transferred.'].filter(Boolean).join(' ');
  }
  return {...patch,...extra,supportLastValidSpansCsv:text};
}

// Preserve physical identities/properties for retained supports in an alternative.
export function applyDesignLayout(model,input,positions,newProps){
 const old=previous(model,input),byUid=new Map(old.map(s=>[s.uid,s])),used=new Set();
 const next=positions.map(p=>{
   if(p.uid!=null){const s=byUid.get(p.uid);if(!s||used.has(p.uid))throw Error('Unknown or repeated support identity.');used.add(p.uid);return {...s,x:p.chainageMm};}
   return {uid:null,x:p.chainageMm,props:{...newProps}};
 }).sort((a,b)=>a.x-b.x);
 if(!validPositions(next.map(s=>s.x),model.endMm))throw Error('Invalid design support chainages.');
 return emit(next,input);
}
