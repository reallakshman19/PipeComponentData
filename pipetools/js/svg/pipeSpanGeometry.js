import {svgEl,escapeSvgText as esc} from './safe.js';
const fmt=(n,d=2)=>Number.isFinite(n)?Number(n.toFixed(d)):'—';
const line=(x1,y1,x2,y2,stroke,extra={})=>svgEl('line',{x1,y1,x2,y2,stroke,...extra});
const text=(x,y,t,fill,extra={})=>svgEl('text',{x,y,fill,'font-size':11,'text-anchor':'middle',...extra},esc(t));
export const target=(kind,attrs={})=>({'data-span-target':kind,tabindex:0,role:'button',...attrs});
export function renderActualPipeGeometry(sections,x,axis,colors){
  const {fg,grid,blue,muted}=colors,parts=[];
  const ends=(s,end)=>end?s.endCalculation??s.calculation:s.startCalculation??s.calculation;
  const props=(s,end)=>{const c=ends(s,end),D=s.displayOnly?c?.row.odMm:(end?s.endOdMm??s.odMm:s.startOdMm??s.odMm),t=c?.row.thicknessMm??s.wallMm,ins=c?.input.insulation==='INSULATED'?c.row.insulationMm:c?.input.insulation==='BARE'?0:null;return {D,t,ins};};
  const maxOD=Math.max(1,...sections.flatMap(s=>[false,true].map(e=>{const p=props(s,e);return p.D>0?p.D+2*(p.ins>0?p.ins:0):0;})));
  const h=D=>10*D/maxOD;
  const groups=[];
  for(const s of sections){
    const prev=groups.at(-1),prior=prev?.at(-1);
    if(prior&&prior.recordIndex===s.recordIndex&&prior.kind===s.kind&&prior.endMm===s.startMm&&JSON.stringify(props(prior,true))===JSON.stringify(props(s,false)))prev.push(s);
    else groups.push([s]);
  }
  for(const group of groups){
    const first=group[0],last=group.at(-1),rec=first.recordIndex??'base',a=x(first.startMm),b=x(last.endMm),p=props(first,false),q=props(last,true);
    const nodes=[{x:a,...p},...group.map(s=>({x:x(s.endMm),...props(s,true)}))];
    const poly=(key,delta=0)=>nodes.map(n=>n.x+' '+(axis+delta*h(key(n)))).join(' L ');
    const outline=key=>'M '+poly(key,-1)+' L '+[...nodes].reverse().map(n=>n.x+' '+(axis+h(key(n)))).join(' L ')+' Z';
    const path=(d,stroke,extra={})=>svgEl('path',{d,stroke,fill:'none','stroke-width':1.5,...extra});
    const attrs={'data-record-index':rec,'data-start-mm':first.startMm,'data-end-mm':last.endMm};
    let body='';
    if(group.some(s=>s.unknownGeometry)||!nodes.every(n=>Number.isFinite(n.D)&&n.D>0)){
      parts.push(svgEl('g',target(first.kind==='REDUCER'?'reducer':'section',{...attrs,'data-geometry-unknown':'true'}),line(a,axis,b,axis,muted,{'stroke-dasharray':'5 4','stroke-width':3})+text((a+b)/2,axis-12,'Geometry undefined',muted)));continue;
    }
    if(nodes.every(n=>Number.isFinite(n.ins)&&n.ins>=0)&&nodes.some(n=>n.ins>0))body+=svgEl('g',target('insulation',attrs),path(outline(n=>n.D+2*n.ins),muted,{'stroke-dasharray':'4 3',fill:grid,'fill-opacity':.22}));
    body+=path(outline(n=>n.D),fg,{fill:grid});
    if(nodes.every(n=>n.t>0&&2*n.t<n.D))body+=svgEl('g',target('bore',attrs),path('M '+poly(n=>n.D-2*n.t,-1)+' M '+poly(n=>n.D-2*n.t,1),blue,{'stroke-dasharray':'4 3','stroke-width':1.1}));
    else body+=text((a+b)/2,axis+25,'Wall / bore undefined',muted,target('wall',attrs));
    // Keep cell metadata for numerical inspection; mesh boundaries are opt-in.
    for(const s of group)body+=svgEl('g',{'data-section-id':s.id,'data-start-mm':s.startMm,'data-end-mm':s.endMm,'data-od-mm':s.odMm,'data-z-mm3':s.sectionModulusMm3,'data-start-od-mm':s.startOdMm??s.odMm,'data-end-od-mm':s.endOdMm??s.odMm},svgEl('line',{x1:x(s.startMm),x2:x(s.startMm),y1:axis-h(props(s,false).D),y2:axis+h(props(s,false).D),stroke:muted,'data-span-mesh-line':'true',visibility:'hidden'}));
    const mid=(a+b)/2;
    if(b-a>45){
      const diameter='Ø'+fmt(p.D,1)+(p.D!==q.D?' → '+fmt(q.D,1):'');
      body+=text(mid,axis-15,diameter,fg,target(first.kind==='REDUCER'?'reducer':'od',attrs));
      if(nodes.every(n=>n.t>0&&2*n.t<n.D))body+=text(mid,axis+25,'t '+fmt(p.t)+(p.t!==q.t?' → '+fmt(q.t):'')+' mm',muted,target('wall',attrs));
    }
    // The main outline remains selectable even when labels cannot fit.
    parts.push(svgEl('g',target(first.kind==='REDUCER'?'reducer':'section',{...attrs,'data-pipe-profile':'true','data-start-od-mm':p.D,'data-end-od-mm':q.D}),body));
  }
  return parts.join('');
}
export function renderSpanDimension(a,b,label,kind,attrs,colors){
  const {grid,muted}=colors;
  return svgEl('g',target(kind,attrs),svgEl('rect',{x:a,y:216,width:Math.max(1,b-a),height:20,fill:'transparent'})+line(a,231,b,231,grid)+line(a,226,a,236,grid)+line(b,226,b,236,grid)+text((a+b)/2,228,label,muted));
}
