// All managed dimension values use a single rendered em size, including transformed source groups.
// Search the whole drawing, never an independent per-label size. Original CAD remains untouched.
export function renderedFontPx(node){
 const m=node.getScreenCTM(),font=parseFloat(getComputedStyle(node).fontSize);
 return m&&font>0?font*Math.hypot(m.c,m.d):0;
}
export function sharedFontSearch(target,accept){
 if(!(target>0))return null;
 let upper=target;
 for(let step=0;step<=20;step++){
  const candidate=target*Math.pow(.82,step);
  if(accept(candidate)){
   let lower=candidate;
   // The admissible intervals need not be monotone; preserve the last proven candidate.
   for(let i=0;i<7&&upper-lower>.05;i++){
    const middle=(lower+upper)/2;
    if(accept(middle))lower=middle;else upper=middle;
   }
   return lower;
  }
  upper=candidate;
 }
 return null;
}
// A sheet has at most 0.5 CSS px of additional line ink, distributed over all measured labels.
export function perLabelLineBudget(count){return .5/Math.max(1,count);}
export function fitSharedDimensionFont({nodes,target,family,weight,bounds,obstacles,lines,rect,overlapArea,outsideArea,lineClearance,size,restore}){
 const records=nodes.map(n=>({n,before:rect(n),scale:Math.hypot(n.getScreenCTM()?.c??0,n.getScreenCTM()?.d??0)}))
  .filter(x=>x.scale>0&&x.before.width>0&&x.before.height>0);
 if(!records.length)return {sizePx:null,count:0};
 const apply=px=>{
  for(const {n,scale} of records){
   n.style.setProperty('font-family',family,'important');
   n.style.setProperty('font-weight',weight,'important');
   size(n,px/scale);
  }
 };
 const accept=px=>{
  apply(px);
  const boxes=records.map(({n})=>rect(n));
  return records.every(({before},i)=>{
   const after=boxes[i];
   if(!(after.width>0&&after.height>0)||outsideArea(after,bounds)>outsideArea(before,bounds)+.25)return false;
   if(obstacles.some(b=>overlapArea(after,b)>overlapArea(before,b)+.25))return false;
   if(!lineClearance(before,after,lines,perLabelLineBudget(records.length)))return false;
   for(let j=0;j<i;j++)if(overlapArea(after,boxes[j])>overlapArea(before,records[j].before)+.25)return false;
   return true;
  });
 };
 const chosen=sharedFontSearch(target,accept);
 if(chosen==null){for(const {n} of records)restore(n);return {sizePx:null,count:records.length};}
 apply(chosen);
 return {sizePx:chosen,count:records.length};
}
