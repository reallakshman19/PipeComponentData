// Reuse the last static analysis only while all numerical inputs and immutable
// catalog record references remain unchanged. View selection never owns solver state.
export const sameCatalogRows=(a,b)=>a.length===b.length&&a.every((r,i)=>r===b[i]);
export const solverInputKey=(method,payload)=>JSON.stringify([method,payload],(k,v)=>k==='componentRows'?undefined:v);
export function createStaticSolveCache(solve){
 const byOwner=new WeakMap();
 return (owner,method,payload,rows=[])=>{
  const key=solverInputKey(method,payload);
  const old=byOwner.get(owner);
  if(old?.key===key&&sameCatalogRows(old.rows,rows))return {result:old.result,reused:true,elapsedMs:0};
  const start=performance.now(),result=solve(method,payload,{assets:{componentRows:rows}}),elapsedMs=performance.now()-start;
  byOwner.set(owner,{key,rows:[...rows],result});
  return {result,reused:false,elapsedMs};
 };
}
