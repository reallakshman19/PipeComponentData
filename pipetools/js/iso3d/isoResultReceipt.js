/** Reproducible CSV of the exact accepted solve, including source identity and signed axes. */
const csvCell=v=>{
 const s=String(v??'');
 return '"'+s.replace(/"/g,'""')+'"';
};
export function caseBasis(job){
 const id=job.result?.solverId??job.solverId;
 if(id==='piping-load-cases'||id==='physical-flexibility-cases')return 'OPE';
 if(id==='piping-stress-project')return 'OPE frame; C_SUS/C_EXP governing stress envelope';
 if(id==='contact-history')return job.raw?.raw?.results?.steps?.at(-1)?.id??'last contact step';
 if(id==='straight-pipe-pressure-design')return 'straight pipe wall calculation';
 if(id==='spatial-frame-3d')return 'Static frame · configured loads';
 return id==='gc3d-cantilever'||id==='branch-screening'?'screening':'selected solver output';
}
export function buildIsoResultCsv(job){
 const result=job.result??{},geometry=job.raw?.readiness?.geometry??{},rows=[];
 const base=[job.identity?.inputFingerprint,job.status,job.result?.status,job.result?.solverId??job.solverId,caseBasis(job)];
 const segs=new Map((geometry.segments??[]).map(s=>[s.id,s]));
 for(const [id,d] of Object.entries(result.nodeDisplacements??{})){
  const r=result.nodeReactions?.[id]??[],rot=result.nodeRotations?.[id]??[];
  rows.push([...base,'NODE',id,'','',...Array.from({length:3},(_,i)=>d[i]??null),...Array.from({length:3},(_,i)=>rot[i]??null),...Array.from({length:6},(_,i)=>r[i]??null),null,null,null,null]);
 }
 for(const [id,s] of Object.entries(result.elementStresses??{})){
  const parent=id.replace(/::arc:\d+$/,'');
  const m=segs.get(parent)?.meta;
  const kind=parent!==id?'ARC_SUBMEMBER':s.peakStressMemberId||s.peakRatioMemberId?'ARC_PEAK_ENVELOPE':'SEGMENT';
  rows.push([...base,kind,id,m?.sourceComponentId,m?.sourceLineRef??m?.sourceRackLineId,...Array(12).fill(null),s.stressMPa,s.ratio,s.peakStressMemberId,s.peakRatioMemberId]);
 }
 const headers=['inputFingerprint','freshness','resultStatus','solver','caseBasis','entityType','entityId','sourceComponentId','sourceLineRef','dx_mm','dy_mm','dz_mm','rx_rad','ry_rad','rz_rad','supportOnPipe_Fx_N','supportOnPipe_Fy_N','supportOnPipe_Fz_N','supportOnPipe_Mx_Nmm','supportOnPipe_My_Nmm','supportOnPipe_Mz_Nmm','stress_MPa','ratio','peakStressMemberId','peakRatioMemberId'];
 return [headers,...rows].map(row=>row.map(csvCell).join(',')).join('\n');
}
