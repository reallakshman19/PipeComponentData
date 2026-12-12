// Persist inputs and advisory revision identity, not solver results.
import {nozzleWitness} from './designDiagnosis.js';
import {rackLinePatches} from '../bundle/rackLineAlternatives.js';
import {designRevision,rackCatalogRevision} from '../../../src/engine/rack/rackRevision.js';
export {designRevision,rackCatalogRevision};
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>[k,stable(v[k])])):v;
const equal=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const snap=(o,k)=>Object.hasOwn(o??{},k)&&o[k]!==undefined?{exists:true,value:structuredClone(o[k])}:{exists:false};
const same=(a,b)=>a.exists===b.exists&&(!a.exists||equal(a.value,b.value));
function set(o,k,s){if(s.exists)o[k]=structuredClone(s.value);else delete o[k];}
export function rackProposalIssue(proposal,source,assets){
 if(!proposal||proposal.kind!=='rack'||proposal.state!=='DRAFT')return 'Select a current rack proposal to apply.';
 if(proposal.sourceRevision!==designRevision('rack',source))return 'Section Designer inputs changed. Compare again before applying.';
 if(proposal.catalogRevision!==rackCatalogRevision(assets))return 'The catalog revision changed or is unavailable. Compare again before applying.';
 return null;
}
export function makeDesignProposal(kind,source,entry,origin){
 const witness=nozzleWitness(entry);
 return {schema:'piping-design-proposal/v1',id:crypto.randomUUID(),kind,origin,sourceRevision:designRevision(kind,source),units:kind==='loop'?source.units:null,sourceLineId:kind==='loop'?source.loop?.linkedLineId??null:null,createdAt:new Date().toISOString(),candidateId:entry.id,patch:structuredClone(entry.patch),screen:entry.status,...(entry.impact?.length?{impact:structuredClone(entry.impact)}:{}),...(witness?{nozzleWitness:witness}:{}),...(entry.constraintReview?{constraintWitness:structuredClone(entry.constraintReview)}:{}),state:'DRAFT'};
}
export function proposalLoopPatch(p,units){
 const scale=p.units===units?1:p.units==='SI'&&units==='Imperial'?1/.3048:p.units==='Imperial'&&units==='SI'?.3048:null;if(scale===null)throw Error('Proposal units unavailable.');
 const patch={...p.patch};for(const k of ['h','w','leftRun','guideLeft','guideRight'])if(Number.isFinite(patch[k]))patch[k]*=scale;return patch;
}
export function rackUndoRecord(before,after,patch){
 const fields=[];for(const [id,c] of rackLinePatches(patch)){const a=before.lines.find(l=>l.id===id),b=after.lines.find(l=>l.id===id);if(!a||!b)continue;for(const key of Object.keys(c)){const old=snap(a.loopOverrides,key),applied=snap(b.loopOverrides,key);if(!same(old,applied))fields.push({id,key,old,applied});}}
 for(const id of Object.keys(patch.bayCenters??{})){const a=before.lines.find(l=>l.id===id),b=after.lines.find(l=>l.id===id),old=snap(a?.loopOverrides,'bayCenterFractions'),applied=snap(b?.loopOverrides,'bayCenterFractions');if(!same(old,applied))fields.push({id,key:'bayCenterFractions',old,applied});}
 for(const [id,bays] of Object.entries(patch.bayDimensions??{})){const a=before.lines.find(l=>l.id===id),b=after.lines.find(l=>l.id===id);for(const [bay,values] of Object.entries(bays))for(const key of Object.keys(values)){const old=snap(a?.loopOverrides?.bayDimensions?.[bay],key),applied=snap(b?.loopOverrides?.bayDimensions?.[bay],key);if(!same(old,applied))fields.push({id,key,bay,bayDimension:true,old,applied});}}
 for(const id of Object.keys(patch.spacingPositions??{})){const a=before.lines.find(l=>l.id===id),b=after.lines.find(l=>l.id===id),old=snap(a,'spacing_override'),applied=snap(b,'spacing_override');if(!same(old,applied))fields.push({id,key:'spacing_override',old,applied,lineField:true});}
 for(const id of new Set((patch.physicalEdits??[]).map(e=>e.lineId))){const a=before.lines.find(l=>l.id===id),b=after.lines.find(l=>l.id===id),old=snap(a,'physicalRoute'),applied=snap(b,'physicalRoute');if(!same(old,applied))fields.push({id,key:'physicalRoute',old,applied,physical:true});}
 if(patch.scale!=null||Object.hasOwn(patch,'couplingTarget')){const old=snap(before.globalSettings,'rackCouplingJson'),applied=snap(after.globalSettings,'rackCouplingJson');if(!same(old,applied))fields.push({id:null,key:'rackCouplingJson',old,applied});}
 return {fields,revision:designRevision('rack',after)};
}
export function undoRackFields(project,record){
 let lines=project.lines??[],globalSettings={...project.globalSettings},remaining=[],restored=0;
 for(const c of record?.fields??[]){const {id,key,old,applied}=c;
  if(id===null){if(same(snap(globalSettings,key),applied)){set(globalSettings,key,old);restored++;}else remaining.push(c);continue;}
  const l=lines.find(l=>l.id===id);if(c.physical){if(l&&same(snap(l,key),applied)){const v={...l};set(v,key,old);if(v.physicalRoute)v.physicalRoute={...v.physicalRoute,revision:(l.physicalRoute?.revision??0)+1};lines=lines.map(x=>x.id===id?v:x);restored++;}else remaining.push(c);continue;}
  if(c.bayDimension){if(!l||l.physicalRoute||!same(snap(l.loopOverrides?.bayDimensions?.[c.bay],key),applied)){remaining.push(c);continue;}const loopOverrides={...l.loopOverrides},map={...loopOverrides.bayDimensions},v={...map[c.bay]};set(v,key,old);if(Object.keys(v).length)map[c.bay]=v;else delete map[c.bay];if(Object.keys(map).length)loopOverrides.bayDimensions=map;else delete loopOverrides.bayDimensions;lines=lines.map(x=>x.id===id?{...x,loopOverrides}:x);restored++;continue;}
  if(c.lineField){if(l&&!l.physicalRoute&&same(snap(l,key),applied)){const v={...l};set(v,key,old);lines=lines.map(x=>x.id===id?v:x);restored++;}else remaining.push(c);continue;}
  if(!l||l.physicalRoute||!same(snap(l.loopOverrides,key),applied)){remaining.push(c);continue;}
  const loopOverrides={...l.loopOverrides};set(loopOverrides,key,old);lines=lines.map(v=>v.id===id?{...v,loopOverrides}:v);restored++;
 }return {project:{...project,lines,globalSettings},restored,remaining};
}
const geometryKeys=['shape','s','h','w','leftRun','guideLeft','guideRight','elbowRadius','endRestraint','model','linkedLineId','nps','sch'];
const identity=l=>JSON.stringify(stable(Object.fromEntries(geometryKeys.map(k=>[k,l?.[k]]))));
export function loopUndoRecord(before,after,keys){return {units:before.units,sourceLineId:before.loop?.linkedLineId??null,originalGeometry:identity(before.loop),fields:keys.map(key=>({key,old:snap(before.loop,key),applied:snap(after.loop,key)})).filter(c=>!same(c.old,c.applied))};}
export function undoLoopFields(state,record){
 if(!record)return {state,restored:0,remaining:[]};if(record.units!==state.units||Object.hasOwn(record,'sourceLineId')&&(state.loop?.linkedLineId??null)!==record.sourceLineId)return {state,restored:0,remaining:record.fields??[]};
 const loop={...state.loop},fields=record.fields??[],remaining=[];let restored=0;
 for(const c of fields.filter(c=>c.key!=='codeCaseSpecText')){if(same(snap(loop,c.key),c.applied)){set(loop,c.key,c.old);restored++;}else remaining.push(c);}
 for(const c of fields.filter(c=>c.key==='codeCaseSpecText')){if(!remaining.length&&(!record.originalGeometry||identity(loop)===record.originalGeometry)&&same(snap(loop,c.key),c.applied)){set(loop,c.key,c.old);restored++;}else remaining.push(c);}
 return {state:{...state,loop},restored,remaining};
}
