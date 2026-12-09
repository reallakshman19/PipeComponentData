import {immutableCatalogSnapshot} from './solveCache.js';
import {loadComponentRows} from '../loaders/componentLoader.js';
import {buildComponentUrls} from '../loaders/catalogLoader.js';
const allowed=new Set(['PIPE','VALVE','FLANGE','FITTING','REDUCER','OLET','GASKET','SUPPORT']);
export function requiredCatalogFamilies(geometry){
 const families=new Set();
 for(const s of geometry.segments??[]){const t=String(s.type??'').toUpperCase(),m=s.meta??{},family=['ELBOW','BEND','TEE','ARC'].includes(t)?'FITTING':t;
  for(const f of [family,m.catalogRowId?.split('|')[0],m.massOwnerSpec?.catalogRowId?.split('|')[0],...((m.useCatalogSection===true||['REDUCER','ELBOW','BEND','ARC'].includes(t))?['PIPE']:[])])if(allowed.has(f))families.add(f);
 }
 return [...families].sort();
}
const cache=new WeakMap();
// Actual immutable load-entry revisions, independent of the last view's active families.
let revision=0;
export function networkCatalogIdentity(state){const c=cache.get(state);return [...(c?.entries??[])].map(([family,e])=>({family,signature:e.signature,revision:e.revision??0,loading:e.loading===true,retry:e.retry===true,issues:e.issues??[],conflicts:e.conflicts??0})).sort((a,b)=>a.family.localeCompare(b.family));}
export function networkCatalogState(state){const c=cache.get(state);return (c?.active??[]).map(f=>{const r=c.entries.get(f);return {family:f,loading:r?.loading===true,issues:r?.issues??[],conflicts:r?.conflicts??0};});}
export function retryNetworkCatalog(state,all=false){let c=cache.get(state);if(!c&&all){c={entries:new Map(),active:[]};cache.set(state,c);}if(c&&all)c.forceNext=true;if(c)for(const [key,r] of c.entries)if(all||!r.loading&&r.issues?.length)c.entries.set(key,{...r,rows:[],retry:true,force:true,revision:++revision});}
export function networkCatalogRows(state,geometry,rerender){
 let c=cache.get(state);if(!c){c={entries:new Map(),active:[]};cache.set(state,c);}
 const families=requiredCatalogFamilies(geometry);c.active=families;
 for(const family of families){
  const signature=JSON.stringify(buildComponentUrls('..',family,state.dbIndex)),previous=c.entries.get(family);
  if(previous?.signature===signature&&!previous.retry)continue;
  const same=previous?.signature===signature,entry={signature,rows:same&&!previous.retry?previous.rows:[],loading:true,retry:false,revision:++revision};
  c.entries.set(family,entry);
  void loadComponentRows(family,{root:'..',dbIndex:state.dbIndex,forceRefresh:c.forceNext===true||previous?.force===true}).then(r=>{
   if(c.entries.get(family)!==entry)return;
   c.entries.set(family,{signature,rows:r.rows??[],issues:r.issues??[],conflicts:r.metadata?.identityConflicts?.length??0,revision:++revision});if(c.active.includes(family))rerender?.();
  }).catch(e=>{if(c.entries.get(family)!==entry)return;c.entries.set(family,{signature,rows:entry.rows,issues:[{message:e.message}],revision:++revision});if(c.active.includes(family))rerender?.();});
 }
 c.forceNext=false;
 const identity=JSON.stringify(families.map(f=>[f,c.entries.get(f)?.revision??0]));
 if(c.combined?.identity!==identity)c.combined={identity,rows:immutableCatalogSnapshot(families.flatMap(f=>c.entries.get(f)?.rows??[]))};
 return c.combined.rows;
}
