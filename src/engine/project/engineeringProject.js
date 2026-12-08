// Portable engineering input file. Geometry may be incomplete and remains editable.
const clone=v=>JSON.parse(JSON.stringify(v));
const validId=v=>typeof v==='string'&&v.length>0&&!['__proto__','constructor','prototype'].includes(v);
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const SCHEMA='pipe-component-data.engineering-project';
export const ENGINEERING_PROJECT_VERSION=1;
export function inspectEngineeringProject(p){
  const warnings=[],g=p.geometry;
  const note=(code,message,entityId)=>warnings.push({severity:'WARNING',code,message,entityId});
  const nodes=new Set(),members=new Set(),nodeMap=new Map(g.nodes.map(n=>[n.id,n]));
  for(const n of g.nodes){
    if(!validId(n.id)||nodes.has(n.id))note('NODE_ID','Missing, reserved or duplicate node ID.',n.id);
    nodes.add(n.id);
    if(![n.x,n.y,n.z].every(finite))note('NODE_POSITION','Node coordinates incomplete.',n.id);
  }
  for(const m of g.segments){
    if(!validId(m.id)||members.has(m.id))note('MEMBER_ID','Missing, reserved or duplicate member ID.',m.id);
    members.add(m.id);
    if(!nodes.has(m.startNodeId)||!nodes.has(m.endNodeId)||m.startNodeId===m.endNodeId)note('MEMBER_TOPOLOGY','Member endpoints incomplete or coincident.',m.id);
    const a=nodeMap.get(m.startNodeId),b=nodeMap.get(m.endNodeId);
    if(a&&b&&[a.x,a.y,a.z,b.x,b.y,b.z].every(finite)&&a.x===b.x&&a.y===b.y&&a.z===b.z)note('MEMBER_LENGTH','Member endpoints share identical coordinates.',m.id);
    const o=p.edits?.memberOverrides?.[m.id],od=o?.od_mm??m.meta?.pipe?.od_mm??m.meta?.od_mm??m.diameter,wall=o?.wall_mm??m.meta?.pipe?.wall_mm??m.meta?.wall_mm??m.thickness;
    if(!(finite(od)&&finite(wall)&&wall>0&&od>2*wall))note('MEMBER_SECTION','Physical OD / wall not established.',m.id);
  }
  for(const l of p.edits?.rigidLinks??g.rigidLinks??[])if(l.enabled!==false&&(!nodes.has(l.masterNodeId)||!nodes.has(l.slaveNodeId)||l.masterNodeId===l.slaveNodeId))note('RIGID_LINK_REFERENCE','Rigid connection endpoints incomplete.',l.slaveNodeId);
  const draft=p.stressDraft??{},cases=new Set((draft.cases??[]).map(c=>c.id)),stages=new Set((draft.loadHistory??[]).map(c=>c.id));
  for(const c of draft.cases??[]){
    if(c.kind==='HISTORY'&&!stages.has(c.stageId))note('HISTORY_REFERENCE','Load case references missing history stage.',c.id);
    if(c.continueFromCaseId&&!cases.has(c.continueFromCaseId))note('CONTINUATION_REFERENCE','Continuation case missing.',c.id);
    if(c.operatingReferenceCaseId&&!cases.has(c.operatingReferenceCaseId))note('OPERATING_REFERENCE','Sustained reference case missing.',c.id);
    for(const t of [c,...(c.loadTerms??[])]){const n=t.nodeId??t.loadNode;if(n&&!nodes.has(n))note('LOAD_NODE','Load target node missing.',c.id);}
  }
  for(const c of draft.combinations??[])if(!cases.has(c.caseId)||(c.referenceCaseId&&!cases.has(c.referenceCaseId)))note('CASE_REFERENCE','Stress combination references missing case.',c.id);
  for(const n of draft.nozzles??[])if(n.loadSource==='MEMBER_END'?!members.has(n.memberId):!nodes.has(n.nodeId))note('NOZZLE_REFERENCE','Equipment connection target missing.',n.id);
  for(const k of Object.keys(p.edits?.nodeOverrides??{}))if(!nodes.has(k))note('ORPHAN_NODE_OVERRIDE','Override target no longer exists.',k);
  for(const k of Object.keys(p.edits?.memberOverrides??{}))if(!members.has(k))note('ORPHAN_MEMBER_OVERRIDE','Override target no longer exists.',k);
  return warnings;
}
export function readEngineeringProject(value){
  const p=typeof value==='string'?JSON.parse(value):clone(value);
  if(!object(p)||p.schema!==SCHEMA||p.version!==ENGINEERING_PROJECT_VERSION||!validId(p.id)||!object(p.geometry)||p.geometry.unit!=='mm'||
    !Array.isArray(p.geometry.nodes)||!Array.isArray(p.geometry.segments)||!p.geometry.nodes.every(object)||!p.geometry.segments.every(object))throw Error('Unsupported engineering project document or coordinate basis.');
  for(const row of [...p.geometry.nodes,...p.geometry.segments])if(['__proto__','constructor','prototype'].includes(row.id))throw Error('Reserved entity ID: '+row.id);
  // Reject reserved map keys on import. Incomplete engineering data itself remains editable.
  const stack=[p];while(stack.length){const o=stack.pop();if(o&&typeof o==='object')for(const [k,v] of Object.entries(o)){if(['__proto__','constructor','prototype'].includes(k))throw Error('Reserved project property: '+k);if(v&&typeof v==='object')stack.push(v);}}
  for(const name of ['settings','edits','stressDraft'])if(p[name]!=null&&!object(p[name]))throw Error('Invalid project '+name);
  for(const name of ['cases','combinations','loadHistory','nozzles'])if(p.stressDraft?.[name]!=null&&(!Array.isArray(p.stressDraft[name])||!p.stressDraft[name].every(object)))throw Error('Invalid project '+name);
  return {...p,revision:Number.isInteger(p.revision)&&p.revision>=0?p.revision:0,settings:p.settings??{},edits:p.edits??{},stressDraft:p.stressDraft??{}};
}
export function createEngineeringProject({id,name,geometry,settings={},edits={},stressDraft={},source={}}){
  return readEngineeringProject({schema:SCHEMA,version:ENGINEERING_PROJECT_VERSION,id,name:name??id,revision:0,source,geometry,settings,edits,stressDraft});
}
export function reviseEngineeringProject(project,patch){
  const p=readEngineeringProject({...project,...patch,id:project.id,schema:project.schema,version:project.version,revision:project.revision});
  return JSON.stringify(p)===JSON.stringify(project)?project:{...p,revision:project.revision+1};
}
export function editProjectGeometry(project,action){
  const g=clone(project.geometry),kind=action.kind;
  if(kind==='ADD_NODE'||kind==='ADD_MEMBER'){
    const rows=kind==='ADD_NODE'?g.nodes:g.segments,prefix=kind==='ADD_NODE'?'N':'M';let i=1;
    while(rows.some(r=>r.id===prefix+i))i++;
    rows.push(kind==='ADD_NODE'?{id:prefix+i,x:null,y:null,z:null,restraint:'FREE'}:{id:prefix+i,type:'PIPE',startNodeId:g.nodes[0]?.id??'',endNodeId:g.nodes[1]?.id??'',diameter:null,thickness:null,material:null});
  }else if(kind==='UPDATE_NODE'||kind==='UPDATE_MEMBER'){
    const rows=kind==='UPDATE_NODE'?g.nodes:g.segments,i=rows.findIndex(r=>r.id===action.id);
    if(i<0)throw Error('Project entity not found.');
    const allowed=kind==='UPDATE_NODE'?['x','y','z','restraint']:['type','startNodeId','endNodeId','diameter','thickness','material'];
    if(!allowed.includes(action.field))throw Error('Unknown project field.');
    const old=rows[i];rows[i]={...old,[action.field]:action.value};
    if(kind==='UPDATE_MEMBER'&&['diameter','thickness'].includes(action.field)){
      const key=action.field==='diameter'?'od_mm':'wall_mm',meta={...old.meta,[key]:action.value};
      if(meta.pipe)meta.pipe={...meta.pipe,[key]:action.value};rows[i].meta=meta;
    }
  }else if(kind==='REMOVE_NODE')g.nodes=g.nodes.filter(n=>n.id!==action.id);
  else if(kind==='REMOVE_MEMBER')g.segments=g.segments.filter(m=>m.id!==action.id);
  else throw Error('Unknown geometry action.');
  return reviseEngineeringProject(project,{geometry:g});
}
