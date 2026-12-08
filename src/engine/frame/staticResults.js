import {combineWrenches,fromFrameReaction,toNozzleLoads} from '../equipment/wrench3d.js';
import {vendorInteraction} from '../equipment/nozzleEval.js';

const finite=Number.isFinite;
export function reactionSchedule(geometry,frames={}){
 const rows=[];
 for(const [caseId,frame] of Object.entries(frames)){
  for(const n of geometry?.nodes??[]){
   const r=frame?.results?.nodeResults?.[n.id];
   if(!r||!(r.fixed?.length||r.springs?.some(v=>v>0)||r.contacts?.some(c=>c.active)||r.reaction?.some(v=>Math.abs(v)>1e-8)))continue;
   const w=fromFrameReaction(frame,geometry,n.id);
   rows.push({caseId,nodeId:n.id,status:frame.status,...w});
  }
 }
 return rows;
}
// Signed arithmetic of available support wrenches; never combine scalar stress peaks.
// A result can be useful without being a newly solved equilibrium state.
export function evaluateReactionCombination({geometry,frames={},nodeId,terms=[],pointMm,orientation,allowables,interactionMethod='max'}={}){
 const n=geometry?.nodes?.find(n=>n.id===nodeId),point=pointMm??(n?[n.x,n.y,n.z]:null);
 const warnings=[],used=[];
 if(!n||!Array.isArray(terms)||!terms.length)return {status:'UNDEFINED',warnings:['Select a node and at least one load-case term.'],wrench:null};
 for(const t of terms){
  if(!finite(t.factor)){warnings.push('Invalid factor for '+t.caseId);continue;}
  if(t.factor===0)continue;
  try{const frame=frames[t.caseId],wrench=fromFrameReaction(frame,geometry,nodeId);
   if(frame.status!=='CALCULATED')warnings.push(t.caseId+': partial frame result.');
   used.push({factor:t.factor,wrench,caseId:t.caseId});
  }catch(e){warnings.push(t.caseId+': '+e.message);}
 }
 if(!used.length)return {status:'UNDEFINED',warnings,wrench:null};
 if(used.length>1&&used.some(t=>frames[t.caseId]?.results?.contact?.records?.length))warnings.push('Arithmetic of independently solved contact states is not a new static equilibrium state.');
 const wrench=combineWrenches(used,point);
 let local=null,vendor=null;
 if(orientation)try{local=toNozzleLoads(wrench,point,orientation);vendor=vendorInteraction(local,allowables,interactionMethod);}catch(e){warnings.push(e.message);}
 const status=vendor?.status==='EXCEEDS'?'FAILED':warnings.length||orientation&&(!vendor||vendor.status!=='WITHIN')?'PARTIAL':'CALCULATED';
 return {status,warnings,wrench,local,vendor,terms:used.map(t=>({caseId:t.caseId,factor:t.factor})),basis:'SIGNED_SUPPORT_WRENCH_ARITHMETIC'};
}
export function rackScheduleRows(result={}){
 const rows=[],append=(caseId,groups,status)=>{for(const g of Object.values(groups??{}))rows.push({caseId,groupId:g.id,stationMm:g.stationMm,elevationMm:g.elevationMm,status,forceN:g.pipeOnRackForceN??g.forceN.map(v=>-v),momentNmm:g.pipeOnRackMomentNmm??g.momentNmm.map(v=>-v),contributors:g.contributors?.length??0});};
 append('BASE',result.supportGroups,result.status??'BASE');
 for(const c of Object.values(result.caseSet?.cases??{}))append(c.id,c.supportGroups,c.status);
 return rows;
}
export function rackScheduleCsv(rows=[]){
 const cell=v=>{if(v==null)return '';if(typeof v==='number')return finite(v)?String(v):'';const s=String(v),safe=/^[=+\-@\t\r]/.test(s)?"'"+s:s;return '"'+safe.replaceAll('"','""')+'"';};
 return ['Case,Support,Station mm,Elevation mm,Status,Fx N,Fy N,Fz N,Mx Nm,My Nm,Mz Nm,Contributors',...rows.map(r=>[r.caseId,r.groupId,r.stationMm,r.elevationMm,r.status,...r.forceN,...r.momentNmm.map(v=>v/1000),r.contributors].map(cell).join(','))].join('\r\n');
}
