// Reuse only when complete physical inputs and catalog contents remain unchanged.
// Shared external catalog data is serialized once; independent per-case rows are not erased.
export const sameCatalogRows=(a,b)=>a.length===b.length&&a.every((r,i)=>r===b[i]);
export const solverInputKey=(method,payload,rows=[])=>JSON.stringify([method,rows,payload],(k,v)=>k==='componentRows'&&Array.isArray(v)&&sameCatalogRows(v,rows)?{externalCatalog:true}:typeof v==='number'&&!Number.isFinite(v)?{nonfiniteNumber:String(v)}:v);
export function createStaticSolveCache(solve){
 const byOwner=new WeakMap();
 return (owner,method,payload,rows=[])=>{
  const key=solverInputKey(method,payload,rows);
  const old=byOwner.get(owner);
  if(old?.key===key)return {result:old.result,reused:true,elapsedMs:0};
  const start=performance.now(),result=solve(method,payload,{assets:{componentRows:rows}}),elapsedMs=performance.now()-start;
  byOwner.set(owner,{key,result});
  return {result,reused:false,elapsedMs};
 };
}
