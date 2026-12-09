// One actual physical route per rack line, expressed in global XYZ mm.
 // Clone plain engineering records without altering explicit zero or unknown values.
const clone=v=>Array.isArray(v)?v.map(clone):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,clone(x)])):v;
export function captureRackPhysicalRoute(input,caseId){
 const geometry=clone(input.geom),settings=clone(input.settings??{});
 if(caseId&&input.caseSpec?.cases?.some(c=>c.id===caseId)&&input.staticCaseId!==caseId)
  throw Error('Selected case must be resolved before capture.');
 if(Array.isArray(input.componentRows))settings.componentRows=clone(input.componentRows);
 return {schema:'rack-physical-route/v1',sourceCaseId:caseId??input.staticCaseId??'BASE',geometry,settings};
}
export function physicalRackRoute(line){
 const source=line?.physicalRoute;
 if(!source)return null;
 if(source.schema!=='rack-physical-route/v1'||source.geometry?.unit!=='mm'||!Array.isArray(source.geometry.nodes)||!Array.isArray(source.geometry.segments))
  return {error:'Actual route requires canonical millimetre geometry; original input retained.'};
 const geometry=clone(source.geometry),warnings=[...(geometry.warnings??[])];
 const nodes=new Set(geometry.nodes.map(n=>n.id)),members=new Set(geometry.segments.map(s=>s.id));
 if(nodes.size!==geometry.nodes.length||members.size!==geometry.segments.length||geometry.segments.some(s=>!nodes.has(s.startNodeId)||!nodes.has(s.endNodeId)))
  warnings.push('Actual route has duplicate IDs or missing endpoints; correct the physical source.');
 return {geometry:{...geometry,warnings},settings:clone(source.settings??{}),warnings};
}
export function rackPhysicalLineSettings(line,base={}){
 const physical=physicalRackRoute(line);
 return physical?.geometry?{...base,...physical.settings}:base;
}
