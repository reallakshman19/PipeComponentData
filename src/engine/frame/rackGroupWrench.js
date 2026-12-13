// Achieved signed support loads transported to the global model coordinate origin.
// This is a reporting datum, not a selected rack structural design reference.
import {combineWrenches} from '../equipment/wrench3d.js';
const valid=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
export function rackGroupWrenches(geometry,reactions=[]){
 const groups=new Map((geometry?.nodes??[]).filter(n=>n.meta?.rackGroup&&!n.meta?.analysisDatum).map(n=>[n.id,n.meta.rackGroup]));
 const cases=new Map();
 for(const r of reactions){const groupId=groups.get(r.nodeId);if(!groupId)continue;const key=JSON.stringify([r.caseId,groupId]);if(!cases.has(key))cases.set(key,{caseId:r.caseId,groupId,contributors:[],missing:[],terms:[],status:'CALCULATED'});const g=cases.get(key);g.contributors.push(r.nodeId);if(r.status!=='CALCULATED')g.status='PARTIAL';if(!valid(r.forceN)||!valid(r.momentNmm)||!valid(r.pointMm)){g.missing.push(r.nodeId);g.status='PARTIAL';continue;}g.terms.push({factor:1,wrench:r});}
 return [...cases.values()].map(({terms,...g})=>{const pointMm=[0,0,0],w=terms.length?combineWrenches(terms,pointMm):null;return {...g,pointMm,forceN:w?.forceN??null,momentNmm:w?.momentNmm??null,basis:'PIPE_ON_RACK_AT_GLOBAL_MODEL_ORIGIN',coverage:g.missing.length?'PARTIAL':'AVAILABLE'};});
}
