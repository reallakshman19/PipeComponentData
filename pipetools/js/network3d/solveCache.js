// Exact content identity. Only owned immutable snapshots memoize catalog serialization.
const immutableKeys=new WeakMap();
const special=(k,v)=>typeof v==='number'&&!Number.isFinite(v)?{nonfiniteNumber:String(v)}:v;
export const sameCatalogRows=(a,b)=>a===b||a.length===b.length&&a.every((r,i)=>r===b[i]);
function freezeTree(v){if(v&&typeof v==='object'){for(const x of Object.values(v))freezeTree(x);Object.freeze(v);}return v;}
export function immutableCatalogSnapshot(rows){const copy=freezeTree(structuredClone(rows));immutableKeys.set(copy,JSON.stringify(copy,special));return copy;}
export const catalogContentKey=rows=>immutableKeys.get(rows)??JSON.stringify(rows,special);
export const solverInputKey=(method,payload,rows=[])=>JSON.stringify(method)+'|'+catalogContentKey(rows)+'|'+JSON.stringify(payload,(k,v)=>k==='componentRows'&&Array.isArray(v)&&sameCatalogRows(v,rows)?{externalCatalog:true}:special(k,v));
// Explicit paths retain independent case catalogs and real null/undefined values.
export function packSolverPayload(payload,rows){
 const paths=[];
 function visit(value,path){if(path.at(-1)==='componentRows'&&Array.isArray(value)&&sameCatalogRows(value,rows)){paths.push(path);return null;}
  if(Array.isArray(value))return value.map((v,i)=>visit(v,[...path,i]));
  if(value&&Object.getPrototypeOf(value)===Object.prototype)return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,visit(v,[...path,k])]));
  return value;
 }
 return {payload:visit(payload,[]),catalogPaths:paths};
}
export function restoreSolverPayload(payload,paths,rows){for(const path of paths??[]){let target=payload;for(const k of path.slice(0,-1))target=target[k];target[path.at(-1)]=rows;}return payload;}
export function createStaticSolveCache(solve){
 const byOwner=new WeakMap();
 const run=(owner,method,payload,rows=[],key=solverInputKey(method,payload,rows))=>{
  const old=byOwner.get(owner);if(old?.key===key)return {result:old.result,reused:true,elapsedMs:0};
  byOwner.delete(owner);const start=performance.now(),result=solve(method,payload,{assets:{componentRows:rows}}),elapsedMs=performance.now()-start;
  byOwner.set(owner,{key,result});return {result,reused:false,elapsedMs};
 };
 run.release=owner=>byOwner.delete(owner);return run;
}
