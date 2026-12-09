import {memberStation,signedLoadBands,evaluatePoly} from '../../../src/engine/screening/beamIntervals.js';
import {recoverTaperStations,recoverSectionStation} from '../pipeSpan/sectionRecovery.js';
import {renderActualPipeGeometry,renderSpanDimension,target} from './pipeSpanGeometry.js';
import { svgEl,svgCard,escapeSvgText } from './safe.js';
const fmt=(v,d=3)=>Number.isFinite(v)?Number(v.toFixed(d)).toString():'—';
const line=(x1,y1,x2,y2,stroke,extra={})=>svgEl('line',{x1,y1,x2,y2,stroke,...extra});
const label=(x,y,content,fill,extra={})=>svgEl('text',{x,y,fill,'font-size':11,...extra},escapeSvgText(content));
const path=(d,stroke,extra={})=>svgEl('path',{d,stroke,fill:'none','stroke-width':1.7,...extra});
// Both legacy uniform and equilibrium/curvature members use the same
// station evaluator. Exact solved stations must survive presentation sampling.
export function samplePhysicalBeam(member,segments=32){
  const L=member.endMm-member.startMm;
  const legacy=Array.isArray(member.displacementPolynomial)&&member.displacementPolynomial.length===5&&member.displacementPolynomial.every(Number.isFinite);
  const equilibrium=Array.isArray(member.momentPolynomialNmm)&&member.momentPolynomialNmm.every(Number.isFinite)&&member.equilibriumRecovery;
  if(!(L>0)||!(member.EI_Nmm2>0)||(!legacy&&!equilibrium))return [];
  const n=Math.max(1,Math.floor(segments)),points=new Map();
  for(let i=0;i<=n;i++){const x=i===n?member.endMm:member.startMm+L*i/n;points.set(x,memberStation(member,x));}
  for(const p of member.stations??[])if(p.chainageMm>=member.startMm&&p.chainageMm<=member.endMm)points.set(p.chainageMm,p);
  return [...points.values()].sort((a,b)=>a.chainageMm-b.chainageMm);
}
export function buildPhysicalPlot(model,result){
  const r=result.results??result;
  const members=(r.memberResults??[]).map(m=>{
    const section=(model.sections??[]).find(s=>(m.startMm+m.endMm)/2>=s.startMm&&(m.startMm+m.endMm)/2<s.endMm);
    // Sampling is a display resolution, independent of the engineering mesh.
    // Retain exact extrema at all resolutions and avoid 32 quadratures per tiny cell.
    const n=Math.max(2,Math.ceil(32*(m.endMm-m.startMm)/model.endMm));
    const stations=new Map(samplePhysicalBeam(m,n).map(p=>[p.chainageMm,p]));
    if(section)for(const p of recoverTaperStations(section,m))stations.set(p.chainageMm,p);
    return [...stations.values()].sort((a,b)=>a.chainageMm-b.chainageMm).map(p=>recoverSectionStation(section,m,p.chainageMm,p));
  }).filter(m=>m.length);
  if(result.status!=='CALCULATED'||!members.length||!(model.endMm>0))return null;
  const points=members.flat(),extremes={};
  for(const k of ['shearN','momentNmm','displacementMm','stressMPa']){
    if(!points.every(p=>Number.isFinite(p[k])))continue;
    extremes[k]={min:points.reduce((a,b)=>b[k]<a[k]?b:a),max:points.reduce((a,b)=>b[k]>a[k]?b:a)};
  }
  return {members,extremes,supports:model.supports??[],sections:model.sections??[],components:model.components??[],loads:model.solverInput?.loads??[],endMm:model.endMm,
    reactions:r.reactionsBySiteId??{},rotationReactions:r.rotationReactionsNmm??{},released:new Set(r.releasedSiteIds??[])};
}
export function renderPhysicalBeamSvg(model,result,theme='dark'){
  const solved=buildPhysicalPlot(model,result),calculated=!!solved;
  const scalable=model.geometryValid!==false&&Number.isFinite(model.endMm)&&model.endMm>0;
  const p=solved??{members:[],extremes:{},supports:scalable?(model.supports??[]).filter(s=>Number.isFinite(s.chainageMm)&&s.chainageMm>=0&&s.chainageMm<=model.endMm).sort((a,b)=>a.chainageMm-b.chainageMm):[],sections:scalable?model.drawingSections??model.sections??[]:[],loads:scalable?model.drawingLoads??model.solverInput?.loads??[]:[],endMm:scalable?model.endMm:null,reactions:{},rotationReactions:{},released:new Set()};
  const light=theme==='light',fg=light?'#172033':'#dce7f4',muted=light?'#475569':'#9fb2c7',grid=light?'#cbd5e1':'#34465c',blue=light?'#0369a1':'#38bdf8',green=light?'#166534':'#86efac',red=light?'#b91c1c':'#fb7185',amber=light?'#92400e':'#fbbf24';
  const W=960,H=calculated?(p.extremes.stressMPa?790:660):310,left=135,right=890,axis=120,x=z=>left+(right-left)*z/p.endMm;
  const pieces=[svgEl('rect',{'data-beam-background':'true',width:W,height:H,fill:light?'#fff':'#0b1421',stroke:grid}),label(18,24,calculated?'PIPE SPAN | ACTUAL BEAM RESPONSE':'PIPE SPAN | DECLARED GEOMETRY',fg,{'font-size':16,'font-weight':700}),label(18,43,calculated?(model.distributedLoadWarnings?.length?'PARTIAL LOADS · calculated actions only · downward force positive':'Gravity plane · horizontal chainage to scale · force downward positive · displacement upward positive'):scalable?'Geometry only · reactions and response not calculated':'Chainage undefined · enter valid span lengths and overhang',muted)];
  const arrow=(xx,y1,y2,color)=>{
    const sign=Math.sign(y2-y1)||1;
    return line(xx,y1,xx,y2,color,{'stroke-width':1.5})+path('M '+(xx-4)+' '+(y2-sign*7)+' L '+xx+' '+y2+' L '+(xx+4)+' '+(y2-sign*7),color);
  };
  pieces.push(renderActualPipeGeometry(p.sections,x,axis,{fg,grid,blue,muted}));
  if(!p.sections.length&&scalable)pieces.push(line(left,axis,right,axis,muted,{'stroke-width':2,'stroke-dasharray':'5 4'}));
  if(!calculated&&scalable&&!model.distributedKnown)pieces.push(label((left+right)/2,65,'Distributed load undefined',amber,{'data-load-undefined':'distributed','text-anchor':'middle',...target('distributed',{'data-chainage-mm':p.endMm/2,'data-record-index':'base'})}));
  const distributed=p.loads.filter(l=>l.chainageMm==null),pointLoads=p.loads.filter(l=>l.chainageMm!=null);
  const bands=signedLoadBands(distributed);
  const loadScale=Math.max(Number.MIN_VALUE,...bands.map(b=>Math.max(Math.abs(b.minNPerMm),Math.abs(b.maxNPerMm))));
  for(const ld of bands){
    const a=x(ld.startMm),b=x(ld.endMm),n=Math.max(1,Math.min(12,Math.floor((b-a)/36))),positive=ld.sign>0,end=positive?112:128;
    const top=t=>end-(positive?1:-1)*40*Math.abs(evaluatePoly(ld.forceDensityNPerMm,t))/loadScale;
    const mid=(ld.startMm+ld.endMm)/2,curve=Array.from({length:17},(_,j)=>{const t=j/16;return (j?'L':'M')+' '+(a+(b-a)*t)+' '+top(t);}).join(' ');
    const contributors=distributed.filter(l=>l.startMm<ld.endMm&&l.endMm>ld.startMm&&l.kind==='DISTRIBUTED_USER'),uids=[...new Set(contributors.map(l=>l.physicalUid).filter(Boolean))];
    let body=svgEl('title',{},escapeSvgText(contributors.length?'User load contributors: '+contributors.map(l=>l.label||l.physicalUid).join(', ')+'; net density includes pipe and other actions':'Net distributed gravity/section load'))+path(curve,muted,{'stroke-width':2});
    for(let j=0;j<n;j++){const t=(j+.5)/n;body+=arrow(a+(b-a)*t,top(t),end,muted);}
    if(b-a>70){const min=ld.minNPerMm*1000,max=ld.maxNPerMm*1000,caption=Math.abs(max-min)<=1e-9*Math.max(1,Math.abs(max),Math.abs(min))?fmt((min+max)/2,1)+' N/m':fmt(min,1)+' to '+fmt(max,1)+' N/m';body+=label((a+b)/2,positive?64:169,caption,muted,{'text-anchor':'middle'});}
    pieces.push(svgEl('g',{'data-load-band':'true','data-load-uids':JSON.stringify(uids),'data-load-sign':ld.sign,'data-load-start-mm':ld.startMm,'data-load-end-mm':ld.endMm,'data-load-force-n':ld.forceN,'data-load-first-moment-nmm':ld.firstMomentNmm,'data-load-density-start-n-per-m':evaluatePoly(ld.forceDensityNPerMm,0)*1000,'data-load-density-end-n-per-m':evaluatePoly(ld.forceDensityNPerMm,1)*1000,...target('distributed',{'data-chainage-mm':mid,'data-record-index':p.sections.find(s=>mid>=s.startMm&&mid<s.endMm)?.recordIndex??'base'})},body));
  }
  pointLoads.forEach((l,i)=>{
    const xx=x(l.chainageMm),positive=l.forceN>=0,yy=positive?54:183;
    if(l.forceN!==0)pieces.push(svgEl('g',{'data-point-load':i,'data-force-n':l.forceN,'data-component-kind':l.kind??'',...target(l.componentIndex!=null?'component':'point',{ 'data-record-index':l.componentIndex??l.pointIndex??0,'data-chainage-mm':l.chainageMm})},arrow(xx,yy,positive?110:130,red)+label(xx,yy+(positive?-4:12),(l.label?l.label+' ':'')+(!calculated&&l.componentIndex!=null&&model.components?.find(c=>c.index===l.componentIndex)?.mode==='REPLACE'?'gross ':'')+fmt(l.forceN,1)+' N',red,{'text-anchor':'middle'})));
    if(Number.isFinite(l.momentNmm)&&l.momentNmm!==0){const ccw=l.momentNmm>0,cy=88,r=16,sgn=ccw?-1:1,curve='M '+(xx+r)+' '+cy+' A '+r+' '+r+' 0 1 '+(ccw?0:1)+' '+xx+' '+(cy+sgn*r),tipY=cy+sgn*r;
      pieces.push(svgEl('g',{'data-point-moment':i,'data-moment-nmm':l.momentNmm,...target('point-moment',{'data-record-index':l.pointIndex??0,'data-chainage-mm':l.chainageMm})},path(curve,amber)+path('M '+(xx+7)+' '+(tipY-4)+' L '+xx+' '+tipY+' L '+(xx+7)+' '+(tipY+4),amber)+label(xx,cy-23,fmt(l.momentNmm/1e6)+' kN·m',amber,{'text-anchor':'middle'})));}
  });
  if(!calculated&&scalable)for(const l of model.unknownPoints??[]){const xx=x(l.chainageMm);pieces.push(svgEl('g',{'data-load-undefined':'point',...target(l.componentIndex!=null?'component':'point',{'data-record-index':l.componentIndex??l.pointIndex,'data-chainage-mm':l.chainageMm})},svgEl('circle',{cx:xx,cy:91,r:5,fill:'none',stroke:amber,'stroke-dasharray':'2 2'})+label(xx,79,l.label+' · load undefined',amber,{'text-anchor':'middle'})));}
  p.supports.forEach((s,i)=>{
    const xx=x(s.chainageMm),rel=p.released.has(s.siteId),R=p.reactions[s.siteId],M=p.rotationReactions[s.siteId],color=rel?amber:green;
    let symbol=rel?path('M '+(xx-8)+' 136 L '+xx+' 126 L '+(xx+8)+' 136 Z',color,{'stroke-dasharray':'3 3'}):s.fixedRotation?line(xx,108,xx,145,color,{'stroke-width':5}):s.stiffnessNPerMm!=null?path('M '+xx+' 124 l -5 4 l 10 4 l -10 4 l 10 4 l -5 4',color):path('M '+(xx-9)+' 142 L '+xx+' 124 L '+(xx+9)+' 142 Z',color);
    symbol+=line(xx-12,145,xx+12,145,color);
    symbol+=svgEl('rect',{'data-span-support-hit':'true',x:xx-12,y:122,width:24,height:24,fill:'transparent','pointer-events':'all'});
    if(Number.isFinite(R)&&R!==0)symbol+=svgEl('g',target('reaction',{'data-site-id':s.siteId}),arrow(xx,R>0?179:148,R>0?148:179,color));
    symbol+=label(xx,194+(i%2)*14,(calculated?'S'+(i+1):s.siteId.split(' ')[0])+' '+(rel?'OPEN':Number.isFinite(R)?fmt(R/1000)+' kN':'R —'),color,{'text-anchor':'middle',...target('reaction',{'data-site-id':s.siteId})});
    if(Number.isFinite(M)&&Math.abs(M)>1e-6)symbol+=label(xx,219,'M '+fmt(M/1e6)+' kN·m',color,{'text-anchor':'middle'});
    pieces.push(svgEl('g',{'data-support-id':s.siteId,'data-reaction-n':Number.isFinite(R)?R:'','data-released':rel,'data-chainage-mm':s.chainageMm,...target('support',{'data-site-id':s.siteId})},symbol));
    if(i>0&&(calculated||model.supports.every((s,j)=>j===0||s.chainageMm>model.supports[j-1].chainageMm))){const px=x(p.supports[i-1].chainageMm);pieces.push(renderSpanDimension(px,xx,fmt((s.chainageMm-p.supports[i-1].chainageMm)/1000)+' m','span',{'data-bay-index':i-1},{grid,muted}));}
  });
  const first=p.supports[0];
  if(first&&first.chainageMm>0){const xx=x(first.chainageMm);pieces.push(renderSpanDimension(left,xx,fmt(first.chainageMm/1000)+' m OH','left-overhang',{}, {grid,muted}));}
  const last=p.supports.at(-1);
  if(last&&p.endMm>last.chainageMm){const xx=x(last.chainageMm);pieces.push(renderSpanDimension(xx,right,fmt((p.endMm-last.chainageMm)/1000)+' m OH','overhang',{}, {grid,muted}));}
  const panels=[['shearN','SFD','kN',1000,290,blue],['momentNmm','BMD','kN·m',1e6,420,red],['displacementMm','DEFLECTION','mm',1,550,green],['stressMPa','BENDING STRESS','MPa',1,680,amber]].filter(([k])=>p.extremes[k]);
  for(const [k,title,unit,div,y,col] of panels){
    const panelStart=pieces.length;
    const {min,max}=p.extremes[k],scale=Math.max(Math.abs(min[k]),Math.abs(max[k]),1e-12),py=v=>y-42*v/scale;
    pieces.push(label(18,y-43,title,fg,{'font-weight':700}),label(18,y-25,'('+unit+')',muted),label(18,y+3,'0',muted),line(left,y,right,y,grid));
    for(const s of p.supports)pieces.push(line(x(s.chainageMm),y-47,x(s.chainageMm),y+47,grid,{'stroke-dasharray':'3 4'}));
    for(let i=0;i<p.members.length;i++){
      const group=p.members[i],d=group.map((q,j)=>(j?'L':'M')+' '+x(q.chainageMm)+' '+py(q[k])).join(' ');
      pieces.push(path(d,col,{'data-series':k,'data-element':i,...target('curve',{'data-curve':k})}));
      const prev=p.members[i-1]?.at(-1);
      if(prev&&Math.abs(prev.chainageMm-group[0].chainageMm)<1e-6)pieces.push(line(x(prev.chainageMm),py(prev[k]),x(group[0].chainageMm),py(group[0][k]),col,{'stroke-width':1.4}));
    }
    for(const [which,pt] of [['min',min],['max',max]]){
      const xx=x(pt.chainageMm),yy=py(pt[k]);
      pieces.push(svgEl('circle',{cx:xx,cy:yy,r:3,fill:col,'data-extreme':which,'data-series':k,'data-value':pt[k],'data-chainage-mm':pt.chainageMm,'data-station-side':pt.side??'','data-member-start-mm':pt.memberStartMm??'','data-member-end-mm':pt.memberEndMm??'',...target('extreme',{'data-curve':k})}));
    }
    pieces.push(label(left,y+60,'Min '+fmt(min[k]/div)+' @ '+fmt(min.chainageMm/1000)+' m · Max '+fmt(max[k]/div)+' @ '+fmt(max.chainageMm/1000)+' m',col));
    pieces.push(svgEl('g',{'data-diagram-panel':k,'data-panel-y':y},pieces.splice(panelStart).join('')));
  }
  if(!calculated){const message=model.displayWarning??model.warnings?.[0]??result.warnings?.[0]??'Review calculation inputs.';const brief=message.length>112?message.slice(0,109)+'…':message;pieces.push(svgEl('g',{'data-span-geometry-warning':'true'},svgEl('title',{},escapeSvgText(message))+label(18,263,brief,amber,{'font-size':12})));}
  pieces.push(svgEl('g',{'data-beam-footer':'true'},(scalable?label(left,H-19,'0 m',muted)+label(right,H-19,fmt(p.endMm/1000)+' m',muted,{'text-anchor':'end'}):'')+label(18,H-19,calculated?'Independent vertical scales':'Numerical diagrams unavailable',muted)));
  return svgCard(pieces.join(''),calculated?'Actual beam elevation, reactions, shear, moment and deflection':'Declared pipe geometry; numerical response unavailable','0 0 '+W+' '+H).replace('<svg ','<svg data-solution="'+(calculated?'CALCULATED':'UNDEFINED')+'" data-geometry-scaled="'+scalable+'" data-full-height="'+H+'" data-beam-end-mm="'+(scalable?p.endMm:'')+'" data-beam-left="'+left+'" data-beam-right="'+right+'" ');
}
