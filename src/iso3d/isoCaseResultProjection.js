import { projectIsoSolveResult } from './isoResultProjection.js';

const finiteVector = value=>Array.isArray(value)&&value.length===6&&value.every(Number.isFinite);
const diff = (a,b)=>a.map((value,i)=>value-b[i]);
const contactModes = frame => Object.fromEntries((frame?.contact?.records??[]).map(row=>[row.id,row.mode]));

export function isoRangeNodeResults(from,to) {
  const a=from?.nodeResults??{}, b=to?.nodeResults??{};
  const ids=Object.keys(a);
  if (!ids.length||ids.length!==Object.keys(b).length||
    ids.some(id=>!finiteVector(a[id].displacement)||!finiteVector(b[id]?.displacement)||
      !finiteVector(a[id].reaction)||!finiteVector(b[id]?.reaction))) return null;
  return Object.fromEntries(ids.map(id=>[id,{
    displacement:diff(b[id].displacement,a[id].displacement),reaction:diff(b[id].reaction,a[id].reaction),
  }]));
}

function projectCase(out,definition,cases,ranges,baseSupportIds) {
  const {id,category,from,to,allowables}=definition;
  const isRange=Boolean(from);
  const raw=isRange?ranges[id]:cases[id];
  const supportIds=new Set(baseSupportIds);
  for (const key of isRange?[from,to]:[id]) {
    for (const [node,override] of Object.entries(cases[key]?.effectiveSettings?.nodeOverrides??{})) {
      if (override.restraint||override.springs||override.movement) supportIds.add(node);
    }
  }
  const cold=from&&cases[from]?.frame?.results;
  const hot=isRange?cases[to]?.frame?.results:raw?.frame?.results;
  const nodes=isRange?isoRangeNodeResults(cold,hot):hot?.nodeResults;
  const reason=definition.reason??(!raw?.members||!nodes||!Object.keys(nodes).length
    ? raw?.warnings?.join(' ') || (isRange?'Both endpoint states must solve with matching node and member DOFs.':'This case has no calculated frame.') : null);
  const base={caseId:id,category,from,to,allowables,reason};
  if (reason) return {...base,ok:false,status:'UNAVAILABLE',warnings:[reason]};
  const coldContact=isRange?contactModes(cold):null, hotContact=isRange?contactModes(hot):null;
  const supportChanges=isRange?[...new Set([...Object.keys(coldContact),...Object.keys(hotContact)])]
    .filter(key=>coldContact[key]!==hotContact[key]):[];
  const members=Object.values(raw.members);
  const allowableWarnings=Object.values(allowables).flatMap(a=>a.warnings);
  const endpointWarnings=isRange?[from,to].flatMap(key=>cases[key]?.frame?.warnings??[]):[];
  const warnings=new Set([...(raw.warnings??[]),...(raw.frame?.warnings??[]),...endpointWarnings,
    ...members.flatMap(m=>(m.nominalWarnings??m.warnings??[])),
    ...allowableWarnings]);
  if (supportChanges.length) warnings.add('Support contact changes between endpoints. Signed results use independently equilibrated states.');
  const status=raw.status==='FAILED'?'FAILED':allowableWarnings.length||supportChanges.length||raw.status!=='CALCULATED'?'PARTIAL':'CALCULATED';
  const result=projectIsoSolveResult({...out,status,warnings:[...warnings]},{
    frame:{...hot,nodeResults:nodes},members:raw.members,allowables,supportIds,
  });
  return {...result,...base,supportChanges,
    ...(isRange?{endpointContacts:{from:coldContact,to:hotContact},
      endpointReactions:Object.fromEntries([...supportIds].filter(node=>nodes[node]).map(node=>[node,{
        from:cold.nodeResults[node].reaction,to:hot.nodeResults[node].reaction,
      }]))}:{})};
}

export function projectIsoCaseResults(out) {
  const definitions=out?.raw?.isoCaseDefinitions;
  if (!definitions) return null;
  const {cases={},ranges={}}=out.raw.results??{};
  const supportIds=new Set((out.readiness?.geometry?.nodes??[]).filter(n=>n.restraint||
    Object.keys(n.meta?.restraint??{}).length||Object.keys(n.meta?.springs??{}).length||
    n.meta?.contacts?.length||Object.keys(n.meta?.movement??{}).length).map(n=>n.id));
  return Object.fromEntries(Object.values(definitions).map(def=>[def.id,projectCase(out,def,cases,ranges,supportIds)]));
}
