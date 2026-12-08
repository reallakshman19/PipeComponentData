import {solveSpanFrequency} from './spanFrequency.js';
import {calculateFIT,FIT_SOURCE} from './fitScreening.js';
export function analyzeSpanVibration(input,a){
 const caseName=input.gravityCase??'OPERATING',settings=input.fitCases?.[caseName]??{},mesh=Object.hasOwn(input,'frequencyElementsPerSpan')?input.frequencyElementsPerSpan:12;
 const frequency=solveSpanFrequency(a.model,a.result,mesh==null||mesh===''?NaN:Number(mesh));
 const active=a.model.supports.filter(s=>!a.result.releasedSiteIds?.includes(s.siteId)),bays=active.slice(1).map((s,i)=>(s.chainageMm-active[i].chainageMm)/1000);
 const spanM=bays.length?Math.max(...bays):null;
 const warnings=[];
 if(active.length&&(active[0].chainageMm>0||active.at(-1).chainageMm<a.model.endMm))warnings.push('Overhang present; longest supported bay is the workbook span input. Cantilever effects are included in frequencies but not explicitly in FIT correlation.');
 const sections=a.result.status==='CALCULATED'?a.model.sections:[];
 if(settings.phase==='MULTIPHASE')warnings.push('FIT mixture density is calculated from phase flows; modal mass still uses the gravity-case density. Reconcile the process density with the structural input.');
 if(settings.flowBasis==='VELOCITY'&&new Set(sections.map(s=>s.odMm+'|'+s.wallMm)).size>1)warnings.push('Entered velocity applies to every section. For variable bores, select mass-flow basis to conserve flow.');
 const rows=sections.map(s=>({sectionId:s.id,startMm:s.startMm,endMm:s.endMm,...calculateFIT({...settings,odMm:s.odMm,wallMm:s.wallMm,spanM,densityKgM3:s.calculation.engineering.fluidDensityKgM3,frequencyHz:frequency.modes[0]?.frequencyHz})}));
 const calculated=rows.filter(x=>x.status==='CALCULATED');
 const governing=calculated.length?calculated.reduce((a,b)=>b.lof>a.lof?b:a):null;
 const refinedRows=calculated.filter(x=>Number.isFinite(x.refinedLof)),governingRefined=refinedRows.length?refinedRows.reduce((a,b)=>b.refinedLof>a.refinedLof?b:a):null;
 const fit={governingRefined,status:!calculated.length?'UNDEFINED':calculated.length===rows.length?'CALCULATED':'PARTIAL',source:FIT_SOURCE,rows,governing,warnings:[...warnings,...new Set(rows.flatMap(x=>x.warnings))]};
 if(!rows.length)fit.warnings.push('No resolved physical section for FIT.');
 return {caseName,frequency,fit};
}
