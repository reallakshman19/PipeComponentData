import {checkedDeformation} from './deformationPresentation.js';
import {physicalPath,displacedPath} from './physicalPath.js';
import {routeEditPatch} from './geometryEditor.js';
import {escapeSvgText,svgEl,isUnsafeSvg} from '../svg/safe.js';
export const VIEWS=['ISO','XY','XZ','YZ'];
const esc=escapeSvgText;
const finite=Number.isFinite;
export function projectView(point,view='ISO'){
 const [x,y,z]=point;
 if(view==='XY')return [x,-y];if(view==='XZ')return [x,-z];if(view==='YZ')return [y,-z];
 return [(x-y)*.866,(x+y)*.43-z*.85];
}
export function moveInView(node,view,dx,dy){
 if(![dx,dy].every(finite))return null;
 if(view==='XY')return {x:node.x+dx,y:node.y-dy};
 if(view==='XZ')return {x:node.x+dx,z:node.z-dy};
 if(view==='YZ')return {y:node.y+dx,z:node.z-dy};
 return null;
}
export function renderRouteView(geom,res,allowPsi,n3={}){
 const view=VIEWS.includes(n3.routeView)?n3.routeView:'ISO',scale=finite(n3.deformationScale)&&n3.deformationScale>=0?n3.deformationScale:1;
 const controls=`<div class="bundle-form-grid"><label>Projection <select data-route-view>${VIEWS.map(v=>`<option ${v===view?'selected':''}>${v}</option>`).join('')}</select></label><label><input type="checkbox" data-route-deformed ${n3.showDeformed?'checked':''}>Displaced beam overlay</label><label>Displacement scale <input type="number" min="0" step="any" data-route-deform-scale value="${scale}"></label><label>Samples per beam <input type="number" min="1" max="64" step="1" data-route-samples value="${Number.isInteger(n3.deformationSamples)?n3.deformationSamples:8}"></label>${n3.sourceMode==='editableRoute'?'<p class="muted">Click a node/member to select its inputs. In XY/XZ/YZ, drag nodes in the chosen plane; the third coordinate is retained.</p>':''}</div>`;
 return controls+'<div style="background:#020617;border:1px solid var(--line);border-radius:10px;height:310px;overflow:hidden">'+renderRouteDrawing(geom,res,allowPsi,n3)+'</div>';
}
export function renderRouteDrawing(geom,res,allowPsi,n3={},options={}){
 const nodes=geom?.nodes??[],segments=geom?.segments??[],view=VIEWS.includes(n3.routeView)?n3.routeView:'ISO',scale=finite(n3.deformationScale)&&n3.deformationScale>=0?n3.deformationScale:1;
 if(!nodes.length)return '<div class="sd-empty-canvas">No complete node coordinates available.</div>';
 const p=n=>projectView([n.x,n.y,n.z],view),byId=new Map(nodes.map(n=>[n.id,n])),r=res?.results??{},pts=nodes.map(p);
 const uMap=new Map(nodes.flatMap(n=>{const d=r.nodeResults?.[n.id]?.displacement;if(!n3.showDeformed||!d?.slice(0,3).every(finite)||d.length<3)return [];return [[n.id,projectView([n.x+d[0]*scale,n.y+d[1]*scale,n.z+d[2]*scale],view)]];}));
 const physical=new Map(segments.flatMap(s=>{const a=byId.get(s.startNodeId),b=byId.get(s.endNodeId);return a&&b?[[s.id,physicalPath(s,a,b).map(v=>projectView(v,view))]]:[];}));
 const samples=Number.isInteger(n3.deformationSamples)&&n3.deformationSamples>0?Math.min(64,n3.deformationSamples):8;
 const checks=new Map(n3.showDeformed?segments.map(s=>[s.id,checkedDeformation(s,byId,res,scale,displacedPath(s,res,scale,samples))]):[]);
 const displaced=new Map([...checks].map(([id,c])=>[id,c.points.map(v=>projectView(v,view))]));
 const bounds=[...pts,...uMap.values(),...[...physical.values(),...displaced.values()].flat()];
 let xmin=Infinity,ymin=Infinity,xmax=-Infinity,ymax=-Infinity;for(const [x,y] of bounds){if(!finite(x)||!finite(y))continue;xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);}
 const width=Math.max(1500,xmax-xmin),height=Math.max(1500,ymax-ymin),u=Math.max(60,width*.015);
 const zoom=options.zoom??1,vw=width*1.28/zoom,vh=height*1.36/zoom;
 const cx=options.id?(xmin+xmax)/2:xmin+width/2,cy=options.id?(ymin+ymax)/2:ymin+height/2;
 const vb=`${cx-vw/2} ${cy-vh/2} ${vw} ${vh}`;
 const allow=allowPsi*.006894757293168,components=r.componentResults??r.elementResults??r.memberResults??{},legs=Object.fromEntries((r.legResults??[]).map(l=>[l.segmentId,l]));
 const selectedMember=n3.selectedComponentId,selectedNode=n3.selectedBoundaryNodeId;
 const interactive=(id,label,on)=>options.keyboard?{role:'button',tabindex:0,'aria-label':label+' '+id,'aria-pressed':String(on)}:{};
 const lines=segments.map(s=>{
  const a=byId.get(s.startNodeId),b=byId.get(s.endNodeId);if(!a||!b)return '';
  const [x1,y1]=p(a),[x2,y2]=p(b),stress=components[s.id]?.nominalMaxEquivalentStressMPa??components[s.id]?.sampledNominalVMMPa;
  const ratio=finite(stress)&&finite(allow)&&allow>0&&r.thermalLoadBasis!=='MECHANICAL_ONLY_MISSING_THERMAL'?stress/allow:legs[s.id]?.ratio??null;
  const stroke=ratio===null?'#64748b':ratio>=1?'#ef4444':ratio>=.75?'#f59e0b':'#10b981';
  const points=physical.get(s.id)??[[x1,y1],[x2,y2]],path=points.map(v=>v.join(',')).join(' ');
  const half=(points.length-1)/2,midStart=points[Math.floor(half)],midEnd=points[Math.ceil(half)];
  const focusTarget=options.keyboard?svgEl('circle',{cx:(midStart[0]+midEnd[0])/2,cy:(midStart[1]+midEnd[1])/2,r:u*.32,fill:'transparent','aria-hidden':'true'}):'';
  const outline=svgEl('polyline',{points:path,fill:'none',stroke:'transparent','stroke-width':15,'vector-effect':'non-scaling-stroke'});
  return svgEl('g',{'data-route-member-hit':s.id,style:'cursor:pointer',...interactive(s.id,'Member',s.id===selectedMember)},'<title>'+esc(s.id+': '+(finite(stress)?(stress*(options.stressScale??1)).toFixed(2)+' '+(options.stressUnit??'MPa'):'Stress unavailable')+(ratio===null?' · utilization unavailable':' · '+(ratio*100).toFixed(1)+'%'))+'</title>'+focusTarget+outline+svgEl('polyline',{points:path,fill:'none',stroke,'stroke-width':s.id===selectedMember?5:2.6,'vector-effect':'non-scaling-stroke'}));
 }).join('');
 const overlay=segments.map(s=>{const points=displaced.get(s.id)??[];return points.length>1?svgEl('polyline',{'data-deformed-member':s.id,'data-deformed-basis':checks.get(s.id)?.status,points:points.map(v=>v.join(',')).join(' '),fill:'none',stroke:'#a78bfa','stroke-dasharray':'5 3','stroke-width':1.8,'vector-effect':'non-scaling-stroke','pointer-events':'none'}):'';}).join('');
 const dots=nodes.map(n=>{const [cx,cy]=p(n),support=options.supportIds?.has(n.id);return svgEl('g',{'data-route-node-hit':n.id,style:'cursor:'+(n3.sourceMode==='editableRoute'&&view!=='ISO'?'move':'pointer')+';touch-action:none',...interactive(n.id,support?'Support':'Node',n.id===selectedNode)},svgEl('circle',{cx,cy,r:u*.35,fill:'transparent',stroke:'transparent','stroke-width':16,'vector-effect':'non-scaling-stroke','pointer-events':'all','aria-hidden':'true'})+svgEl('circle',{cx,cy,r:u*.35,'pointer-events':'all',fill:n.restraint==='ANCHOR'||support?'#ef4444':'#38bdf8',stroke:n.id===selectedNode?'#f8fafc':'none','stroke-width':3,'vector-effect':'non-scaling-stroke'})+svgEl('text',{x:cx+u*.45,y:cy-u*.3,fill:'#e2e8f0','font-size':Math.max(u*.85,vw*.022),'font-weight':'700','paint-order':'stroke',stroke:'#020617','stroke-width':Math.max(2,vw*.004),'stroke-linejoin':'round','pointer-events':'none'},esc(n.id)));}).join('');
 const missing=[...checks].filter(([,c])=>c.status!=='RECOVERED');
 const notice=missing.length?svgEl('text',{x:cx-vw/2+vw*.025,y:cy+vh/2-vh*.035,fill:'#fbbf24','font-size':Math.max(12,vw*.012)},esc('Deformation recovery unavailable for '+missing.length+' member(s); geometry retained.')):'';
 const svg=svgEl('svg',{id:options.id??'n3d-svg',class:'sd-section-svg','data-route-projection':view,'data-route-scale':scale,'data-route-result-samples':samples,'data-route-result-case':n3.routeResultCase??'','data-route-result-revision':n3.routeResultRevision??'','data-route-recovered-count':checks.size-missing.length,'data-route-unavailable-count':missing.length,viewBox:vb,role:options.keyboard?'group':'img','aria-label':options.label??'Network stress and displacement map'},lines+overlay+dots+notice);
 return isUnsafeSvg(svg)?'<div class="sd-empty-canvas">Drawing unavailable.</div>':svg;
}
export function bindRouteView(host,n3,geometry,actions){
 const patch=p=>actions.updateNetwork3d?.(p);
 host.querySelector('[data-route-view]')?.addEventListener('change',e=>patch({routeView:e.target.value}));
 host.querySelector('[data-route-deformed]')?.addEventListener('change',e=>patch({showDeformed:e.target.checked}));
 host.querySelector('[data-route-deform-scale]')?.addEventListener('change',e=>{const v=Number(e.target.value);if(e.target.value!==''&&finite(v)&&v>=0)patch({deformationScale:v});});
 host.querySelector('[data-route-samples]')?.addEventListener('change',e=>{const v=Number(e.target.value);if(Number.isInteger(v)&&v>=1&&v<=64)patch({deformationSamples:v});});
 host.querySelector('#n3d-svg')?.addEventListener('click',e=>{const el=e.target.closest?.('[data-route-member-hit]');if(el)patch({selectedComponentId:el.dataset.routeMemberHit});});
 const svg=host.querySelector('#n3d-svg'),view=n3.routeView??'ISO';
 if(!svg)return;
 const editable=n3.sourceMode==='editableRoute'&&view!=='ISO';
 if(!editable){svg.addEventListener('click',e=>{const el=e.target.closest?.('[data-route-node-hit]');if(el)patch({selectedBoundaryNodeId:el.dataset.routeNodeHit});});return;}
 let drag=null;
 const pos=e=>{const m=svg.getScreenCTM();return m?new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()):null;};
 svg.addEventListener('pointerdown',e=>{
  const el=e.target.closest?.('[data-route-node-hit]');if(!el||e.button!==0||drag)return;
  const id=el.dataset.routeNodeHit,n=geometry.nodes?.find(n=>n.id===id),p=pos(e);if(!n||!p)return;
  drag={el,id,n,p,x:e.clientX,y:e.clientY,pointer:e.pointerId};svg.dataset.routeDragging='true';
  // Capture on the stable SVG root, not a translated child hit target.
  svg.setPointerCapture(e.pointerId);e.preventDefault();e.stopPropagation();
 });
 svg.addEventListener('pointermove',e=>{if(!drag||drag.pointer!==e.pointerId)return;const p=pos(e);if(p)drag.el.setAttribute('transform',`translate(${p.x-drag.p.x} ${p.y-drag.p.y})`);});
 const end=e=>{
  if(!drag||drag.pointer!==e.pointerId)return;const d=drag,p=pos(e);drag=null;delete svg.dataset.routeDragging;d.el.removeAttribute('transform');
  if(svg.hasPointerCapture(e.pointerId))svg.releasePointerCapture(e.pointerId);
  if(e.type==='pointercancel'||e.type==='lostpointercapture'){actions.rerender?.();return;}
  const coords=p&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>3?moveInView(d.n,view,p.x-d.p.x,p.y-d.p.y):null;
  patch({...(coords?routeEditPatch(n3,{kind:'moveNode',id:d.id,value:coords}):{}),selectedBoundaryNodeId:d.id});
 };
 svg.addEventListener('pointerup',end);svg.addEventListener('pointercancel',end);svg.addEventListener('lostpointercapture',end);
}
