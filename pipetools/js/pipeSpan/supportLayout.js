// Edits retain restraint ownership by remapping existing identities, never by
// transferring a deleted support's settings to the next ordinal.
const id=i=>i===0?'S1 (Anchor)':'S'+(i+1);
export function editSupportLayout(model,input,edit){
  const list=model.supports.map(s=>({old:s.siteId,x:s.chainageMm,props:{twoWay:s.twoWay,...(input.supportOverrides?.[s.siteId]??{})}}));
  const x=edit.chainageMm;
  const index=list.findIndex(s=>s.old===edit.siteId);
  if(edit.type==='REMOVE'){if(index<0)throw Error('Select a support first.');list.splice(index,1);}
  else {
    if(model.geometryValid===false)throw Error('Enter valid span lengths to locate supports on the pipe.');
    if(!Number.isFinite(x)||x<0||x>model.endMm)throw Error('Support chainage must lie within the declared pipe.');
    if(edit.type==='MOVE'){if(index<0)throw Error('Select a support first.');list[index].x=x;}
    else if(edit.type==='ADD')list.push({old:null,x,props:{twoWay:false}});
    else throw Error('Unknown support edit.');
  }
  list.sort((a,b)=>a.x-b.x);
  if(list.some((s,i)=>i&&s.x===list[i-1].x))throw Error('Coincident supports need an explicit shared-restraint model.');
  const supportOverrides=Object.fromEntries(list.map((s,i)=>[id(i),s.props]));
  return {supportLayoutMode:'EXPLICIT',supportPositionsCsv:list.map(s=>String(s.x/1000)).join(','),supportOverrides};
}
