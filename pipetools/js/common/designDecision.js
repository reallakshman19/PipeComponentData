// Read actual simultaneous-case results; never build fictitious combined extrema.
import {downloadCalculationFile} from '../network3d/calculationArchive.js';
import {rackScheduleRows} from '../../../src/engine/frame/staticResults.js';
import {nozzleDecision,diagnoseDesign} from './designDiagnosis.js';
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
 const codeRows=[],screenRows=[];let requested=0,available=0;
 for(const [caseKind,records] of [['CASE',calculation?.results?.cases??{}],['RANGE',calculation?.results?.ranges??{}]])for(const [caseId,c] of Object.entries(records))for(const [id,m] of Object.entries(c.members??{})){
  const base={id,caseId,caseKind,category:c.category??m.category??(caseKind==='RANGE'?'DISPLACEMENT_RANGE':null),...(caseKind==='RANGE'?{from:c.from,to:c.to}:{})},code=m.codeStress;
  if(code){requested++;if(finite(code.ratio)){available++;codeRows.push({...base,ratio:code.ratio,status:code.status,stressMPa:code.stressMPa,allowableMPa:code.allowableMPa??null,basis:code.equation??code.basis??null,source:code.allowableSource??code.source??null,assessmentKind:'CODE_EQUATION'});}}
  if(finite(m.ratio))screenRows.push({...base,ratio:m.ratio,status:m.status,stressMPa:m.stressMPa,allowableMPa:m.allowableMPa??null,basis:m.basis??null,source:m.allowableSource??m.source??null,assessmentKind:'NOMINAL_SCREEN'});
 }
 const screenAssessment=best(screenRows,x=>x.ratio);
 return {member,support,moment,nozzle:nozzleDecision(calculation?.results?.equipment?.rows??[],calculation?.results?.equipment?.warnings??[]),assessment:best(codeRows,x=>x.ratio)??(requested?null:screenAssessment),screenAssessment,codeCoverage:{requested,available}};
}
function stationClearanceRecords(result) {
 return (result?.states??[]).flatMap(state=>state.pairs.map(pair=>({
  a:pair.a,b:pair.b,caseId:state.id.startsWith('case:')?state.id.slice(5):'BASE',governingState:state.id,sourceKind:'Station hardware',
  minimumClearanceMm:pair.minimumClearanceMm,requestedClearanceMm:pair.requestedClearanceMm,
  criticalSegments:pair.governing?[pair.governing.left.id,pair.governing.right.id]:null,
  geometryAccuracy:{state:state.displaced?'SAMPLED_STATION_ENVELOPE':'UNDEFORMED_STATION_ENVELOPE'},
  coverage:{state:pair.issues.length||pair.coverage.some(c=>!['DECLARED','NONE'].includes(c.status))?'PARTIAL':'COMPLETE_FOR_MODEL'},
 })));
}
export function rackDecision(result){
 const r=result?.results??{},cases={BASE:r.frameResults??{},...Object.fromEntries(Object.entries(r.caseSet?.cases??{}).map(([id,c])=>[id,c.frames??{}]))};
 let member=null;for(const [caseId,frames] of Object.entries(cases))for(const [lineId,frame] of Object.entries(frames)){const m=frameDecision({[caseId]:frame}).member;if(m&&(!member||m.value>member.value))member={...m,lineId};}
 const rows=rackScheduleRows({...r,status:result?.status}),support=best(rows,x=>mag(x.forceN)),moment=best(rows,x=>mag(x.momentNmm));
 const stationChecks=stationClearanceRecords(r.stationClearance);
 const pairs=[...(r.clearancePairs??[]).map(p=>({...p,caseId:'BASE'})),...Object.values(r.caseSet?.cases??{}).flatMap(c=>(c.clearancePairs??[]).map(p=>({...p,caseId:c.id}))),...stationChecks],clearance=best(pairs,p=>p.minimumClearanceMm,true);
 const clearanceShortfall=best(pairs.filter(p=>finite(p.minimumClearanceMm)&&p.minimumClearanceMm<(p.requestedClearanceMm??0)),p=>p.minimumClearanceMm-(p.requestedClearanceMm??0),true);
 const movements=Object.values(r.caseSet?.coupling??{}).flatMap(c=>c.rows.map(x=>({...x,caseId:c.caseId,status:c.status}))),movement=best(movements,x=>finite(x.displacementMm)?Math.abs(x.displacementMm):null);
 const assessed=[],screens=[];let requested=0,available=0;
 for(const [lineId,calc] of Object.entries(r.caseSet?.lineCalculations??{})){const d=frameDecision({},calc);requested+=d.codeCoverage.requested;available+=d.codeCoverage.available;if(d.assessment?.assessmentKind==='CODE_EQUATION')assessed.push({...d.assessment,lineId});if(d.screenAssessment)screens.push({...d.screenAssessment,lineId});}
 const screenAssessment=best(screens,x=>x.ratio),clearanceIncomplete=pairs.filter(p=>p.coverage?.state!=='COMPLETE_FOR_MODEL').map(p=>({a:p.a,b:p.b,caseId:p.caseId,state:p.coverage?.state??'UNRECORDED'}));
 return {member,nozzle:nozzleDecision(r.caseSet?.derived?.equipment??[],r.caseSet?.derived?.equipmentWarnings??[]),assessment:best(assessed,x=>x.ratio)??(requested?null:screenAssessment),screenAssessment,codeCoverage:{requested,available},clearanceIncomplete,support:support?{...support,id:support.groupId,value:mag(support.forceN)}:null,moment:moment?{...moment,id:moment.groupId,value:mag(moment.momentNmm)}:null,clearance,clearanceShortfall,stationChecks,movement,coverage:{cases:Object.keys(cases).length,lines:Object.keys(r.geometries??{}).length},status:result?.status??'UNDEFINED'};
}
export function loopDecision(r){if(!r?.valid||!r.physical)return null;const s=best(r.anchorReactions??[],x=>mag(x.force));return {member:finite(r.governingStressDisplay)?{id:r.governingSegmentId??'Unknown',caseId:'THERMAL_SCREEN',value:r.governingStressDisplay}:null,support:s?{id:s.nodeId,caseId:'THERMAL_SCREEN',value:mag(s.force),displayForce:s.force}:null,status:r.status};}
const esc=v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),num=v=>finite(v)?Number(v.toPrecision(6)).toLocaleString('en-US'):'Unavailable';
export function renderDesignDecision(d,{stressUnit='MPa',forceUnit='N',momentUnit='Nmm',rack=false,loop=false,interactive=true}={}){
 if(!d)return '';const focus=(kind,r)=>interactive&&r?'<button type="button" data-decision-focus="'+esc(kind)+'" data-decision-id="'+esc(r.id??r.groupId??r.a??'')+'" data-decision-line="'+esc(r.lineId??r.a??'')+'" data-decision-case="'+esc(r.caseId??'BASE')+'">'+esc(loop?'Edit relevant loop inputs':kind.endsWith('member')?'Inspect governing member':kind.endsWith('support')||kind.endsWith('moment')?'Inspect support / restraint':'Open rack design inputs')+'</button>':'',item=(label,v,u,detail,advice)=>'<p><strong>'+esc(label)+': '+esc(num(v))+' '+esc(u)+'</strong> — '+esc(detail)+'<br><span class="muted">'+esc(advice)+'</span></p>',m=d.member,s=d.support,k=d.moment,c=d.clearance,u=d.movement;
 return '<section class="bundle-card" data-design-decision><h4>Engineering decision summary</h4><button type="button" data-decision-export="'+esc(JSON.stringify({schema:'piping-design-decision/v1',decision:d,units:{stress:stressUnit,force:forceUnit,moment:momentUnit},screeningOnly:true}))+'">Export decision JSON</button><p>'+esc(d.status??'Known results')+' · Individual actual load cases, not combined extrema. No compliance verdict.</p>'+item('Peak member screen',m?.value,stressUnit,m?[m.lineId,m.id,m.caseId].filter(Boolean).join(' / '):'Unavailable',loop?'Compare loop leg and guide alternatives.':'Inspect governing member, case and section before redesign.')+(d.assessment?item(d.assessment.assessmentKind==='CODE_EQUATION'?'Governing code equation ratio':'Governing nominal screening ratio',d.assessment.ratio,'',[d.assessment.lineId,d.assessment.id,d.assessment.caseId,d.assessment.category,d.assessment.status,d.assessment.basis].filter(Boolean).join(' / '),'Recorded allowable '+num(d.assessment.allowableMPa)+' MPa; '+(d.assessment.source??'review source and assessment basis.')+(d.assessment.caseKind==='RANGE'?' Range '+d.assessment.from+' → '+d.assessment.to:''))+(d.assessment.caseKind==='RANGE'?'':focus(rack?'rack-member':'member',d.assessment)):'')+(d.codeCoverage?.requested?'<p>Code equation utilization available for '+esc(d.codeCoverage.available)+' / '+esc(d.codeCoverage.requested)+' member/case or range records. Missing utilization is not replaced by a nominal ratio.</p>':'')+(d.codeCoverage?.requested&&d.screenAssessment?item('Separate nominal screening ratio',d.screenAssessment.ratio,'',[d.screenAssessment.lineId,d.screenAssessment.id,d.screenAssessment.caseId].filter(Boolean).join(' / '),'Nominal screen; not code utilization.'):'')+focus(loop?'loop-member':rack?'rack-member':'member',m)+item('Peak support resultant',s?.value,forceUnit,s?s.id+' / '+s.caseId:'Unavailable',rack?'Compare source-owned stiffness and geometry alternatives.':'Review restraint and signed load directions.')+focus(loop?'loop-support':rack?'rack-support':'support',s)+(s?.forceN||s?.displayForce?'<p>Signed XYZ '+esc(forceUnit)+': '+esc((s.forceN??s.displayForce).map(num).join(' / '))+'</p>':'')+(k?item('Peak moment',k.value,momentUnit,k.id+' / '+k.caseId,'Review simultaneous signed wrench and datum.')+focus(rack?'rack-moment':'moment',k):'')+(rack?item(d.clearanceIncomplete?.length?'Minimum known-model clearance (incomplete coverage)':c?.geometryAccuracy?.state==='MODEL_CAPSULE_BOUND'?'Minimum model capsule clearance':'Minimum numerical clearance',c?.minimumClearanceMm,'mm',c?c.a+' / '+c.b+' / '+c.caseId:'Unavailable','Inspect the critical pair; geometry accuracy '+(c?.geometryAccuracy?.state??'UNRECORDED')+'. Neither model bounds nor sampled clearance certify swept collision.'+(d.clearanceIncomplete?.length?' '+d.clearanceIncomplete.length+' pair/case records have incomplete or unrecorded coverage.':'') )+focus('rack-clearance',c)+(u?item('Largest shared translation',Math.abs(u.displacementMm),'mm',u.groupId+' / '+u.axis+' / '+u.caseId,'Compare explicit stiffness sensitivity.')+focus('rack-movement',u):''):'')+(d.nozzle?.governing?item('Peak sourced nozzle interaction',d.nozzle.governing.ratio,'',[d.nozzle.governing.lineId,d.nozzle.governing.id,d.nozzle.governing.caseId].filter(Boolean).join(' / '),'Actual vendor interaction; '+d.nozzle.coverage.available+' / '+d.nozzle.coverage.expected+' rows assessed.'):'')+(d.nozzle?.knownGoverning&&!d.nozzle.complete?item('Partial known nozzle interaction',d.nozzle.knownGoverning.ratio,'',[d.nozzle.knownGoverning.lineId,d.nozzle.knownGoverning.id,d.nozzle.knownGoverning.caseId].filter(Boolean).join(' / '),'Incomplete source/interaction coverage; not ranked as a complete objective.'):'')+diagnoseDesign(d).map(x=>'<p><strong>'+esc(x.kind.replaceAll('_',' '))+'</strong> · '+esc([x.lineId,x.id,x.caseId].filter(Boolean).join(' / '))+' — '+esc(x.message)+' '+esc(x.action)+'</p>').join('')+'</section>';
}

export function bindDecisionExports(host){host.querySelectorAll('[data-decision-export]').forEach(el=>el.addEventListener('click',()=>downloadCalculationFile('piping-design-decision.json',el.dataset.decisionExport,'application/json')));}
