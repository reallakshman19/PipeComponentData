// Derived from actual solved records. A partial vendor row is not a certified constraint.
const finite=Number.isFinite;
export function nozzleDecision(rows=[],warnings=[]){
 const known=rows.filter(r=>finite(r.vendor?.ratio)&&r.vendor.ratio>=0&&r.coupling?.complete!==false&&String(r.allowableSource??'').trim());
 const usable=known.filter(r=>['CALCULATED','FAILED'].includes(r.status)&&!(r.vendor.missing??[]).length&&!(r.warnings??[]).length);
 const governing=usable.reduce((a,r)=>!a||r.vendor.ratio>a.ratio?{id:r.id,lineId:r.lineId??null,caseId:r.combinationId,ratio:r.vendor.ratio,status:r.status,source:r.allowableSource}:a,null);
 return {governing,knownGoverning:known.reduce((a,r)=>!a||r.vendor.ratio>a.ratio?{id:r.id,lineId:r.lineId??null,caseId:r.combinationId,ratio:r.vendor.ratio,status:r.status}:a,null),coverage:{expected:rows.length,available:usable.length},complete:rows.length>0&&usable.length===rows.length&&!warnings.length,warnings};
}
export function diagnoseDesign(d={}){
 const out=[],add=(kind,row,message,action)=>out.push({kind,id:row?.id??row?.a??null,lineId:row?.lineId??null,caseId:row?.caseId??null,message,action});
 if(d.assessment?.ratio>1)add('STRESS_EXCEEDS',d.assessment,'Recorded utilization exceeds one ('+d.assessment.assessmentKind+').','Compare loop/guide or section alternatives; retain same allowable source and governing case.');
 if(d.codeCoverage?.requested>d.codeCoverage?.available)add('SOURCE_INCOMPLETE',d.assessment,'Some requested equation ratios are unavailable.','Supply the missing material/product allowables and stress indices; do not substitute nominal ratios.');
 if(d.support)add('SUPPORT_REACTION',d.support,'Actual governing simultaneous support force.','Compare guide/support location or explicit shared stiffness; check force and moment after recalculation.');
 if(d.clearance&&(d.clearance.minimumClearanceMm<0||d.clearance.minimumClearanceMm<d.clearance.requestedClearanceMm))add('CLEARANCE_SHORTFALL',d.clearance,'Known-model governing clearance is below the requested margin.','Compare existing transverse/bay/loop alternatives using actual displaced clearance.');
 if(d.movement)add('SHARED_MOVEMENT',d.movement,'Governing modeled shared translation.','Compare source-backed stiffness and geometry; check neighboring support and nozzle effects.');
 if(d.nozzle?.governing?.ratio>1)add('NOZZLE_EXCEEDS',d.nozzle.governing,'Recorded vendor interaction exceeds one.','Rank actual rack alternatives by nozzle interaction and review signed wrench, case and vendor allowable.');
 if((d.nozzle?.coverage?.expected||d.nozzle?.warnings?.length)&&!d.nozzle.complete)add('SOURCE_INCOMPLETE',d.nozzle.governing,'Nozzle assessment coverage incomplete.','Complete the vendor allowable, orientation, interaction rule and actual coupling inputs.');
 return out;
}
export function designMetricChanges(baseline,selected,axes){
 return axes.map(key=>{const before=baseline?.metrics?.[key],after=selected?.metrics?.[key],delta=finite(before)&&finite(after)?after-before:null;return {key,before:finite(before)?before:null,after:finite(after)?after:null,delta,direction:delta===null?'UNKNOWN':delta===0?'UNCHANGED':(key==='clearance'?delta>0:delta<0)?'IMPROVED':'WORSENED'};});
}


// Select already solved alternatives per engineering objective. Prefer a within-screen
// improvement, then provisional or exceeds alternatives (labelled, never approved).
// Incomplete measurements and unrealized/invalid geometry do not establish improvement.
export function measuredAlternatives(baseline,rows=[],keys=[]){
 const rank={WITHIN_SCREEN:0,UNASSESSED:1,EXCEEDS:2};
 return [...new Set(keys)].flatMap(key=>{
  const before=baseline?.metrics?.[key];if(!finite(before))return [];
  let best=null;
  for(const row of rows){
   if(!Object.hasOwn(rank,row.status)||row.realizationIssues?.length)continue;
   const change=designMetricChanges(baseline,row,[key])[0];if(change.direction!=='IMPROVED')continue;
   if(!best||rank[row.status]<rank[best.status]||rank[row.status]===rank[best.status]&&Math.abs(change.delta)>Math.abs(best.delta))
    best={...change,id:row.id,status:row.status,sideEffects:designMetricChanges(baseline,row,keys).filter(x=>x.key!==key&&x.direction==='WORSENED').map(x=>x.key),unknowns:designMetricChanges(baseline,row,keys).filter(x=>x.key!==key&&x.direction==='UNKNOWN').map(x=>x.key)};
  }
  return best?[best]:[];
 });
}
