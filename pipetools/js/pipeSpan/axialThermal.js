import {nominalFiberStress} from '../../../src/engine/props/nominalFiberStress.js';
import {recoverCombinedTaperStations,recoverSectionStation} from './sectionRecovery.js';
import {axialCompliance,sectionAreaAt} from './sectionProperties.js';
import {interpolateMaterialTable} from '../../../src/engine/props/materialProps.js';
import {spanMaterialCurveKey} from './engineeringBasis.js';
import {materialTable} from './materialSnapshot.js';
const finite=v=>v!=null&&v!==''&&typeof v!=='boolean'&&Number.isFinite(Number(v))?Number(v):null;
const off=()=>({status:'OFF',warnings:[],cells:[],reactions:[]});
const undefinedResult=warnings=>({status:'UNDEFINED',warnings,cells:[],reactions:[]});
const area=(D,t)=>Math.PI*(D*D-(D-2*t)**2)/4;
function thermalSection(s){
  const c=s.calculation,inp=c.input,e=c.engineering,temperature=e.temperatureC,install=finite(inp.installationTemperatureC),alpha=finite(inp.thermalExpansionMicroPerC);
  if(!Number.isFinite(temperature)||install===null)return {error:s.id+': enter case and installation temperatures for axial thermal response.'};
  let strain,source;
  if(alpha!==null){strain=alpha*1e-6*(temperature-install);source='USER_ENTERED_ALPHA';}
  else {
    const curve=materialTable(inp,spanMaterialCurveKey(inp),'expansion'),key=curve.key,p=interpolateMaterialTable(curve.table,key,temperature*1.8+32),q=interpolateMaterialTable(curve.table,key,install*1.8+32);
    if(p===null||q===null)return {error:s.id+': thermal expansion source unavailable at declared temperatures.'};
    strain=(p-q)/1200;source=key+' · '+curve.source;
  }
  const A=area(s.odMm,s.effectiveWallMm),EA=e.E*A;
  if(!(EA>0)||!Number.isFinite(strain))return {error:s.id+': invalid thermal section properties.'};
  return {strain,source,temperatureC:temperature,installationTemperatureC:install,areaMm2:A,E_MPa:e.E,EA_N:EA};
}
// Straight, linear-elastic axial compatibility only. No assumed axial restraint,
// friction, pressure thrust, geometric-stiffness coupling or buckling solution.
// Axial compliance integrates the linear effective annulus independently of gravity bending.
export function analyzeAxialThermal(input,model,gravity,stress){
  const mode=input.thermalAxialMode??'OFF';
  if(mode==='OFF')return off();
  if(!['FREE','RESTRAINTS'].includes(mode)||!model.sections.length||!(model.endMm>0))return undefinedResult(['Axial thermal response needs resolved straight-pipe geometry and a valid mode.']);
  const ordered=[...model.sections].sort((a,b)=>a.startMm-b.startMm);
  if(ordered[0].startMm!==0||ordered.at(-1).endMm!==model.endMm||ordered.some((s,i)=>!(s.endMm>s.startMm)||(i>0&&Math.abs(s.startMm-ordered[i-1].endMm)>1e-6)))return undefinedResult(['Axial thermal response requires continuous resolved geometry across the full pipe length.']);
  const fixed=mode==='RESTRAINTS'?model.supports.filter(s=>s.axialFixed===true).sort((a,b)=>a.chainageMm-b.chainageMm):[];
  if(fixed.some((s,i)=>!Number.isFinite(s.chainageMm)||s.chainageMm<0||s.chainageMm>model.endMm||(i>0&&s.chainageMm<=fixed[i-1].chainageMm)))return undefinedResult(['Axial restraint chainages are invalid.']);
  const cells=[],warnings=[],errors=[];
  for(const s of ordered){
    const th=thermalSection(s);
    if(th.error){errors.push(th.error);continue;}
    const cuts=[s.startMm,...fixed.map(x=>x.chainageMm).filter(x=>x>s.startMm&&x<s.endMm),s.endMm];
    for(let i=1;i<cuts.length;i++){
      const startMm=cuts[i-1],endMm=cuts[i],L=endMm-startMm;
      const compliance=axialCompliance(s,startMm,endMm,th.E_MPa);
      if(!(compliance>0&&Number.isFinite(compliance))){errors.push(s.id+': axial interval compliance unavailable.');continue;}
      const areaStartMm2=sectionAreaAt(s,startMm),areaEndMm2=sectionAreaAt(s,endMm),areaMm2=Math.min(areaStartMm2,areaEndMm2);
      cells.push({sectionId:s.id,startMm,endMm,...th,areaMm2,EA_N:th.E_MPa*areaMm2,areaStartMm2,areaEndMm2,axialStressStationMm:areaStartMm2<=areaEndMm2?startMm:endMm,complianceBasis:'INTEGRATED_LINEAR_ANNULUS',freeExpansionMm:th.strain*L,complianceMmPerN:compliance,axialForceN:0});
    }
  }
  if(errors.length)return undefinedResult(errors);
  for(let i=1;i<fixed.length;i++){
    const a=fixed[i-1].chainageMm,b=fixed[i].chainageMm,group=cells.filter(c=>c.startMm>=a&&c.endMm<=b);
    const compliance=group.reduce((sum,c)=>sum+c.complianceMmPerN,0),free=group.reduce((sum,c)=>sum+c.freeExpansionMm,0);
    if(!(compliance>0))return undefinedResult(['Axial restraint interval has no positive compliance.']);
    const N=-free/compliance;for(const c of group)c.axialForceN=N;
  }
  let u=0;for(const c of cells){c.axialStressMPa=c.axialForceN/c.areaMm2;c.startDisplacementMm=u;u+=c.freeExpansionMm+c.axialForceN*c.complianceMmPerN;c.endDisplacementMm=u;}
  const origin=fixed[0]?.chainageMm??0,offset=cells.find(c=>c.startMm===origin)?.startDisplacementMm??cells.find(c=>c.endMm===origin)?.endDisplacementMm??0;
  for(const c of cells){c.startDisplacementMm-=offset;c.endDisplacementMm-=offset;}
  const reactions=fixed.map(s=>{const x=s.chainageMm,l=cells.find(c=>c.endMm===x),r=cells.find(c=>c.startMm===x);return {siteId:s.siteId,chainageMm:x,axialReactionN:(l?.axialForceN??0)-(r?.axialForceN??0),displacementMm:r?.startDisplacementMm??l?.endDisplacementMm??0};});
  const peakAxial=cells.reduce((a,b)=>Math.abs(b.axialStressMPa)>Math.abs(a.axialStressMPa)?b:a);
  let peakCombined=null;
  if(gravity.status==='CALCULATED'){
    for(const c of cells){
      const s=model.sections.find(s=>s.id===c.sectionId);
      // Combine only inside a positive-length member/axial-cell intersection.
      for(const el of gravity.memberResults??[]){
        const mid=(el.startMm+el.endMm)/2;
        if(mid<s.startMm||mid>=s.endMm)continue;
        const lo=Math.max(c.startMm,el.startMm),hi=Math.min(c.endMm,el.endMm);
        if(!(hi>lo))continue;
        const points=new Set([lo,hi,...(el.stations??[]).map(p=>p.chainageMm).filter(x=>x>lo&&x<hi)]);
        if(s.kind==='REDUCER')for(const p of recoverCombinedTaperStations(s,el,lo,hi,c.axialForceN))points.add(p.chainageMm);
        for(const x of points){
          const st=recoverSectionStation(s,el,x),axialMPa=c.axialForceN/sectionAreaAt(s,x);
          if(!Number.isFinite(st.stressMPa)||!Number.isFinite(axialMPa))continue;
          const fibers=nominalFiberStress(axialMPa,st.stressMPa,0),top=fibers.topMPa,bottom=fibers.bottomMPa,value=fibers.absoluteMPa;
          if(!peakCombined||value>peakCombined.absoluteMPa)peakCombined={sectionId:st.sectionId,physicalUid:st.physicalUid,chainageMm:x,side:st.side,memberStartMm:st.memberStartMm,memberEndMm:st.memberEndMm,axialCellStartMm:c.startMm,axialCellEndMm:c.endMm,axialSide:x===c.endMm?'LEFT':x===c.startMm?'RIGHT':'INTERIOR',topMPa:top,bottomMPa:bottom,absoluteMPa:value,axialMPa,bendingMPa:st.stressMPa};
        }
      }
    }
  }
  const limit=finite(input.combinedNormalStressLimitMPa),combinedExceeds=limit>0&&peakCombined&&peakCombined.absoluteMPa>limit;
  if(mode==='RESTRAINTS'&&fixed.length<2)warnings.push('Fewer than two axial restraints: free axial expansion, zero thermal axial force.');
  if(cells.some(c=>c.axialForceN<0))warnings.push('Thermal compression: axial elastic estimate only; buckling and geometric-stiffness effects are not evaluated.');
  if(limit!==null&&!(limit>0))warnings.push('Combined normal stress limit must be positive when entered.');
  if(combinedExceeds)warnings.push('Selected combined normal stress limit exceeded.');
  return {status:'CALCULATED',mode,originMm:origin,cells,reactions,peakAxialStressMPa:peakAxial.axialStressMPa,peakAxialStationMm:peakAxial.axialStressStationMm,peakCombined,combinedLimitMPa:limit,combinedExceeds:!!combinedExceeds,freeExpansionMm:cells.reduce((n,c)=>n+c.freeExpansionMm,0),endDisplacementMm:cells.at(-1).endDisplacementMm,forceResidualN:reactions.reduce((n,s)=>n+s.axialReactionN,0),maxRestraintDisplacementMm:reactions.reduce((n,s)=>Math.max(n,Math.abs(s.displacementMm)),0),warnings};
}
