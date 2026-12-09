import {settingsFor,executeStaticCase} from './caseExecution.js';
import {supportCaseRecords,springCaseStudy} from './supportEngineering.js';
import {DOF_KEYS} from './supportPresets.js';
const finite=Number.isFinite;
/** Independent linear static re-equilibration. Only the selected spring changes.
 * A candidate is a calculation, not an applied edit or vendor spring selection.
 */
export function solveSpringCandidates({geometry,spec,nodeId,dof,coldCaseId,hotCaseId,rates,designHotLoad,allowableVariabilityPct}={}){
 const warnings=[],records=[],cases=[coldCaseId,hotCaseId].map(id=>spec?.cases?.find(c=>c.id===id));
 if(!geometry?.nodes?.some(n=>n.id===nodeId)||!DOF_KEYS.includes(dof)||coldCaseId===hotCaseId||cases.some(c=>!c))return {status:'UNAVAILABLE',records,warnings:['Select a physical node, DOF and two different available independent cases.']};
 for(const rate of rates??[]){
  if(!finite(rate)||rate<=0){records.push({rate,status:'UNAVAILABLE',warnings:['Enter a positive finite candidate stiffness.']});continue;}
  const frames={},settingsByCase={},notes=[];
  for(const c of cases)try{
   const s=settingsFor(spec.baseSettings,c);
   if(s.contactRestart||s.frozenContactStates||s.incrementalContact||s.modalAnalysis||s.responseSpectrum)throw Error('History-dependent or dynamic case cannot be replayed as an independent spring design case.');
   const prior=s.nodeOverrides?.[nodeId]??{};
   const next={...s,nodeOverrides:{...s.nodeOverrides,[nodeId]:{...prior,springs:{...prior.springs,[dof]:rate}}}};
   settingsByCase[c.id]=next;const f=executeStaticCase(geometry,next);
   if(f.results?.nodeResults?.[nodeId]?.fixed?.includes(dof))notes.push(c.id+': candidate DOF also has a prescribed restraint; spring motion is constrained.');
   frames[c.id]=f;
  }catch(e){notes.push(c.id+': '+e.message);}
  const r=springCaseStudy(supportCaseRecords(geometry,frames),{nodeId,dof,coldCaseId,hotCaseId,designHotLoad,allowableVariabilityPct});
  const loadError=finite(designHotLoad)&&designHotLoad>0&&finite(r.hotLoad)?Math.abs(r.hotLoad)-designHotLoad:null;
  const limitMargin=finite(allowableVariabilityPct)&&allowableVariabilityPct>=0&&finite(r.variabilityPct)?allowableVariabilityPct-r.variabilityPct:null;
  records.push({...r,rate,status:r.status==='UNAVAILABLE'?'UNAVAILABLE':notes.length||r.status==='PARTIAL'?'PARTIAL':'CALCULATED',loadError,limitMargin,caseResults:Object.fromEntries(Object.entries(frames).map(([id,f])=>[id,{status:f.status,equilibrium:f.results.globalEquilibrium,contactStates:(f.results.contact?.records??[]).map(x=>({id:x.id,mode:x.mode})),supportReactions:supportCaseRecords(geometry,{[id]:f}).map(x=>({nodeId:x.nodeId,wrench:x.pipeOnSupport})),maxNominalStressMPa:Object.values(f.results.componentResults??{}).reduce((m,x)=>finite(x.nominalMaxEquivalentStressMPa)?Math.max(m??0,x.nominalMaxEquivalentStressMPa):m,null)}])),warnings:[...notes,...(r.warnings??[]).filter(w=>!w.startsWith('Rate estimate assumes'))]});
 }
 if(!records.length)warnings.push('Enter one or more candidate stiffnesses.');
 return {status:records.length&&records.every(r=>r.status==='CALCULATED')?'CALCULATED':records.some(r=>r.status!=='UNAVAILABLE')?'PARTIAL':'UNAVAILABLE',nodeId,dof,coldCaseId,hotCaseId,records,warnings:[...warnings,'Candidate rate changes both load and travel; no vendor preload, rated travel or installation acceptance inferred. Source model unchanged.']};
}
