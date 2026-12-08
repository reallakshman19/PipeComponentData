import {solveBeamModes} from '../../../src/engine/screening/beamModes.js';
import {screenFIT,FIT_SOURCE,number} from './fitScreening.js';
export const DEFAULT_MODAL_CELL_M=.5;
export function analyzeSpanFrequency(input,model,result){
 const unavailable=reason=>({status:'UNDEFINED',reason,modes:[]});
 if(result.status!=='CALCULATED'||!model.solverInput)return unavailable('Resolve active supports and section mass/stiffness first.');
 const loads=model.solverInput.loads,sections=model.sections,cuts=[...new Set([...sections.flatMap(s=>[s.startMm,s.endMm]),...loads.filter(l=>l.chainageMm==null).flatMap(l=>[l.startMm,l.endMm])])].sort((a,b)=>a-b);
 const cells=[];
 for(let i=1;i<cuts.length;i++){
  const a=cuts[i-1],b=cuts[i],x=(a+b)/2,s=sections.find(s=>x>=s.startMm&&x<s.endMm);
  const weight=loads.filter(l=>l.chainageMm==null&&x>=l.startMm&&x<l.endMm).reduce((n,l)=>n+l.forceN*1000/(l.endMm-l.startMm),0);
  if(!s||weight<-1e-8)return unavailable('Invalid modal mass ownership.');
  cells.push({startM:a/1000,endM:b/1000,EI_Nm2:s.EI_Nmm2/1e6,massKgM:Math.max(0,weight)/9.81});
 }
 const pointMasses=model.components.map(c=>({xM:c.chainageMm/1000,massKg:c.massKg}));
 const supports=model.supports.map(s=>({xM:s.chainageMm/1000,fixedRotation:s.fixedRotation===true,released:result.releasedSiteIds?.includes(s.siteId)??false,springNm:s.stiffnessNPerMm==null?null:s.stiffnessNPerMm*1000}));
 const maxCellM=Object.hasOwn(input,'modalCellM')?number(input.modalCellM):DEFAULT_MODAL_CELL_M;
 const resultModes=solveBeamModes({sections:cells,supports,pointMasses,maxCellM});
 return {...resultModes,caseName:input.gravityCase??'OPERATING',massBasis:{distributed:'Net declared gravity weight / 9.81; replacement footprint removed',point:'Explicit component masses only; applied point forces are not assumed masses',pointForceCount:model.pointLoads.length,componentMassKg:pointMasses.reduce((n,p)=>n+p.massKg,0)},warnings:['Vertical-plane linear elastic modes about the static contact state; no axial geometric stiffness, pressure/flow coupling, damping or 3D frequency claim.',...(model.pointLoads.length?['Applied point forces are not dynamic masses. Enter actual component mass separately if applicable.']:[])]};
}
export function analyzeSpanFIT(input,model,result,frequency){
 const empty=(status,reason)=>({status,reason,rows:[],governing:null,source:FIT_SOURCE});
 if((input.gravityCase??'OPERATING')!=='OPERATING')return empty('NOT_APPLICABLE','FIT is an operating-flow screening.');
 if(!input.fitPhase)return empty('NOT_REQUESTED','Select the operating fluid phase and flow basis.');
 if(result.status!=='CALCULATED'||!model.sections.length)return empty('UNDEFINED','Resolve operating geometry and active support layout.');
 const sites=model.supports.filter(s=>!result.releasedSiteIds?.includes(s.siteId)).map(s=>s.chainageMm).sort((a,b)=>a-b);
 if(!sites.length)return empty('UNDEFINED','No active supports.');
 const L=Math.max(sites[0],model.endMm-sites.at(-1),...sites.slice(1).map((x,i)=>x-sites[i]))/1000;
 const f=input.fitFrequencyBasis==='MEASURED'?number(input.fitMeasuredHz):input.fitFrequencyBasis==='VERTICAL_ACCEPTED'?frequency.modes[0]?.frequencyHz??null:null;
 const rows=[];
 for(const s of model.sections){
  const samples=[[s.startMm,s.startCalculation],[ (s.startMm+s.endMm)/2,s.calculation],[s.endMm,s.endCalculation]];
  for(const [x,c] of samples){
   const row=screenFIT({D:c.row.odMm,t:c.row.thicknessMm,L,input,density:c.engineering?.fluidDensityKgM3,frequency:f});
   rows.push({...row,sectionId:s.id,chainageMm:x,geometrySource:s.sourceId??s.geometryBasis});
  }
 }
 const valid=rows.filter(s=>s.status==='CALCULATED');
 const governing=valid.length?valid.reduce((a,b)=>b.lof>a.lof?b:a):null;
 const refined=valid.filter(s=>s.advancedLof!=null).reduce((a,b)=>!a||b.advancedLof>a.advancedLof?b:a,null);
 const warnings=['Span-based classification is a vertical-layout estimate. Confirm actual support arrangement in all directions; use explicit class when known. Nominal wall for workbook FIT basis; sampled reducer stations, not exact continuous extrema.','Advanced FIT requires a confirmed applicable fundamental frequency (1–3 Hz inclusive) and flexible standard LOF ≥1.'];
 if(input.fitPhase==='MULTIPHASE')warnings.push('Homogeneous mixture density used for FIT; set operating structural fluid density consistently for modal mass.');
 if(sites[0]>0||sites.at(-1)<model.endMm)warnings.push('Overhang included in unsupported-length estimate; confirm actual support arrangement.');
 if(model.supports.some(s=>s.stiffnessNPerMm!=null))warnings.push('Span classification alone does not capture spring flexibility; verify explicit class.');
 if(valid.length!==rows.length)warnings.push('Some stations are outside the resolved screening basis; governing value covers valid samples only.');
 return {status:valid.length===rows.length?'CALCULATED':valid.length?'PARTIAL':'UNDEFINED',rows,governing,refined,spanM:L,frequencyBasis:input.fitFrequencyBasis??'STANDARD_ONLY',frequencyHz:f,source:FIT_SOURCE,warnings};
}
