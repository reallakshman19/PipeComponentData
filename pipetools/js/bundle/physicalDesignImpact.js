// Explicit affected identities and actual case references; no automatic load reassociation.
import {rackLineCaseSpec} from '../../../src/engine/rack/caseSelection.js';
import {physicalRackRoute} from '../../../src/engine/rack/physicalRoute.js';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function physicalDesignImpact(before,after,edits=[],assets={}){
 const records=[];
 for(const lineId of new Set(edits.map(e=>e.lineId))){
  const a=before.lines.find(l=>l.id===lineId),b=after.lines.find(l=>l.id===lineId);
  const g=physicalRackRoute(a)?.geometry,h=physicalRackRoute(b)?.geometry;if(!g||!h)continue;
  const pn=new Map(g.nodes.map(n=>[n.id,n])),nn=new Map(h.nodes.map(n=>[n.id,n]));
  const nodes=new Set([...pn.keys(),...nn.keys()].filter(id=>!same(pn.get(id),nn.get(id))));
  const moved=new Set([...nodes].filter(id=>['x','y','z'].some(k=>pn.get(id)?.[k]!==nn.get(id)?.[k])));
  const pm=new Map(g.segments.map(s=>[s.id,s])),nm=new Map(h.segments.map(s=>[s.id,s]));
  const ids=new Set([...pm.keys(),...nm.keys()].filter(id=>{const s=pm.get(id);return !same(s,nm.get(id))||moved.has(s?.startNodeId)||moved.has(s?.endNodeId);}));
  const members=[...ids].map(id=>{const p=pm.get(id),q=nm.get(id);return {id,family:p?.type??q?.type??'UNKNOWN',beforeOwner:p?.meta?.massOwnerId??null,afterOwner:q?.meta?.massOwnerId??null,arcLost:!!p?.meta?.arc&&!q?.meta?.arc,removed:!q};});
  const references=[],seen=new Map(),add=(caseId,type,id,field,phase)=>{const k=JSON.stringify([caseId,type,id,field]);let r=seen.get(k);if(!r){r={caseId,type,id,field,before:false,after:false};seen.set(k,r);references.push(r);}r[phase]=true;};
  const specs={before:rackLineCaseSpec(before,lineId,g,assets),after:rackLineCaseSpec(after,lineId,h,assets)};
  for(const [phase,spec] of Object.entries(specs))for(const c of spec.cases){const s=c.settings??{};
   for(const [field,set] of [['nodeOverrides',nodes],['memberCaseOverrides',ids],['pressureOverrides',ids]])for(const id of Object.keys(s[field]??{}))if(set.has(id))add(c.id,field==='nodeOverrides'?'node':'member',id,field,phase);
   for(const field of ['nodeLoadTerms','pressureSurfaces','contacts','nozzleDefinitions'])for(const item of Array.isArray(s[field])?s[field]:[]){if(nodes.has(item.nodeId))add(c.id,'node',item.nodeId,field,phase);for(const k of ['segmentId','memberId'])if(ids.has(item[k]))add(c.id,'member',item[k],field,phase);}
  }
  const nodeChanges=[...nodes].map(id=>{const p=pn.get(id),q=nn.get(id),ownerFields=['rackGroup','supportRecordId','supportIdentity'];return {id,removed:!q,ownerChanged:ownerFields.some(k=>p?.meta?.[k]!==q?.meta?.[k])};});
  records.push({lineId,nodes:[...nodes],nodeChanges,members,references,warnings:[...new Set([...(h.warnings??[]).filter(w=>!(g.warnings??[]).includes(w)),...specs.before.warnings,...specs.after.warnings])]});
 }return records;
}
export function impactWarnings(records){return records.flatMap(r=>[
 ...r.members.filter(m=>m.arcLost).map(m=>r.lineId+'/'+m.id+': prior arc no longer realized; redefine arc in owner editor.'),
 ...r.members.filter(m=>m.beforeOwner&&m.beforeOwner!==m.afterOwner).map(m=>r.lineId+'/'+m.id+': physical ownership changed; review mass/catalog basis.'),
 ...r.references.map(x=>r.lineId+'/'+x.id+' / '+x.caseId+': review '+x.field+' on edited '+x.type+' ('+(x.before&&x.after?'retained':x.before?'prior reference absent after edit':'new reference')+').'),...r.warnings]);}

 // A recalculated coordinate change alone is a recorded impact, not missing source data.
 // Keep actual affected load/support/catalog identities and unresolved arcs visible.
export function unresolvedPhysicalImpact(records=[]){
 return records.flatMap(r=>[
  ...(r.nodeChanges??[]).filter(n=>n.removed||n.ownerChanged).map(n=>r.lineId+'/'+n.id+': physical boundary identity removed or changed.'),
  ...(r.members??[]).filter(m=>m.removed).map(m=>r.lineId+'/'+m.id+': member removed; review source associations.'),
  ...impactWarnings([r])
 ]);
}
