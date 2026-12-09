// A single physical trace shared by the live formula panel and all reports.
// Values come from the solved model; the trace does not rerun the solver.
const row=(id,label,formula,inputs,result,unit)=>({id,label,formula,inputs,result:result??null,unit});
export function physicalSpanTrace(a){
 const {model,result:r,stress,thermal,supports}=a,trace=[];
 for(const s of model.sections){
   trace.push(row(s.id+'-EI',s.id+' bending stiffness',s.stiffnessBasis==='COMPONENT_USER_EI'?'Entered finite component EI':s.kind==='REDUCER'?'Local E × I(x) × zone multiplier; displayed value at midpoint':'E × I × declared zone multiplier',{startMm:s.startMm,endMm:s.endMm,physicalUid:s.physicalUid,E_MPa:s.calculation?.engineering?.E,I_mm4:s.calculation?.engineering?.momentOfInertiaMm4,source:s.stiffnessSource??s.sourceId??s.geometryBasis},s.EI_Nmm2,'N·mm²'));
   trace.push(row(s.id+'-gravity',s.id+' distributed gravity','Integrated section weight over interval',{startMm:s.startMm,endMm:s.endMm,meanWeightNPerM:s.weightNPerM},s.forceN,'N'));
 }
 for(const l of model.solverInput?.loads??[]){for(const o of l.ownerProfiles??[])trace.push(row('owner-'+l.sectionId+'-'+l.startMm+'-'+o.owner+'-'+(l.componentUid??'base'),o.owner+(l.kind==='REMOVED_PIPE'?' removed':' declared'),'Integrate signed owner force and first spatial moment',{caseName:l.caseName,physicalUid:l.physicalUid,componentUid:l.componentUid,startMm:l.startMm,endMm:l.endMm,massKg:o.massKg,forceFirstMomentNmm:o.forceFirstMomentNmm,massFirstMomentKgMm:o.massFirstMomentKgMm,source:l.source},o.forceN,'N'));}
 for(const l of model.solverInput?.loads??[])if(l.chainageMm!=null)trace.push(row('point-'+(l.pointIndex??l.componentIndex)+'-'+l.chainageMm,'Concentrated action','Downward force; counterclockwise couple',{chainageMm:l.chainageMm,forceN:l.forceN??0,momentNmm:l.momentNmm??null,massKg:l.massKg??null,massOwnership:l.massOwnership??'EXTERNAL_ACTION',physicalUid:l.physicalUid??null},l.forceN??0,'N'));
 trace.push(row('beam-force','Vertical equilibrium','Σ R − Σ applied downward forces',{totalForceN:r.totalForceN},r.forceResidualN,'N'),row('beam-moment','Moment equilibrium about origin','Σ(Rx + restraint M) − Σ(Fx) + Σ applied M',{appliedMomentNmm:r.totalAppliedMomentNmm},r.unresolvedMomentNmm,'N·mm'));
 for(const s of supports)if(s.bearing?.stressMPa!=null)trace.push(row(s.siteId+'-bearing',s.siteId+' local bearing','0.644 R √(rt) / ((L + b)t²)',{reactionN:s.reactionN,lengthMm:s.bearing.lengthMm,widthMm:s.bearing.widthMm,odMm:s.bearing.odMm,effectiveWallMm:s.bearing.effectiveWallMm,sectionId:s.bearing.sectionId,allowableMPa:s.bearing.allowableMPa},s.bearing.stressMPa,'MPa'));
 if(stress.peakUtilization)trace.push(row('bending-util','Governing bending utilization','|M / Z| / allowable',{sectionId:stress.peakUtilization.sectionId,chainageMm:stress.peakUtilization.chainageMm,stressMPa:stress.peakUtilization.stressMPa,allowableMPa:stress.peakUtilization.allowableMPa},stress.peakUtilization.utilization,'ratio'));
 for(const s of thermal?.cells??[])trace.push(row('thermal-'+s.sectionId+'-'+s.startMm,'Thermal axial response '+s.sectionId,'ΔL = εL; compliance = ∫ dx/(E A(x)); σ = N/A(x)',{startMm:s.startMm,endMm:s.endMm,strain:s.strain,EA_N:s.EA_N,areaStartMm2:s.areaStartMm2,areaEndMm2:s.areaEndMm2,peakStressStationMm:s.axialStressStationMm,complianceBasis:s.complianceBasis,freeExpansionMm:s.freeExpansionMm,complianceMmPerN:s.complianceMmPerN,axialForceN:s.axialForceN,source:s.source},s.axialStressMPa,'MPa'));
 if(thermal?.peakCombined)trace.push(row('combined','Combined normal stress','max(|σaxial ± σbending|)',thermal.peakCombined,thermal.peakCombined.absoluteMPa,'MPa'));
 return trace;
}
export function vibrationTrace(cases){
 return cases.flatMap(c=>{const v=c.vibration;if(!v)return [];const prefix=c.name+' · ',trace=[];
 for(const m of v.frequency.modes)trace.push(row(c.name+'-f'+m.mode,prefix+'Mode '+m.mode,'Kφ = ω²Mφ; f = ω/(2π)',{elements:v.frequency.elements,massKg:v.frequency.totalMassKg,residual:m.residual},m.frequencyHz,'Hz'));
 for(const s of v.fit.rows){trace.push(row(c.name+'-fit-'+s.sectionId+'-'+s.zoneId,prefix+s.sectionId+' standard LOF','ρv² × FVF / Fv',{source:s.source,category:s.category,odMm:s.odMm,wallMm:s.wallMm,spanM:s.spanM,zoneId:s.zoneId,physicalUid:s.physicalUid,flowBasis:s.flowBasis,structuralDensityKgM3:s.structuralDensityKgM3,frequencyBasis:s.frequencyBasis,densityKgM3:s.densityKgM3,velocityMps:s.velocityMps,FVF:s.viscosityFactor,Fv:s.fv,a:s.a,b:s.b,form:s.form},s.lof,'ratio'));
 if(s.refined)trace.push(row(c.name+'-fit-refined-'+s.sectionId+'-'+s.zoneId,prefix+s.sectionId+' refined LOF','ρv² × FVF / refined Fv',{frequencyHz:s.refined.frequencyHz,Fv:s.refined.fv,a:s.refined.a,b:s.refined.b},s.refinedLof,'ratio'));}
 return trace.map(r=>({...r,caseName:c.name}));});
}
