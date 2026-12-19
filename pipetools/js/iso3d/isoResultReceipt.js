/** Reproducible CSV of the exact accepted solve, including source identity and signed axes. */
const csvCell=v=>{
 const s=String(v??'');
 return '"'+s.replace(/"/g,'""')+'"';
};
export function caseBasis(job){
 if(job.result?.caseId) {
  const {caseId,from,to}=job.result;
  return from?`${caseId} · ${to} − ${from}`:caseId;
 }
 const id=job.result?.solverId??job.solverId;
 if(id==='piping-load-cases'||id==='physical-flexibility-cases')return 'OPE';
 if(id==='piping-stress-project')return 'OPE frame; C_SUS/C_EXP governing stress envelope';
 if(id==='contact-history')return job.raw?.raw?.results?.steps?.at(-1)?.id??'last contact step';
 if(id==='straight-pipe-pressure-design')return 'straight pipe wall calculation';
 if(id==='spatial-frame-3d')return 'Static frame · configured loads';
 return id==='gc3d-cantilever'||id==='branch-screening'?'screening':'selected solver output';
}
const extraHeaders=['caseId','rangeFrom','rangeTo','stressBasis','station_mm','allowable_MPa','Sc_MPa','ScSource','Sh_MPa','ShBasis','ShSource','allowableEquation','testAllowableSource','assessment','notes'];
function details(result,stress){
 const a=stress?.basis;
 return [result.caseId,result.from,result.to,stress?.stressBasis,stress?.positionMm,stress?.allowableMPa,
  a?.sc?.value,typeof a?.sc?.source==='object'&&a.sc.source?JSON.stringify(a.sc.source):a?.sc?.source,
  a?.sh?.value,a?.sh?.basis,a?.sh?.source,a?.equation,a?.testSource,
  a?.provisional?'PROVISIONAL':stress?.status??result.status,result.reason??a?.warnings?.join(' · ')];
}
function resultRows(job,multi){
 const result=job.result??{},geometry=job.raw?.readiness?.geometry??{},rows=[];
 const base=[job.identity?.inputFingerprint,job.status,job.result?.status,job.result?.solverId??job.solverId,caseBasis(job)];
 const segs=new Map((geometry.segments??[]).map(s=>[s.id,s]));
 for(const [id,d] of Object.entries(result.nodeDisplacements??{})){
  const r=result.nodeReactions?.[id]??[],rot=result.nodeRotations?.[id]??[];
  rows.push([...base,'NODE',id,'','',...Array.from({length:3},(_,i)=>d[i]??null),...Array.from({length:3},(_,i)=>rot[i]??null),...Array.from({length:6},(_,i)=>r[i]??null),null,null,null,null,...(multi?details(result):[])]);
 }
 for(const [id,s] of Object.entries(result.elementStresses??{})){
  const parent=id.replace(/::arc:\d+$/,'');
  const m=segs.get(parent)?.meta;
  const kind=parent!==id?'ARC_SUBMEMBER':s.peakStressMemberId||s.peakRatioMemberId?'ARC_PEAK_ENVELOPE':'SEGMENT';
  rows.push([...base,kind,id,m?.sourceComponentId,m?.sourceLineRef??m?.sourceRackLineId,...Array(12).fill(null),s.stressMPa,s.ratio,s.peakStressMemberId,s.peakRatioMemberId,...(multi?details(result,s.governingUtilization??s.caseStress):[])]);
 }
 if (multi&&!rows.length) rows.push([...base,'CASE',result.caseId,'','',...Array(16).fill(null),...details(result)]);
 return rows;
}

export function buildIsoResultCsv(job){
 const results=job.cases?Object.values(job.cases):[job.result];
 const rows=results.flatMap(result=>resultRows({...job,result},Boolean(job.cases)));
 const headers=['inputFingerprint','freshness','resultStatus','solver','caseBasis','entityType','entityId','sourceComponentId','sourceLineRef','dx_mm','dy_mm','dz_mm','rx_rad','ry_rad','rz_rad','supportOnPipe_Fx_N','supportOnPipe_Fy_N','supportOnPipe_Fz_N','supportOnPipe_Mx_Nmm','supportOnPipe_My_Nmm','supportOnPipe_Mz_Nmm','stress_MPa','ratio','peakStressMemberId','peakRatioMemberId'];
 if (job.cases) headers.push(...extraHeaders);
 return [headers,...rows].map(row=>row.map(csvCell).join(',')).join('\n');
}
