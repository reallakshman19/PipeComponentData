// Designer-owned bounded alternatives. Reuse actual physical loop calculation and
// do not infer allowables, restraints, material data, or code acceptance.
import {loopUndoRecord,undoLoopFields} from '../common/designProposals.js';
import {designTradeoffs,objectiveAxes} from '../common/designTradeoffs.js';
import {solveLoop} from './bundleMath.js';
const finite=Number.isFinite;
export const designFields=['shape','h','w','leftRun','guideLeft','guideRight','model'];
export const designObjectives={length:'Minimum developed length',stress:'Minimum screening stress',anchor:'Minimum peak anchor force',depth:'Minimum loop leg (Y)'};
const unique=a=>[...new Set(a)];
function alternatives(text,current,label,{optional=false,positive=false}={}){
 const raw=String(text??'').trim();
 if(!raw)return [current??null];
 return unique(raw.split(/[;,\s]+/).filter(Boolean).map(v=>{
  if(v.toLowerCase()==='keep')return current??null;
  if(optional&&v.toLowerCase()==='none')return null;
  const n=Number(v);if(!finite(n)||n<0||positive&&n===0)throw Error(label+': invalid value '+v);
  return n;
 }));
}
function optionalLimit(value,label){
 if(value==null||String(value).trim()==='')return null;
 const n=Number(value);if(!finite(n)||n<0)throw Error(label+': enter a nonnegative number or leave blank.');
 return n;
}
export function prepareLoopDesign(state,config={}){
 const l=state.loop??{},shapes=unique(String(config.shapes??l.shape??'U').toUpperCase().split(/[,;\s]+/).filter(Boolean));
 if(!shapes.length||shapes.some(s=>!['L','Z','U'].includes(s)))throw Error('Choose L, Z or U plan geometry.');
 const h=alternatives(config.depths,l.h,'Loop leg (Y)'),w=alternatives(config.widths,l.w,'U width',{positive:true}),left=alternatives(config.leftRuns,l.leftRun,'Left run',{optional:true,positive:true}),gl=alternatives(config.leftGuides,l.guideLeft,'Left guide',{optional:true,positive:true}),gr=alternatives(config.rightGuides,l.guideRight,'Right guide',{optional:true,positive:true});
 const constraints={maxDepth:optionalLimit(config.maxDepth,'Maximum loop leg (Y)'),maxWidth:optionalLimit(config.maxWidth,'Maximum U width'),maxLength:optionalLimit(config.maxLength,'Maximum developed length'),maxAnchor:optionalLimit(config.maxAnchor,'Maximum anchor resultant'),maxGuide:optionalLimit(config.maxGuide,'Maximum guide resultant'),maxMoment:optionalLimit(config.maxMoment,'Maximum anchor moment'),allowRelocation:config.allowRelocation===true};
 const objective=config.objective??'length';if(!Object.hasOwn(designObjectives,objective))throw Error('Choose a design objective.');
 const count=shapes.reduce((n,s)=>n+h.length*(s==='U'?w.length:1)*(s==='L'?1:left.length)*gl.length*gr.length,0);
 if(!Number.isSafeInteger(count)||count<1)throw Error('No enumerable design alternatives.');
 return {shapes,h,w,left,gl,gr,constraints,objective,axes:objectiveAxes(config,designObjectives,objective),count};
}
export function* enumerateLoopDesigns(plan){
 let id=0;
 for(const shape of plan.shapes)for(const h of plan.h)for(const w of shape==='U'?plan.w:[null])for(const leftRun of shape==='L'?[null]:plan.left)for(const guideLeft of plan.gl)for(const guideRight of plan.gr){
  yield {id:'D'+(++id),patch:{shape,h,w,leftRun,guideLeft,guideRight,model:'FRAME_GEOMETRY'}};
 }
}
const peak=(rows,key)=>rows.length&&rows.every(r=>Array.isArray(r[key])&&r[key].length===3&&r[key].every(finite))?Math.max(...rows.map(r=>Math.hypot(...r[key]))):null;
const endY=loop=>['L','Z'].includes(loop.shape)&&finite(loop.h)?loop.h:0;
export function evaluateLoopDesign(state,entry,plan){
 const patch=entry.patch,l={...state.loop,...patch,codeCaseSpecText:''};
 // Member IDs can change with guides/geometry. The owner must reassociate any
 // member-specific code case inputs after applying a new layout.
 let result;try{result=solveLoop({...state,loop:l});}catch(e){result={valid:false,error:e.message};}
 const invalid=!result.valid||!result.physical,rows=result.anchorReactions??[],anchors=rows.filter(r=>['N0','END'].includes(r.nodeId)),guides=rows.filter(r=>['GL','GR'].includes(r.nodeId));
 const expectedAnchors=(l.endRestraint??'ANCHOR')==='FREE'?1:2,expectedGuides=Number(l.guideLeft!=null)+Number(l.guideRight!=null);
 const metrics={length:result.totalLengthDisplay??null,stress:result.governingStressDisplay??null,anchor:anchors.length===expectedAnchors?peak(anchors,'force'):null,anchorMoment:anchors.length===expectedAnchors?peak(anchors,'moment'):null,guide:expectedGuides===0?0:guides.length===expectedGuides?peak(guides,'force'):null,depth:l.h??null,width:l.shape==='U'?l.w:null,utilization:result.utilization??null};
 const violations=[],unknown=[];
 const c=plan.constraints,limit=(label,value,max)=>{if(max===null)return;if(!finite(value))unknown.push(label+' unavailable');else if(value>max+1e-9*Math.max(1,Math.abs(max)))violations.push(label+' exceeds limit');};
 const changedEnd=!finite(l.h)||!finite(state.loop.h)||Math.abs(endY(l)-endY(state.loop))>1e-9;
 if(changedEnd&&!c.allowRelocation)violations.push('End location would change');
 limit('Plan depth',metrics.depth,c.maxDepth);if(l.shape==='U')limit('U width',metrics.width,c.maxWidth);
 limit('Developed length',metrics.length,c.maxLength);limit('Anchor force',metrics.anchor,c.maxAnchor);limit('Guide force',metrics.guide,c.maxGuide);limit('Anchor moment',metrics.anchorMoment,c.maxMoment);
 if(finite(metrics.utilization)){if(metrics.utilization>1+1e-9)violations.push('Screening stress exceeds entered allowable');}else unknown.push('Allowable/utilization unavailable');
 if(!finite(metrics.anchor))unknown.push('Anchor reactions unavailable');
 if(result.status==='FAIL')violations.push('Existing physical screening failed');
 if(result.status==='PARTIAL')unknown.push('Existing screening is incomplete');
 if(!finite(metrics[plan.objective]))unknown.push('Selected objective unavailable');
 const status=invalid?'INVALID':violations.length?'EXCEEDS':unknown.length||result.status!=='PASS'?'UNASSESSED':'WITHIN_SCREEN';
 return {...entry,status,metrics,changedEnd,endpointY:endY(l),methodId:result.methodId??null,stressBasis:result.stressBasis??null,governingSegmentId:result.governingSegmentId??null,reactions:rows,route:result.canvasDims?.route??null,violations,unknown,warnings:[...new Set([...(result.warnings??[]),...(result.error?[result.error]:[])])]};
}
export function solveLoopDesignStudy(state,plan,progress){
 const baseline=evaluateLoopDesign(state,{id:'BASE',patch:{...Object.fromEntries(designFields.map(k=>[k,state.loop[k]])),shape:state.loop.shape??'U',model:'FRAME_GEOMETRY'}},plan);
 const rows=[];for(const entry of enumerateLoopDesigns(plan)){rows.push(evaluateLoopDesign(state,entry,plan));progress?.({done:rows.length,total:plan.count},rows.at(-1));}const rank={WITHIN_SCREEN:0,UNASSESSED:1,EXCEEDS:2,INVALID:3};
 rows.sort((a,b)=>rank[a.status]-rank[b.status]||(finite(a.metrics[plan.objective])?a.metrics[plan.objective]:Infinity)-(finite(b.metrics[plan.objective])?b.metrics[plan.objective]:Infinity)||Number(a.id.slice(1))-Number(b.id.slice(1)));
 const tradeoffs=designTradeoffs(rows,baseline,plan.axes??[plan.objective]);
 return {baseline,rows,tradeoffs,objective:plan.objective,count:rows.length,recommendedId:rows.find(r=>r.status==='WITHIN_SCREEN')?.id??null,coverage:Object.fromEntries(Object.keys(rank).map(s=>[s,rows.filter(r=>r.status===s).length]))};
}
export function applyLoopDesign(state,entry){
 const patch=Object.fromEntries(designFields.filter(k=>Object.hasOwn(entry.patch,k)).map(k=>[k,entry.patch[k]]));
 const changed=Object.entries(patch).some(([k,v])=>state.loop[k]!==v);
 if(!changed)return {state,undo:null};
 // Never attach a prior member-ID-specific code case to changed geometry.
 const next={...state,loop:{...state.loop,...patch,codeCaseSpecText:''}};
 return {state:next,undo:loopUndoRecord(state,next,[...designFields,'codeCaseSpecText'])};
}
export function undoLoopDesign(state,undo){
 return undoLoopFields(state,undo).state;
}
