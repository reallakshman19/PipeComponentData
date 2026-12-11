// Diagnostic projection of native rack results, never a new qualification requirement.
export function rackStudyCoverage(result,expectedIds=[]){
 const r=result?.results??{},issues=[],known=new Set(Object.keys(r.geometries??{})),frames=r.frameResults??{};
 for(const id of expectedIds){
  if(!known.has(id))issues.push('Geometry unavailable / '+id);
  if(!frames[id])issues.push('BASE equilibrium unavailable / '+id);
  else if(frames[id].status!=='CALCULATED')issues.push('BASE frame '+frames[id].status+' / '+id);
  if(r.geometries?.[id]?.discontinuous)issues.push('Discontinuous geometry / '+id);
 }
 for(const d of r.layout?.diagnostics??[])if(d.severity==='ERROR'&&r.layoutAuthority?.requiredForEquilibrium!==false)issues.push('Layout '+(d.code??'ERROR')+' / '+(d.message??d.lineId??'Review source'));
 for(const [id,g] of Object.entries(r.geometries??{}))for(const w of g.warnings??[])if(w.startsWith('Support station')||w.includes('differing explicit end restraints'))issues.push(id+' / '+w);
 if(r.caseSet?.coupling&&r.caseSet.coupling.BASE?.status!=='CALCULATED')issues.push('BASE shared compatibility '+(r.caseSet.coupling.BASE?.status??'unavailable'));
 const schematic=expectedIds.length-(r.actualLineIds?.length??0);
 for(const bay of r.bayResults??[])if((bay.lines??[]).length!==schematic)issues.push('Bay '+bay.id+' / schematic line coverage '+(bay.lines??[]).length+'/'+schematic);
 for(const [id,c] of Object.entries(r.caseSet?.cases??{}))if(c.status!=='CALCULATED'){issues.push('Named case '+id+' / '+c.status);for(const a of c.assessmentCoverage??[])for(const issue of a.issues??[])issues.push('Named case '+id+' / '+a.lineId+' / '+(issue.id??'case')+' / '+issue.reasons.join('; '));}
 if(result?.status!=='CALCULATED'&&!issues.length)issues.push('Native rack status '+(result?.status??'UNDEFINED')+'; inspect solver warnings.');
 return [...new Set(issues)];
}
