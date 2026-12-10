// Bounded, explicit native-result feedback. Not a new solver or guarantee of feasibility.
import {buildNestingProfiles} from './rackNestingProfiles.js';
export function adaptiveSteps(raw){
 const s=String(raw??'').trim();if(!s)return [];
 return s.split(/[,;\s]+/).filter(Boolean).map(t=>{const n=Number(t);if(!Number.isFinite(n)||n<=0)throw Error('Adaptive increments must be positive mm values.');return n;});
}
export function chooseAdaptiveSeed(rows,limit){
 const valid=rows.filter(r=>r.status!=='INVALID'&&!r.realizationIssues?.length&&Number.isFinite(r.metrics?.clearance)&&r.decision?.clearance);
 // Choose the best observed clearance; recommendation still needs all entered constraints.
 return valid.reduce((best,r)=>!best||r.metrics.clearance>best.metrics.clearance||r.metrics.clearance===best.metrics.clearance&&r.status==='WITHIN_SCREEN'&&best.status!=='WITHIN_SCREEN'? r:best,null);
}
export function adaptiveRackPatch(project,assets,seed,step,limits,bounds,apply){
 const pair=seed?.decision?.clearance,goal=Math.max(limits.clearance??0,pair?.requestedClearanceMm??0,project.structuralSettings?.rackSpacingMargin??0);
 if(!pair||!Number.isFinite(pair.minimumClearanceMm))return {reason:'No native governing clearance pair.'};
 if(pair.minimumClearanceMm>=goal)return {reason:'Governing clearance meets entered margin; no clearance refinement needed.'};
 const current=apply(project,seed.patch),a=current.lines.find(l=>l.id===pair.a),b=current.lines.find(l=>l.id===pair.b);
 if(!a||!b||a.physicalRoute||b.physicalRoute)return {reason:'Governing pair contains actual routes; author physical node alternatives.'};
 const layout=buildNestingProfiles(current,assets,[Math.max(0,goal-pair.minimumClearanceMm)+step],goal)[0];
 const group=layout.groups?.find(g=>g.includes(a.id)&&g.includes(b.id));
 if(!group)return {reason:'Governing pair is not in one same-tier/direction nest; use explicit bay or route alternatives.'};
 const individual={...seed.patch.individual};
 for(const id of group){
  const v=layout.individual[id];if(!v)continue;
  if(bounds.depth!=null&&v.H_ft>bounds.depth||bounds.width!=null&&v.W_ft>bounds.width)return {reason:'Proposed dimensions exceed entered adaptive bounds at '+id+'.'};
  individual[id]={...individual[id],...v};
 }
 return {patch:{...seed.patch,individual,adaptiveFrom:seed.id,adaptivePair:{a:pair.a,b:pair.b,caseId:pair.caseId,clearanceMm:pair.minimumClearanceMm,criticalSegments:pair.criticalSegments??null},adaptiveStepMm:step,nestingNotes:layout.notes}};
}
