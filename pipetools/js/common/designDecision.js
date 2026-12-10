// Read actual simultaneous-case results; never build fictitious combined extrema.
import {downloadCalculationFile} from '../network3d/calculationArchive.js';
import {rackScheduleRows} from '../../../src/engine/frame/staticResults.js';
const finite=Number.isFinite,mag=v=>Array.isArray(v)&&v.length===3&&v.every(finite)?Math.hypot(...v):null;
const best=(rows,value,min=false)=>rows.reduce((a,r)=>finite(value(r))&&(!a||(min?value(r)<value(a):value(r)>value(a)))?r:a,null);
export function frameDecision(frames={},calculation=null){
 let member=null,support=null,moment=null;
 for(const [caseId,frame] of Object.entries(frames)){
  const r=frame?.results??{};
  for(const [id,m] of Object.entries(r.componentResults??r.memberResults??{})){
   const value=m.nominalMaxEquivalentStressMPa??m.sampledNominalVMMPa;
   if(finite(value)&&(!member||value>member.value))member={id,caseId,value,status:frame.status};
  }
  for(const [id,n] of Object.entries(r.nodeResults??{})){
   if(!Array.isArray(n.reaction)||n.reaction.length!==6||!n.reaction.every(finite))continue;
   const forceN=n.reaction.slice(0,3),momentNmm=n.reaction.slice(3),row={id,caseId,forceN,momentNmm,status:frame.status};
   if(!support||mag(forceN)>support.value)support={...row,value:mag(forceN)};
   if(!moment||mag(momentNmm)>moment.value)moment={...row,value:mag(momentNmm)};
  }
 }
 const assessments=[];for(const [caseId,c] of Object.entries(calculation?.results?.cases??{}))for(const [id,m] of Object.entries(c.members??{})){const code=m.codeStress??m,ratio=code.ratio??m.ratio;if(finite(ratio))assessments.push({id,caseId,ratio,status:code.status??m.status,stressMPa:code.stressMPa??m.stressMPa,allowableMPa:code.allowableMPa??m.allowableMPa??null,basis:code.basis??m.basis??null,source:code.source??null});}
 return {member,support,moment,assessment:best(assessments,x=>x.ratio)};
}
export function rackDecision(result){
 const r=result?.results??{},cases={BASE:r.frameResults??{},...Object.fromEntries(Object.entries(r.caseSet?.cases??{}).map(([id,c])=>[id,c.frames??{}]))};
 let member=null;for(const [caseId,frames] of Object.entries(cases))for(const [lineId,frame] of Object.entries(frames)){const m=frameDecision({[caseId]:frame}).member;if(m&&(!member||m.value>member.value))member={...m,lineId};}
 const rows=rackScheduleRows({...r,status:result?.status}),support=best(rows,x=>mag(x.forceN)),moment=best(rows,x=>mag(x.momentNmm));
 const pairs=[...(r.clearancePairs??[]).map(p=>({...p,caseId:'BASE'})),...Object.values(r.caseSet?.cases??{}).flatMap(c=>(c.clearancePairs??[]).map(p=>({...p,caseId:c.id})))],clearance=best(pairs,p=>p.minimumClearanceMm,true);
 const movements=Object.values(r.caseSet?.coupling??{}).flatMap(c=>c.rows.map(x=>({...x,caseId:c.caseId,status:c.status}))),movement=best(movements,x=>finite(x.displacementMm)?Math.abs(x.displacementMm):null);
 const assessed=[];for(const [lineId,calc] of Object.entries(r.caseSet?.lineCalculations??{})){const a=frameDecision({},calc).assessment;if(a)assessed.push({...a,lineId});}
 return {member,assessment:best(assessed,x=>x.ratio),support:support?{...support,id:support.groupId,value:mag(support.forceN)}:null,moment:moment?{...moment,id:moment.groupId,value:mag(moment.momentNmm)}:null,clearance,movement,coverage:{cases:Object.keys(cases).length,lines:Object.keys(r.geometries??{}).length},status:result?.status??'UNDEFINED'};
}
export function loopDecision(r){if(!r?.valid||!r.physical)return null;const s=best(r.anchorReactions??[],x=>mag(x.force));return {member:finite(r.governingStressDisplay)?{id:r.governingSegmentId??'Unknown',caseId:'THERMAL_SCREEN',value:r.governingStressDisplay}:null,support:s?{id:s.nodeId,caseId:'THERMAL_SCREEN',value:mag(s.force),displayForce:s.force}:null,status:r.status};}
const esc=v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),num=v=>finite(v)?Number(v.toPrecision(6)).toLocaleString('en-US'):'Unavailable';
export function renderDesignDecision(d,{stressUnit='MPa',forceUnit='N',momentUnit='Nmm',rack=false,loop=false,interactive=true}={}){
 if(!d)return '';const focus=(kind,r)=>interactive&&r?'<button type="button" data-decision-focus="'+esc(kind)+'" data-decision-id="'+esc(r.id??r.groupId??r.a??'')+'" data-decision-line="'+esc(r.lineId??r.a??'')+'" data-decision-case="'+esc(r.caseId??'BASE')+'">'+esc(loop?'Edit relevant loop inputs':kind.endsWith('member')?'Inspect governing member':kind.endsWith('support')||kind.endsWith('moment')?'Inspect support / restraint':'Open rack design inputs')+'</button>':'',item=(label,v,u,detail,advice)=>'<p><strong>'+esc(label)+': '+esc(num(v))+' '+esc(u)+'</strong> — '+esc(detail)+'<br><span class="muted">'+esc(advice)+'</span></p>',m=d.member,s=d.support,k=d.moment,c=d.clearance,u=d.movement;
 return '<section class="bundle-card" data-design-decision><h4>Engineering decision summary</h4><button type="button" data-decision-export="'+esc(JSON.stringify({schema:'piping-design-decision/v1',decision:d,units:{stress:stressUnit,force:forceUnit,moment:momentUnit},screeningOnly:true}))+'">Export decision JSON</button><p>'+esc(d.status??'Known results')+' · Individual actual load cases, not combined extrema. No compliance verdict.</p>'+item('Peak member screen',m?.value,stressUnit,m?[m.lineId,m.id,m.caseId].filter(Boolean).join(' / '):'Unavailable',loop?'Compare depth and guide alternatives.':'Inspect governing member, case and section before redesign.')+(d.assessment?item('Governing recorded assessment ratio',d.assessment.ratio,'',[d.assessment.lineId,d.assessment.id,d.assessment.caseId,d.assessment.status,d.assessment.basis].filter(Boolean).join(' / '),'Recorded allowable '+num(d.assessment.allowableMPa)+' MPa; review source and assessment basis.')+focus(rack?'rack-member':'member',d.assessment):'')+focus(loop?'loop-member':rack?'rack-member':'member',m)+item('Peak support resultant',s?.value,forceUnit,s?s.id+' / '+s.caseId:'Unavailable',rack?'Compare source-owned stiffness and geometry alternatives.':'Review restraint and signed load directions.')+focus(loop?'loop-support':rack?'rack-support':'support',s)+(s?.forceN||s?.displayForce?'<p>Signed XYZ '+esc(forceUnit)+': '+esc((s.forceN??s.displayForce).map(num).join(' / '))+'</p>':'')+(k?item('Peak moment',k.value,momentUnit,k.id+' / '+k.caseId,'Review simultaneous signed wrench and datum.')+focus(rack?'rack-moment':'moment',k):'')+(rack?item('Minimum sampled clearance',c?.minimumClearanceMm,'mm',c?c.a+' / '+c.b+' / '+c.caseId:'Unavailable','Inspect the critical pair; sampled clearance is not a swept collision check.')+focus('rack-clearance',c)+(u?item('Largest shared translation',Math.abs(u.displacementMm),'mm',u.groupId+' / '+u.axis+' / '+u.caseId,'Compare explicit stiffness sensitivity.')+focus('rack-movement',u):''):'')+'</section>';
}

export function bindDecisionExports(host){host.querySelectorAll('[data-decision-export]').forEach(el=>el.addEventListener('click',()=>downloadCalculationFile('piping-design-decision.json',el.dataset.decisionExport,'application/json')));}
