import {applyDesignLayout} from './supportLayout.js';
import {analyzeSpan,GRAVITY_CASES} from './spanAnalysis.js';
import {analyzeSpanVibration} from './spanVibration.js';
const num=v=>v==null||v===''||typeof v==='boolean'?null:Number.isFinite(Number(v))?Number(v):null;
const positive=v=>Number.isFinite(v)&&v>0;
const identity=s=>s.supportUid??s.siteId;
const pos=s=>({uid:identity(s),chainageMm:s.chainageMm});
const sorted=xs=>[...xs].sort((a,b)=>a.chainageMm-b.chainageMm);
const key=xs=>xs.map(s=>[s.uid??'+',s.chainageMm].join('@')).join('|');
export function protectedSupport(s){
 return !!s.axialFixed||!!s.fixedRotation||s.stiffnessNPerMm!=null||!!s.gapMm||!!s.settlementMm||
   s.bearingLengthMm!=null||s.bearingWidthMm!=null||s.bearingAllowableMPa!=null||s.lateralRestraint==='PIN';
}
export function parseExcludedRegions(raw,endMm){
 const rows=String(raw??'').split(/[;\n]+/).filter(x=>x.trim()).map(line=>line.split(/[,\s]+/).filter(Boolean).map(num));
 if(rows.some(r=>r.length!==2||r[0]===null||r[1]===null||r[0]<0||r[1]<=r[0]||r[1]*1000>endMm))throw Error('Enter excluded regions as start,end metres, one per line, within the pipe.');
 return rows.map(([a,b])=>[a*1000,b*1000]);
}
export function designConstraints(model,settings){
 const grid=num(settings.gridM),minimum=num(settings.minimumSpacingM),budget=num(settings.maxAlternatives),added=num(settings.maxAdded);
 if(!(positive(grid)&&positive(minimum)&&Number.isSafeInteger(budget)&&budget>0&&Number.isSafeInteger(added)&&added>=0))throw Error('Enter positive grid, minimum spacing, alternative count and nonnegative maximum additions.');
 if(!Number.isSafeInteger(Math.ceil(model.endMm/(grid*1000))))throw Error('Grid resolution exceeds numeric precision.');
 if(!['BEARING','TWO_WAY'].includes(settings.newSupportType)||!['','PIN','FREE'].includes(settings.newLateral??''))throw Error('Select new support properties.');
 if(!['MIN_SUPPORTS','MIN_RATIO'].includes(settings.objective))throw Error('Choose an optimization objective.');
 for(const k of ['maxAppliedLof','minFrequencyHz'])if(settings[k]!=null&&settings[k]!==''&&!positive(num(settings[k])))throw Error('Optional FIT/frequency targets must be positive.');
 return {gridMm:grid*1000,minimumMm:minimum*1000,budget,added,excluded:parseExcludedRegions(settings.excludedRegions,model.endMm),
  movable:new Set((settings.movableUids??[]).filter(uid=>model.supports.some(s=>identity(s)===uid&&!protectedSupport(s)))),
  newProps:{twoWay:settings.newSupportType==='TWO_WAY',...(settings.newLateral?{lateralRestraint:settings.newLateral}:{})}};
}
export function validateDesignLayout(model,positions,c){
 const xs=sorted(positions),known=new Map(model.supports.map(s=>[identity(s),s])),seen=new Set();
 if(xs.some(p=>!Number.isFinite(p.chainageMm)||p.chainageMm<0||p.chainageMm>model.endMm))return false;
 for(let i=0;i<xs.length;i++){
  const p=xs[i],old=known.get(p.uid),changed=!old||p.chainageMm!==old.chainageMm;
  if(p.uid!=null&&(!old||seen.has(p.uid)))return false;
  if(p.uid!=null)seen.add(p.uid);
  if(changed&&old&&!c.movable.has(p.uid))return false;
  if(changed&&c.excluded.some(([a,b])=>p.chainageMm>=a&&p.chainageMm<=b))return false;
  if(i&&p.chainageMm-xs[i-1].chainageMm<c.minimumMm-1e-7)return false;
 }
 return xs.filter(p=>p.uid==null).length<=c.added&&model.supports.every(s=>c.movable.has(identity(s))||seen.has(identity(s)));
}
// Nearest midpoint grid sites, then outward. Exclusions removed as integer
// intervals rather than scanning every forbidden grid location.
function* gapSites(xs,end,c){
 const bounds=[...new Set([0,...xs.map(s=>s.chainageMm),end])].sort((a,b)=>a-b),gaps=bounds.slice(1).map((b,i)=>[bounds[i],b]).sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]));
 const grid=c.gridMm,intervals=gaps.flatMap(([a,b])=>{
   const lo=Math.ceil((a+(xs.some(s=>s.chainageMm===a)?c.minimumMm:0))/grid-1e-10),hi=Math.floor((b-(xs.some(s=>s.chainageMm===b)?c.minimumMm:0))/grid+1e-10);
   let runs=lo<=hi?[[lo,hi]]:[];
   for(const [u,v] of c.excluded){const l=Math.ceil(u/grid-1e-10),h=Math.floor(v/grid+1e-10);runs=runs.flatMap(([p,q])=>h<p||l>q?[[p,q]]:[[p,Math.min(q,l-1)],[Math.max(p,h+1),q]].filter(([i,j])=>i<=j));}
   return runs.map(([l,h])=>({l,h,mid:Math.max(l,Math.min(h,Math.round((a+b)/(2*grid))))}));
 });
 const seen=new Set();
 for(let k=0;intervals.some(r=>r.mid-k>=r.l||r.mid+k<=r.h);k++){
  for(const r of intervals)for(const j of k?[r.mid-k,r.mid+k]:[r.mid]){
   if(j<r.l||j>r.h)continue;const x=j*grid;
   if(!seen.has(x)&&!xs.some(s=>Math.abs(s.chainageMm-x)<1e-7)){seen.add(x);yield x;}
  }
 }
}
export function enumerateSupportDesigns(model,input,settings){
 const c=designConstraints(model,settings),base=sorted(model.supports.map(pos)),seen=new Set([key(base)]);
 const designs=[{id:'EXISTING',positions:base,patch:{},change:'Existing',constraintMatch:validateDesignLayout(model,base,c)}];
 function add(xs,change){
   if(designs.length>c.budget)return;
   xs=sorted(xs);const k=key(xs);
   if(seen.has(k)||!validateDesignLayout(model,xs,c))return;
   seen.add(k);designs.push({id:'ALT-'+designs.length,positions:xs,patch:applyDesignLayout(model,input,xs,c.newProps),change,constraintMatch:true});
 }
 // Retain baseline even when it does not meet the new geometric constraints.
 for(const p of base.filter(p=>c.movable.has(p.uid)))add(base.filter(q=>q.uid!==p.uid),'Remove '+p.uid);
 const spaced=xs=>sorted(xs).every((s,i,a)=>!i||s.chainageMm-a[i-1].chainageMm>=c.minimumMm-1e-7);
 const streams=[];
 if(c.added>0&&spaced(base))streams.push((function*(){for(const x of gapSites(base,model.endMm,c))yield [base.concat({uid:null,chainageMm:x}),'Add at '+x/1000+' m'];})());
 for(const p of base.filter(p=>c.movable.has(p.uid)))streams.push((function*(){const rest=base.filter(q=>q.uid!==p.uid);if(!spaced(rest))return;for(const x of gapSites(rest,model.endMm,c))yield [rest.concat({uid:p.uid,chainageMm:x}),'Move '+p.uid+' to '+x/1000+' m'];})());
 if(c.added>1&&spaced(base))streams.push((function*(){let xs=base;for(let i=0;i<c.added;i++){const next=gapSites(xs,model.endMm,c).next();if(next.done)return;xs=sorted(xs.concat({uid:null,chainageMm:next.value}));if(i)yield [xs,'Balanced additions ×'+(i+1)];}})());
 while(streams.length&&designs.length<=c.budget){
  for(let i=0;i<streams.length&&designs.length<=c.budget;){const next=streams[i].next();if(next.done){streams.splice(i,1);continue;}i++;add(...next.value);}
 }
 return designs;
}
function caseMetrics(input,assets,name,settings){
 const i={...input,gravityCase:name},a=analyzeSpan(i,assets),v=analyzeSpanVibration(i,a),ratios={},missing=[];
 const take=(k,value)=>{if(Number.isFinite(value))ratios[k]=value;else missing.push(k);};
 const finiteMax=xs=>{const f=xs.filter(Number.isFinite);return f.length?Math.max(...f):null;};
 if(a.result.status!=='CALCULATED')missing.push('STATIC');
 if(a.model.distributedLoadWarnings?.length)missing.push('DISTRIBUTED_LOAD');
 take('BENDING',a.stress.peakUtilization?.utilization);
 take('DEFLECTION',positive(a.basis.constants.allowableDeflectionMm)&&Number.isFinite(a.result.maxDisplacement?.displacementMm)?Math.abs(a.result.maxDisplacement.displacementMm)/a.basis.constants.allowableDeflectionMm:null);
 const loaded=a.supports.filter(s=>s.reactionN>0),bearing=finiteMax(loaded.map(s=>s.bearing?.utilization));
 if(loaded.length){take('BEARING',bearing);if(loaded.some(s=>!Number.isFinite(s.bearing?.utilization)||s.bearing?.adjacent?.some(x=>!Number.isFinite(x.utilization))))missing.push('BEARING_COVERAGE');}
 if(a.thermal.status!=='OFF'){
  if(a.thermal.status!=='CALCULATED')missing.push('THERMAL');
  if(positive(a.thermal.combinedLimitMPa))take('COMBINED',Number.isFinite(a.thermal.peakCombined?.absoluteMPa)?a.thermal.peakCombined.absoluteMPa/a.thermal.combinedLimitMPa:null);
  if(a.stability.status!=='NOT_APPLICABLE'){take('STABILITY',a.stability.governing?.utilization);if(a.stability.status!=='SCREENED')missing.push('STABILITY_COVERAGE');}
 }
 const lof=v.fit.governingApplied?.appliedLof??null,f1=v.frequency.modes[0]?.frequencyHz??null,maxLof=num(settings.maxAppliedLof),minF=num(settings.minFrequencyHz);
 if(positive(maxLof)&&(i.fitCases?.[name]?.phase||name==='OPERATING')){take('FIT',Number.isFinite(lof)?lof/maxLof:null);if(v.fit.status!=='CALCULATED')missing.push('FIT_COVERAGE');}
 if(positive(minF))take('FREQUENCY',positive(f1)?minF/f1:null);
 const values=Object.values(ratios);
 return {name,status:a.result.status,ratios,missing:[...new Set(missing)],worstRatio:values.length?Math.max(...values):null,
  bending:a.stress.peakUtilization?.utilization??null,deflectionMm:Number.isFinite(a.result.maxDisplacement?.displacementMm)?Math.abs(a.result.maxDisplacement.displacementMm):null,
  bearing,appliedLof:lof,f1Hz:f1,stability:a.stability.governing?.utilization??null,liftOff:a.result.releasedSiteIds??[],
  forceResidualN:a.result.forceResidualN??null,warnings:a.warnings};
}
export function evaluateSupportDesign(input,assets,design,settings){
 const cases=GRAVITY_CASES.map(name=>caseMetrics({...input,...design.patch},assets,name,settings));
 const ratios=cases.map(c=>c.worstRatio).filter(Number.isFinite),worstRatio=ratios.length?Math.max(...ratios):null;
 const partial=cases.some(c=>c.missing.length)||!Number.isFinite(worstRatio);
 return {...design,cases,worstRatio,partial,disposition:partial?'PARTIAL':worstRatio>1?'EXCEEDS':'WITHIN_SELECTED_LIMITS',supportCount:design.positions.length};
}
export function rankSupportDesigns(results,objective){
 const group=x=>!x.constraintMatch?3:x.partial?2:x.disposition==='WITHIN_SELECTED_LIMITS'?0:1;
 const ratio=x=>Number.isFinite(x.worstRatio)?x.worstRatio:Infinity;
 return [...results].sort((a,b)=>group(a)-group(b)||
   (objective==='MIN_SUPPORTS'&&group(a)===0?a.supportCount-b.supportCount:0)||
   ratio(a)-ratio(b)||a.supportCount-b.supportCount||a.id.localeCompare(b.id));
}
