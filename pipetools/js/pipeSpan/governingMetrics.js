import {caseResponse,caseResponseCoverage} from './caseEnvelope.js';
const finite=Number.isFinite;
const result=(key,label,unit,value,coverage,stationMm=null,extra={})=>({key,label,unit,value:finite(value)?value:null,coverage,stationMm:finite(stationMm)?stationMm:null,...extra});
const coverage=(value,raw)=>raw==='NOT_APPLICABLE'?'NOT_APPLICABLE':!finite(value)?'UNKNOWN':raw==='UNKNOWN'||raw==='PARTIAL'?'PARTIAL':'CALCULATED';
// Shared presentation and comparison contract. Unknown is never replaced by zero.
export function governingMetrics(c){
 const r=c.response??{},q=c.responseCoverage??{},solved=c.status==='CALCULATED';
 const def=[r.downwardDisplacement,r.upwardDisplacement].filter(x=>finite(x?.value)).sort((a,b)=>Math.abs(b.value)-Math.abs(a.value))[0];
 const deflection=finite(c.maxDisplacementMm)?Math.abs(c.maxDisplacementMm):finite(def?.value)?Math.abs(def.value):null;
 const dStation=def?.chainageMm??null;
 const f=c.vibration?.fit,g=f?.governingApplied,m=c.vibration?.frequency,mode=m?.modes?.[0];
 const peak=mode?.shape?.filter(p=>finite(p.relativeDisplacement)&&finite(p.chainageM)).reduce((a,b)=>!a||Math.abs(b.relativeDisplacement)>Math.abs(a.relativeDisplacement)?b:a,null);
 const st=c.stability,sg=st?.governing;
 return [
  result('STRESS','Bending ratio','ratio',r.bendingUtilization?.value,coverage(r.bendingUtilization?.value,q.bendingUtilization??(solved?'CALCULATED':'UNKNOWN')),r.bendingUtilization?.chainageMm),
  result('DEFLECTION','Deflection','mm',deflection,coverage(deflection,[q.downwardDisplacement,q.upwardDisplacement].some(x=>x==='PARTIAL'||x==='UNKNOWN')?'PARTIAL':solved?'CALCULATED':'UNKNOWN'),dStation),
  result('BEARING','Bearing ratio','ratio',r.bearingUtilization?.value,coverage(r.bearingUtilization?.value,q.bearingUtilization??'UNKNOWN'),r.bearingUtilization?.chainageMm),
  result('FIT','Applied FIT LOF','ratio',g?.appliedLof,!c.vibration?'PENDING':coverage(g?.appliedLof,f?.status),g?.stationMm,{basis:g?.appliedLofBasis??null}),
  result('STABILITY','Euler ratio','ratio',sg?.utilization,coverage(sg?.utilization,st?.status==='NOT_APPLICABLE'?'NOT_APPLICABLE':st?.status==='SCREENED'?(c.loadCoverage?.status==='PARTIAL'?'PARTIAL':'CALCULATED'):st?.status??'UNKNOWN'),sg?(sg.startMm+sg.endMm)/2:null,{rangeMm:sg?[sg.startMm,sg.endMm]:null,plane:sg?.plane??null}),
  result('MODE1','First frequency','Hz',mode?.frequencyHz,!c.vibration?'PENDING':coverage(mode?.frequencyHz,m?.status),peak?peak.chainageM*1000:null,{basis:'GLOBAL_GRAVITY_PLANE_MODE'})
 ];
}
export function activeGoverningMetrics(a,vibration){
 return governingMetrics({status:a.result.status,response:caseResponse(a),responseCoverage:caseResponseCoverage(a),
  maxDisplacementMm:a.result.maxDisplacement?.displacementMm,stability:a.stability,loadCoverage:a.loadCoverage,vibration});
}
