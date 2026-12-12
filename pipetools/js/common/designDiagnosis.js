// Derived from actual solved records. A partial vendor row is not a certified constraint.
const finite=Number.isFinite;
export function nozzleDecision(rows=[],warnings=[]){
 const known=rows.filter(r=>finite(r.vendor?.ratio)&&r.vendor.ratio>=0&&r.coupling?.complete!==false&&String(r.allowableSource??'').trim());
 const usable=known.filter(r=>['CALCULATED','FAILED'].includes(r.status)&&!(r.vendor.missing??[]).length&&!(r.warnings??[]).length);
 const governing=usable.reduce((a,r)=>!a||r.vendor.ratio>a.ratio?{id:r.id,lineId:r.lineId??null,caseId:r.combinationId,ratio:r.vendor.ratio,status:r.status,source:r.allowableSource}:a,null);
 return {governing,knownGoverning:known.reduce((a,r)=>!a||r.vendor.ratio>a.ratio?{id:r.id,lineId:r.lineId??null,caseId:r.combinationId,ratio:r.vendor.ratio,status:r.status}:a,null),coverage:{expected:rows.length,available:usable.length},complete:rows.length>0&&usable.length===rows.length&&!warnings.length,warnings};
}
export function diagnoseDesign(d={}){
 const out=[],add=(kind,row,message,action)=>out.push({kind,id:row?.id??row?.a??null,lineId:row?.lineId??null,caseId:row?.caseId??null,sourceKind:row?.sourceKind??null,message,action});
 if(d.assessment?.ratio>1)add('STRESS_EXCEEDS',d.assessment,'Recorded utilization exceeds one ('+d.assessment.assessmentKind+').','Compare loop/guide or section alternatives; retain same allowable source and governing case.');
 if(d.screenAssessment?.ratio>1&&d.assessment?.assessmentKind!=='NOMINAL_SCREEN')add('STRESS_EXCEEDS',d.screenAssessment,'Separate recorded nominal screening ratio exceeds one.','Compare actual alternatives using the same nominal allowable and category; do not substitute a code-equation ratio.');
 if(d.codeCoverage?.requested>d.codeCoverage?.available)add('SOURCE_INCOMPLETE',{...d.assessment,sourceKind:'CODE'},'Some requested equation ratios are unavailable.','Supply the missing material/product allowables and stress indices; do not substitute nominal ratios.');
 if(d.support)add('SUPPORT_REACTION',d.support,'Actual governing simultaneous support force.','Compare guide/support location or explicit shared stiffness; check force and moment after recalculation.');
 const shortfall=d.clearanceShortfall??d.clearance;
 if(shortfall&&(shortfall.minimumClearanceMm<0||shortfall.minimumClearanceMm<shortfall.requestedClearanceMm))add('CLEARANCE_SHORTFALL',shortfall,'Known-model governing clearance is below the requested margin.','Compare existing transverse/bay/loop alternatives using actual displaced clearance.');
 if(d.movement)add('SHARED_MOVEMENT',d.movement,'Governing modeled shared translation.','Compare source-backed stiffness and geometry; check neighboring support and nozzle effects.');
 if(d.nozzle?.governing?.ratio>1)add('NOZZLE_EXCEEDS',d.nozzle.governing,'Recorded vendor interaction exceeds one.','Rank actual rack alternatives by nozzle interaction and review signed wrench, case and vendor allowable.');
 if((d.nozzle?.coverage?.expected||d.nozzle?.warnings?.length)&&!d.nozzle.complete)add('SOURCE_INCOMPLETE',{...(d.nozzle.governing??d.nozzle.knownGoverning),sourceKind:'NOZZLE'},'Nozzle assessment coverage incomplete.','Complete the vendor allowable, orientation, interaction rule and actual coupling inputs.');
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


// Actual simultaneous wrench rows, never combine independent force/moment extrema.
export function nozzleStudyMetrics(rows=[],warnings=[],target={}){
 const requested=!!(target.lineId||target.id||target.caseId),selected=rows.filter(r=>(!target.lineId||r.lineId===target.lineId)&&(!target.id||r.id===target.id)&&(!target.caseId||r.combinationId===target.caseId));
 const authority=nozzleDecision(selected,warnings),mag=v=>Array.isArray(v)&&v.length===3&&v.every(finite)?Math.hypot(...v):null;
 const wrenches=selected.filter(r=>r.coupling?.complete!==false&&(r.wrenchComplete??(['CALCULATED','FAILED'].includes(r.status)&&!(r.warnings??[]).length))&&mag(r.wrench?.forceN)!==null&&mag(r.wrench?.momentNmm)!==null);
 const peak=key=>wrenches.reduce((a,r)=>{const value=mag(r.wrench[key]);return !a||value>a.value?{id:r.id,lineId:r.lineId,caseId:r.combinationId,value,source:r.allowableSource??null,forceN:r.wrench.forceN,momentNmm:r.wrench.momentNmm,pointMm:r.wrench.pointMm}:a;},null);
 const force=peak('forceN'),moment=peak('momentNmm'),vendorRow=authority.governing?selected.find(r=>r.id===authority.governing.id&&r.lineId===authority.governing.lineId&&r.combinationId===authority.governing.caseId):null,vendor=vendorRow?{...authority.governing,forceN:vendorRow.wrench?.forceN,momentNmm:vendorRow.wrench?.momentNmm,pointMm:vendorRow.wrench?.pointMm}:null,complete=selected.length>0&&wrenches.length===selected.length&&!warnings.length;
 const identities=selected.map(r=>JSON.stringify([r.lineId??null,r.id,r.combinationId,r.loadSource??null,r.nodeId??null,r.memberId??null,r.end??null,r.terms??[],r.allowableSource??null,r.auxiliarySource??null,r.wrench?.pointMm??null])).sort();
 return {target,requested,authority,complete,force,moment,vendor,identities,metrics:{nozzle:authority.complete?authority.governing.ratio:null,nozzleForce:complete?force.value:null,nozzleMoment:complete?moment.value:null},coverage:{expected:selected.length,available:wrenches.length}};
}

// Do not rank a different population, connection, arithmetic or datum against the baseline.
export function reconcileNozzleComparison(baseline,row){
 if(!baseline?.nozzleStudy?.identities?.length)return row;
 const a=baseline.nozzleStudy.identities,b=row.nozzleStudy?.identities??[];
 if(a.length===b.length&&a.every((v,i)=>v===b[i]))return row;
 const reason='Nozzle comparison identity, terms, source or datum changed; inspect actual signed rows before comparing.';
 return {...row,metrics:{...row.metrics,nozzle:null,nozzleForce:null,nozzleMoment:null},nozzleStudy:{...row.nozzleStudy,comparisonBasis:'CHANGED',comparisonWarning:reason},unknown:[...new Set([...(row.unknown??[]),reason])],status:row.status==='WITHIN_SCREEN'?'UNASSESSED':row.status};
}

// Historical witness only; the proposal still owns only explicit input changes.
export function nozzleWitness(row){
 const s=row?.nozzleStudy;if(!s?.identities?.length)return null;
 const copy=x=>x?{...x,forceN:x.forceN?.slice(),momentNmm:x.momentNmm?.slice(),pointMm:x.pointMm?.slice()}:null;
 return {target:{...s.target},identities:s.identities.slice(),coverage:{...s.coverage},comparisonBasis:s.comparisonBasis??'UNCHANGED',comparisonWarning:s.comparisonWarning??null,force:copy(s.force),moment:copy(s.moment),vendor:copy(s.vendor),metrics:Object.fromEntries(['nozzle','nozzleForce','nozzleMoment'].map(k=>[k,finite(row.metrics?.[k])?row.metrics[k]:null]))};
}
