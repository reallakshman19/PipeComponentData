// Keep stable engineering identity separate from the legacy solver/display siteId.
const id=i=>i===0?'S1 (Anchor)':'S'+(i+1);
const validPositions=(xs,end)=>xs.every((x,i)=>Number.isFinite(x)&&x>=0&&x<=end&&(!i||x>xs[i-1]));
const uidFor=(s,i,input)=>s.supportUid??input.supportIdentityRecords?.find(q=>q.siteId===s.siteId&&q.chainageMm===s.chainageMm)?.uid??'support-'+(i+1);
function previous(model,input){
  const stored=input.supportIdentityRecords;
  const current=model.supports.map((s,i)=>({siteId:s.siteId,x:s.chainageMm,uid:uidFor(s,i,input),props:{twoWay:s.twoWay,...(input.supportOverrides?.[s.siteId]??{})}}));
  if(!validPositions(current.map(s=>s.x),model.endMm)&&Array.isArray(stored))return stored.map(s=>({siteId:s.siteId,x:s.chainageMm,uid:s.uid,props:{...(input.supportOverrides?.[s.siteId]??{})}}));
  if(input.supportIdentityDraft&&Array.isArray(stored))return stored.map(s=>({siteId:s.siteId,x:s.chainageMm,uid:s.uid,props:{...(input.supportOverrides?.[s.siteId]??{})}}));
  return current;
}
function emit(list,input,extra={}){
  let seq=Math.max(Number(input.supportIdentitySequence)||0,...list.map(s=>Number(/^support-(\d+)$/.exec(s.uid??'')?.[1])||0),...(input.supportIdentityRecords??[]).map(s=>Number(/^support-(\d+)$/.exec(s.uid??'')?.[1])||0));
  const supportIdentityRecords=list.map((s,i)=>({siteId:id(i),uid:s.uid??'support-'+(++seq),chainageMm:s.x}));
  const supportOverrides=Object.fromEntries(list.map((s,i)=>[id(i),s.props]));
  return {supportLayoutMode:'EXPLICIT',supportPositionsCsv:list.map(s=>String(s.x/1000)).join(','),supportOverrides,supportIdentityRecords,supportIdentitySequence:seq,supportIdentityDraft:false,supportIdentityNotice:'',...extra};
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
  return emit(next,input,{supportPositionsCsv:text,supportIdentityNotice:ambiguous?'Bulk support edit replaced unmatched identities; review restraint properties at newly entered positions.':''});
}
