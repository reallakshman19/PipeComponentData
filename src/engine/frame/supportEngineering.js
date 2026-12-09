import {DOF_KEYS,supportKind} from './supportPresets.js';
const finite=Number.isFinite;
export function supportCaseRecords(geometry,frames,exclude=[]){
 const rows=[];
 for(const [caseId,frame] of Object.entries(frames??{}))for(const n of geometry?.nodes??[]){
  if(exclude.includes(n.id)||n.meta?.analysisDatum===true)continue;const r=frame?.results?.nodeResults?.[n.id];if(!r)continue;
  const motion=r.displacement?.length===3&&r.rotation?.length===3?[...r.displacement,...r.rotation]:r.displacement;
  const fixed=r.fixed??[],springs=r.springs??[],contacts=r.contacts??[];
  if(!fixed.length&&!springs.some(k=>k>0)&&!contacts.length)continue;
  const elastic=springs.flatMap((k,i)=>finite(k)&&k>0&&finite(motion?.[i])?[{dof:DOF_KEYS[i],stiffness:k,motion:motion[i],pipeOnSpring:k*motion[i],basis:'ZERO_REFERENCE_LINEAR_SPRING'}]:[]);
  const kind=supportKind(n),families=[];if(fixed.length===6)families.push('ANCHOR');else if(fixed.length===1&&['x','y','z'].includes(fixed[0]))families.push(fixed[0]==='z'&&!String(n.restraint).startsWith('STOP')?'REST':'LINE_STOP');else if(fixed.length===2&&fixed.every(x=>['x','y','z'].includes(x)))families.push('GUIDE');else if(fixed.length)families.push('CUSTOM_RESTRAINT');if(contacts.length)families.push('CONTACT');if(elastic.length)families.push('SPRING');
  rows.push({caseId,nodeId:n.id,kind,families,status:frame.status,fixed:[...fixed],contact:contacts.map(c=>({id:c.id,mode:c.mode,active:c.active,normalReactionN:c.normalReactionN??null})),elastic,motion,pipeOnSupport:r.reaction?.map(x=>-x)??null});
 }return rows;
}
/** Compare actual linear-spring response; no preload or vendor selection inferred. */
export function springCaseStudy(rows,{nodeId,dof,coldCaseId,hotCaseId,allowableVariabilityPct,designHotLoad}={}){
 const find=id=>rows.find(r=>r.nodeId===nodeId&&r.caseId===id),cold=find(coldCaseId),hot=find(hotCaseId),a=cold?.elastic.find(x=>x.dof===dof),b=hot?.elastic.find(x=>x.dof===dof);
 if(!a||!b)return {status:'UNAVAILABLE',warnings:['Select two cases with an actual spring on the same DOF.']};
 const travel=b.motion-a.motion,delta=b.pipeOnSpring-a.pipeOnSpring,hotAbs=Math.abs(b.pipeOnSpring),variability=hotAbs>0?100*Math.abs(delta)/hotAbs:null,warnings=[];
 if(a.stiffness!==b.stiffness)warnings.push('Spring rates differ across cases; variation is not travel times a common rate.');
 if(a.pipeOnSpring*b.pipeOnSpring<0)warnings.push('Signed spring load reverses direction; check preload and physical support type.');
 if(hotAbs===0)warnings.push('Zero hot load: percentage variation undefined.');
 if([cold,hot].some(r=>r.status!=='CALCULATED'))warnings.push('One or both input cases are partial.');
 const maxRate=finite(allowableVariabilityPct)&&allowableVariabilityPct>=0&&finite(designHotLoad)&&designHotLoad>0&&Math.abs(travel)>0?designHotLoad*allowableVariabilityPct/(100*Math.abs(travel)):null;
 return {status:warnings.length?'PARTIAL':'CALCULATED',nodeId,dof,coldCaseId,hotCaseId,coldLoad:a.pipeOnSpring,hotLoad:b.pipeOnSpring,coldRate:a.stiffness,hotRate:b.stiffness,travel,deltaLoad:delta,variabilityPct:variability,maximumRateAtSpecifiedTravel:maxRate,warnings:[...warnings,'Rate estimate assumes specified travel remains unchanged; re-solve proposed spring and verify vendor preload/travel.']};
}
