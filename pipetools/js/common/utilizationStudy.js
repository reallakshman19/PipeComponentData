// Advisory comparison of recorded utilization, never substitute MPa or a different equation.
import {rackEndpointBasis} from '../../../src/engine/rack/caseProvenance.js';
const finite=Number.isFinite;
export const utilizationKeys=['nominalUtilization','codeUtilization'];
export function utilizationStudy(calculations={},couplingRecords=null,coverage=[]){
 const groups=Object.fromEntries(utilizationKeys.map(k=>[k,[]]));
 for(const [lineId,calc] of Object.entries(calculations))for(const [kind,records] of [['CASE',calc?.results?.cases??{}],['RANGE',calc?.results?.ranges??{}]])for(const [caseId,c] of Object.entries(records))for(const [id,m] of Object.entries(c.members??{})){
  const category=c.category??m.category??(kind==='RANGE'?'DISPLACEMENT_RANGE':null),coupling=rackEndpointBasis(couplingRecords,kind==='RANGE'?[c.from,c.to].filter(Boolean):[caseId]);
  for(const [key,r] of [['nominalUtilization',m],['codeUtilization',m.codeStress]]){
   if(!r||key==='nominalUtilization'&&r.allowableMPa==null&&r.ratio==null&&!r.allowableSource)continue;
   const source=r.allowableSource??r.source??null,basis=r.equation??r.basis??null,allowableMPa=r.allowableMPa??null,status=key==='nominalUtilization'?r.nominalStatus??r.status:r.status,warnings=key==='nominalUtilization'?r.nominalWarnings??r.warnings??[]:r.warnings??[];
   const identity=JSON.stringify([lineId,kind,caseId,c.from??null,c.to??null,id,category,basis,source,allowableMPa,r.allowableBasis??null,r.sectionBasis??null,r.factors??null,r.allowableTemperatureF??null,r.stressMeasure??null,r.nominalPressureBasis??r.pressureBasis??null,r.edition??null,r.assessmentSource??null,coupling.basis]);
   groups[key].push({lineId,id,caseId,kind,category,source,basis,allowableMPa,ratio:finite(r.ratio)?r.ratio:null,status:status??null,coupling,identity,usable:coupling.complete&&finite(r.ratio)&&r.ratio>=0&&finite(allowableMPa)&&allowableMPa>0&&!!source&&!!basis&&['CALCULATED','FAILED'].includes(status)&&!warnings.length});
  }
 }
 const missing=coverage.flatMap(a=>(a.issues??[]).filter(i=>i.reasons?.some(w=>w.includes('Requested member assessment missing')||w.includes('has no member records'))).map(i=>({lineId:a.lineId,caseId:a.caseId,id:i.id,utilizationKeys:i.utilizationKeys??utilizationKeys})));
 return Object.fromEntries(utilizationKeys.map(key=>{const rows=groups[key],missingForKey=missing.filter(x=>x.utilizationKeys.includes(key)),usable=rows.filter(x=>x.usable),governing=usable.reduce((a,x)=>!a||x.ratio>a.ratio?x:a,null),knownGoverning=rows.filter(x=>finite(x.ratio)).reduce((a,x)=>!a||x.ratio>a.ratio?x:a,null),identities=rows.map(x=>x.identity).sort();return [key,{governing,knownGoverning,identities,expected:rows.length,available:usable.length,missing:missingForKey,complete:!missingForKey.length&&rows.length>0&&rows.length===usable.length,metric:!missingForKey.length&&rows.length>0&&rows.length===usable.length?governing.ratio:null}];}));
}
export function reconcileUtilizationComparison(baseline,row,keys){
 if(row.status==='INVALID')return row;
 const metrics={...row.metrics},unknown=[...(row.unknown??[])],comparison={};let changed=false;
 for(const key of keys){const a=baseline.utilizationStudy?.[key],b=row.utilizationStudy?.[key],same=!!a?.complete&&!!b?.complete&&a.identities.length===b.identities.length&&a.identities.every((x,i)=>x===b.identities[i]);comparison[key]=same?'UNCHANGED':'INCOMPLETE_OR_CHANGED';
  if(!same){metrics[key]=null;unknown.push(key+': source population, allowable, equation or coverage differs; recorded ratios retained without a comparable ranking.');changed=true;}
 }
 return {...row,metrics,unknown:[...new Set(unknown)],utilizationComparison:comparison,status:changed&&row.status==='WITHIN_SCREEN'?'UNASSESSED':row.status};
}
