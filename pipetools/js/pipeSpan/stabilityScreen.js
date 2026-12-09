import {geometryAt} from './sectionRecovery.js';
// Advisory pin-pin idealization with minimum section EI and maximum compression.
export function analyzeCompressionStability(model,result,thermal){
 if(thermal.status==='OFF')return {status:'NOT_APPLICABLE',rows:[],warnings:[],governing:null};
 if(thermal.status!=='CALCULATED'||result.status!=='CALCULATED')return {status:'UNDEFINED',rows:[],warnings:['Compression stability requires resolved thermal and gravity response.'],governing:null};
 const compression=thermal.cells.filter(c=>c.axialForceN<0),rows=[],warnings=[];
 if(!compression.length)return {status:'NOT_APPLICABLE',rows,warnings,governing:null};
 const active=model.supports.filter(s=>!result.releasedSiteIds?.includes(s.siteId));
 for(const plane of ['VERTICAL','LATERAL']){
  const known=plane==='VERTICAL'?active.filter(s=>s.stiffnessNPerMm==null&&s.twoWay):model.supports.filter(s=>s.lateralRestraint==='PIN');
  const unknown=plane==='LATERAL'&&model.supports.some(s=>!['PIN','FREE'].includes(s.lateralRestraint));
  const bounds=[...new Set([0,...known.map(s=>s.chainageMm),model.endMm])].sort((a,b)=>a-b);
  for(let i=1;i<bounds.length;i++){
   const startMm=bounds[i-1],endMm=bounds[i],cs=compression.filter(c=>c.startMm<endMm&&c.endMm>startMm);
   if(!cs.length)continue;
   const bracketed=known.some(s=>s.chainageMm===startMm)&&known.some(s=>s.chainageMm===endMm);
   const N=Math.max(...cs.map(c=>-c.axialForceN)),sections=model.sections.filter(s=>s.startMm<endMm&&s.endMm>startMm);
   const values=sections.flatMap(s=>{
    if(s.stiffnessBasis==='COMPONENT_USER_EI')return plane==='VERTICAL'?[s.EI_Nmm2]:[];
    const a=geometryAt(s,Math.max(startMm,s.startMm)),b=geometryAt(s,Math.min(endMm,s.endMm));
    const E=s.calculation?.engineering?.E,f=plane==='VERTICAL'?(s.factor??1):1,D=Math.min(a.odMm,b.odMm),t=Math.min(a.effectiveWallMm,b.effectiveWallMm);
    return [E*f*Math.PI/64*(D**4-(D-2*t)**4)];
   });
   const EI=values.length&&values.every(x=>Number.isFinite(x)&&x>0)&&!(plane==='LATERAL'&&sections.some(s=>s.stiffnessBasis==='COMPONENT_USER_EI'))?Math.min(...values):null;
   const pcr=bracketed&&!unknown&&EI>0?Math.PI**2*EI/(endMm-startMm)**2:null;
   rows.push({plane,startMm,endMm,compressionN:N,minEI_Nmm2:EI,effectiveLengthMm:bracketed?endMm-startMm:null,criticalN:pcr,utilization:pcr>0?N/pcr:null,status:pcr>0?'SCREENED':'UNRESOLVED',basis:'PIN_PIN_MIN_EI_MAX_COMPRESSION'});
  }
 }
 if(rows.some(x=>x.status==='UNRESOLVED'))warnings.push('Compression stability incomplete: declare lateral PIN/FREE restraints; vertical requires active rigid two-way boundaries. Unbracketed/unknown bays not assigned an invented effective length.');
 const resolved=rows.filter(x=>Number.isFinite(x.utilization)),governing=resolved.length?resolved.reduce((a,b)=>b.utilization>a.utilization?b:a):null;
 if(governing?.utilization>=1)warnings.push('Euler compression screen reaches/exceeds unity; review restraint layout and stability. Linear gravity/modal results do not include geometric stiffness.');
 return {status:!resolved.length?'UNDEFINED':rows.some(x=>x.status==='UNRESOLVED')?'PARTIAL':'SCREENED',rows,governing,warnings};
}
