// Actual canonical routes do not depend on a separately generated schematic placement.
// For mixed or missing geometry retain the layout dependency and all native diagnostics.
export function rackLayoutDependency(lines=[],actualLineIds=[],geometries={}){
 const actual=new Set(actualLineIds);
 return lines.length>0&&lines.every(l=>actual.has(l.id)&&geometries[l.id]?.nodes?.length&&geometries[l.id]?.segments?.length)?'ADVISORY_PHYSICAL_ONLY':'REQUIRED_SCHEMATIC';
}
export function rackLayoutStatus(dependency,layout){
 return {dependency,schematicStatus:layout?.status??'UNDEFINED',requiredForEquilibrium:dependency!=='ADVISORY_PHYSICAL_ONLY'};
}
