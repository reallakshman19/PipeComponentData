import { physicalPath } from '../network3d/physicalPath.js';
import { projectView } from '../network3d/routeView.js';
import { escapeSvgText as esc, isUnsafeSvg, svgEl } from '../svg/safe.js';
import { MM_PER_FT } from '../../../src/engine/units.js';
import { displayNumber,getUnitLabel } from './units.js';
import { rackSupportStationsMm, sectionStationMm } from './rackRouteSection.js';
import { rackLoopBayAt } from '../../../src/engine/rack/loopBayEnvelope.js';
import { planHardware, renderPlanHardware } from './stationHardwareDrawing.js';
import { drawPlanCantilevers, planCantilevers } from './cantileverDrawing.js';

const xyz=n=>n?[n.x,n.y,n.z]:[];
const complete=n=>n&&xyz(n).every(Number.isFinite);
const polyline=(points,attributes)=>svgEl('polyline',{points:points.map(p=>p.join(',')).join(' '),fill:'none','vector-effect':'non-scaling-stroke',...attributes});

export function rackLinePaths(geometry) {
  const nodes=new Map((geometry?.nodes??[]).map(n=>[n.id,n]));
  return (geometry?.segments??[]).flatMap(s=>{
    const a=nodes.get(s.startNodeId),b=nodes.get(s.endNodeId);
    return complete(a)&&complete(b)?[physicalPath(s,a,b)]:[];
  });
}

function rackPlanScene(built,sd,layout) {
  const filter=String(sd.ui?.loopPlanTierFilter??'all');
  const view=['ISO','XZ'].includes(sd.ui?.rackPlanProjection)?sd.ui.rackPlanProjection:'XY';
  const placement=new Map((layout?.layout??[]).filter(l=>!l.isFutureSlot).map(l=>[l.id,l.tier]));
  const lines=(sd.lines??[]).filter(l=>filter==='all'||String(placement.get(l.id)??l.tier??1)===filter);
  const tracks=lines.map(line=>{
    const geometry=built?.geometries?.[line.id];
    const path=rackLinePaths(geometry);
    let bottom=Infinity,top=-Infinity;
    for(const points of path)for(const [, ,z] of points){bottom=Math.min(bottom,z);top=Math.max(top,z);}
    const rise=path.length?top-bottom:null;
    return {line,tier:placement.get(line.id)??line.tier??1,geometry,paths:path.map(points=>points.map(p=>projectView(p,view))),rise};
  });
  const longest=built?.bayResults?.at(-1)?.endMm??Number(sd.globalSettings?.anchorDistanceFt??200)*MM_PER_FT;
  const span=Number.isFinite(longest)&&longest>0?longest:200*MM_PER_FT;
  const width=layout?.width_mm??1200;
  const reserves=(layout?.layout??[]).filter(l=>l.emptyTierReservation&&(filter==='all'||String(l.tier)===filter));
  const zone=(half,z,center=0,a=0,b=span)=>[[a,center-half,z],[b,center-half,z],[b,center+half,z],[a,center+half,z],[a,center-half,z]].map(p=>projectView(p,view));
  const boundaries=view==='XY'?[{points:zone(width/2,0),reservation:false}]:[];
  for(const reservation of reserves)boundaries.push({points:zone(reservation.gapWidth_mm/2,reservation.y_mm,reservation.x_mm),reservation:true,tier:reservation.tier});
  const bay=built?.loopBay;
  if(Number.isFinite(bay?.widthMm)){
    const {startMm:a,endMm:b,topElevationMm:z}=bay;
    const points=view==='XZ'?[[a,0,0],[a,0,z],[b,0,z],[b,0,0]].map(p=>projectView(p,view)):zone(bay.widthMm/2,0,0,a,b);
    boundaries.push({points,bay:true});
  }
  const hardware=planHardware(built?.stationHardware?.filter(l=>filter==='all'||String(l.tier)===filter),view);
  const brackets=planCantilevers(built?.cantileverSupports?.brackets,filter,view);
  const paths=tracks.flatMap(t=>t.paths).concat(boundaries.map(b=>b.points),hardware.map(h=>h.points),brackets.map(row=>row.points));
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(const path of paths)for(const [x,y] of path){
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
  }
  if(!paths.length){minX=0;maxX=span;minY=-500;maxY=500;}
  const w=maxX-minX,h=maxY-minY,pad=Math.max(w*.062,h*.13,450);
  return {tracks,boundaries,hardware,brackets,view,bounds:[minX-pad,minY-pad,w+2*pad,h+2*pad],pad,width};
}

export function renderRackPlanSvg(built,sd,layout) {
  const scene=rackPlanScene(built,sd,layout),unit=sd.globalSettings?.unitSystem??'metric';
  const font=scene.pad*.32;
  const [minX,minY,width,height]=scene.bounds;
  const axes=scene.view==='XY'?planAxes(minX+font,minY+height-font,font):'';
  const station=sectionStationMm(sd,built);
  const cut=sd.ui?.sectionDisplay==='route'&&scene.view!=='ISO'&&station>=minX&&station<=minX+width
    ? polyline([[station,minY+font*1.5],[station,minY+height-font]],{stroke:'#fbbf24','stroke-width':1.5,'stroke-dasharray':'5 4','data-rack-cut-station':station})
      +svgEl('text',{x:station,y:minY+font,fill:'#fcd34d','font-size':font,'text-anchor':'middle'},'Section cut') : '';
  const frame=scene.boundaries.map(b=>{
    const stroke=b.bay?'#a5b4fc':b.reservation?'#60a5fa':'#64748b';
    return polyline(b.points,{stroke,'stroke-width':b.reservation||b.bay?1.5:1,'stroke-dasharray':b.reservation?'6 5':'3 5',...(b.reservation?{'data-plan-reserve-tier':b.tier,fill:'rgba(59,130,246,.08)'}:{}),...(b.bay?{'data-plan-loop-bay-width-mm':built.loopBay.widthMm,fill:'rgba(129,140,248,.07)'}:{})});
  }).join('');
  const stations=scene.view==='XY'?rackSupportStationsMm({geometries:scene.tracks.map(t=>t.geometry)},{mainOnly:true}).filter(x=>x>=minX&&x<=minX+width).map(x=>{
    const half=(rackLoopBayAt(built?.loopBay,x)?.widthMm??scene.width)/2;
    return polyline([[x,-half],[x,half]],{stroke:'#94a3b8','stroke-width':1,'stroke-dasharray':'3 3','data-rack-support-station':x});
  }).join(''):'';
  const ordered=[...scene.tracks].sort((a,b)=>Number(a.line.id===sd.selectedLineId)-Number(b.line.id===sd.selectedLineId));
  const tracks=ordered.filter(t=>t.paths.length).map(t=>{
    const {line,paths,rise}=t,selected=line.id===sd.selectedLineId,color=line.color??'#38bdf8';
    const paint=paths.map(points=>polyline(points,{stroke:'transparent','stroke-width':15})
      +polyline(points,{stroke:color,'stroke-width':selected?3.7:2.6,'stroke-linejoin':'round'})).join('');
    const supports=t.geometry.nodes.filter(n=>complete(n)&&n.restraint&&n.restraint!=='FREE').map(n=>{
      const [cx,cy]=projectView(xyz(n),scene.view);
      return svgEl('circle',{cx,cy,r:font*.21,fill:n.meta?.rackCantileverId?'#fbbf24':n.restraint==='ANCHOR'?color:'#cbd5e1',
        ...(n.meta?.rackCantileverId?{'data-plan-bearing-id':n.meta.rackCantileverId}:{})},svgEl('title',{},esc(n.id)));
    }).join('');
    const [x,y]=paths[0][0];
    const riseLabel=rise>1?` · ${displayNumber(unit,'length',rise/MM_PER_FT,2)} ${getUnitLabel(unit,'length')} rise`:'';
    const label=`${line.id} · Tier ${t.tier}${riseLabel}`;
    return svgEl('g',{'data-loop-line-id':line.id,'data-plan-spatial':String(rise>1),role:'button',tabindex:0,'aria-label':label,'aria-pressed':String(selected)},
      svgEl('title',{},esc(label))+paint+supports+svgEl('text',{x:x-font*.6,y:y-font*.6,fill:color,'font-size':font,'font-weight':650,'text-anchor':'end'},esc(line.id)));
  }).join('');
  const label={ISO:'Rack routes in isometric view',XZ:'Rack routes in elevation',XY:'Rack centerlines in plan view'}[scene.view];
  const svg=svgEl('svg',{id:'sd-loop-plan-svg',class:'sd-section-svg',viewBox:scene.bounds.join(' '),'data-vb-w':scene.bounds[2],
    'data-linked':'true','data-rack-plan-projection':scene.view,role:'group','aria-label':label},frame+stations+cut+drawPlanCantilevers(scene.brackets,font)+tracks+renderPlanHardware(scene.hardware)+axes);
  if(isUnsafeSvg(svg))return '<p class="sd-empty-canvas">Rack plan drawing unavailable.</p>';
  return svg;
}

function planAxes(x,y,font) {
  const step=font*2,tip=font*.25;
  const ink={stroke:'#93c5fd','stroke-width':1.3};
  const paths=[[[x+step,y],[x,y],[x,y-step]],[[x+step-tip,y-tip],[x+step,y],[x+step-tip,y+tip]],[[x-tip,y-step+tip],[x,y-step],[x+tip,y-step+tip]]];
  const label={fill:'#93c5fd','font-size':font,'font-weight':650};
  return svgEl('g',{'aria-label':'Positive X along the rack and positive Y across it'},paths.map(points=>polyline(points,ink)).join('')
    +svgEl('text',{...label,x:x+step+font*.3,y:y+font*.26},'X')+svgEl('text',{...label,x:x-font*.3,y:y-step-font*.24},'Y'));
}

export function rackPlanStatus(built,sd,layout) {
  const {tracks,boundaries,brackets,view}=rackPlanScene(built,sd,layout);
  const missing=tracks.filter(t=>!t.paths.length).map(t=>t.line.id);
  const reserve=boundaries.filter(b=>b.reservation).map(b=>'Tier '+b.tier+' future space');
  const parts=[...reserve,...(missing.length?['Route unavailable for '+missing.join(', ')]:[])];
  if(!tracks.length&&!reserve.length)parts.push('No routes on this tier.');
  const bay=built?.loopBay;
  if(Number.isFinite(bay?.widthMm)){
    const unit=sd.globalSettings?.unitSystem??'metric',len=getUnitLabel(unit,'length');
    const dimension=mm=>`${displayNumber(unit,'length',mm/MM_PER_FT,3)} ${len}`;
    parts.push(`Loop bay ${dimension(bay.endMm-bay.startMm)} long × ${dimension(bay.widthMm)} wide · ${bay.status==='FITS'?'Cold clearance fits':'Check bay clearance'}`);
  }
  if(view==='XY')parts.push('X along rack · Y across rack');
  if(view==='XY'&&tracks.some(t=>t.rise>1))parts.push('Use Elevation or Isometric to see vertical rise.');
  if(brackets.length)parts.push('Amber · Cantilever supports. Select one to open its section.');
  return parts.join(' · ');
}
