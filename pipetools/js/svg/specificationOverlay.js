// Sheet-space specification margin. No synthetic geometry or invented leaders.
import {loadSpecsHudOpen,saveSpecsHudOpen} from '../storage/hudStateStore.js';
const NS='http://www.w3.org/2000/svg', owners=new WeakMap();
export function specificationRows(model){
 const facts=(model.shown??[]).map(f=>({key:f.path,label:f.label+(f.applicability==='ALTERNATIVE'?' (Alt.)':''),value:f.value,source:f.provenanceTitle??f.source,kind:f.applicability==='ALTERNATIVE'?'alternative':'active'}));
 const missing=(model.missingActive??[]).map(f=>({key:f.path,label:f.label,value:'Unavailable',source:f.source,kind:'missing'}));
 const notices=[...(model.missing??[]),...(model.warnings??[])].map((value,i)=>({key:'notice-'+i,label:'Note',value,kind:'notice'}));
 const alt=model.alternateSourceReview;
 const refs=(alt?.fields??[]).map((f,i)=>({key:'alternate-source-'+i,label:f.header+' (source only)',value:String(f.raw),source:String(alt.alternateSource??'')+' row '+alt.alternateRow+' column '+f.column,kind:'alternative'}));
 return [...facts.filter(f=>f.kind==='active'),...facts.filter(f=>f.kind==='alternative'),...missing,...notices,...refs];
}
export function overlayPlacement(base,block,wide,gap){
 const [x,y,w,h]=base;const [bw,bh]=block;
 return wide?{x:x+w+gap,y:y,viewBox:[x,y,w+gap+bw,Math.max(h,bh)]}:{x:x,y:y+h+gap,viewBox:[x,y,Math.max(w,bw),h+gap+bh]};
}
const svgNode=(doc,name,attrs={},value)=>{const n=doc.createElementNS(NS,name);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(value!=null)n.textContent=String(value);return n;};
const validBox=b=>b.length===4&&b.every(Number.isFinite)&&b[2]>0&&b[3]>0;
const getBase=svg=>{const b=svg.viewBox?.baseVal;return b?[b.x,b.y,b.width,b.height]:[];};
const applyBox=(owner,box)=>{owner.svg.setAttribute('viewBox',box.join(' '));owner.host.style.setProperty('--native-drawing-aspect',box[2]+' / '+box[3]);};
function palette(svg){const s=getComputedStyle(svg);return {bg:s.getPropertyValue('--panel-2').trim()||'#162638',fg:s.getPropertyValue('--text').trim()||'#e5eff9',line:s.getPropertyValue('--line').trim()||'#8194aa'};}
function draw(owner,wide){
 const {svg,base,rows}=owner,doc=svg.ownerDocument;owner.group?.remove();const group=svgNode(doc,'g',{'data-svg-spec-overlay':'true','aria-label':'Component specifications',role:'group'});owner.group=group;
 const color=palette(svg),font=Math.max(base[2],base[3])*.022,pad=font*.8,step=font*1.45;
 const background=svgNode(doc,'rect',{x:0,y:0,rx:pad*.3,fill:color.bg,stroke:color.line,'stroke-width':font*.05});group.append(background);
 const make=(value,attrs={})=>svgNode(doc,'text',{fill:color.fg,'font-family':'system-ui, sans-serif','font-size':font,...attrs},value);
 group.append(make('SPECIFICATIONS',{x:pad,y:pad+font,'font-weight':700}));
 const labels=[],values=[];rows.forEach((row,i)=>{
  const y=pad+font+step*(i+1),r=svgNode(doc,'g',{'data-svg-spec-fact':row.key,'data-spec-kind':row.kind,tabindex:0,role:'group','aria-label':row.label+': '+row.value});
  r.append(svgNode(doc,'title',{},row.label+': '+row.value+(row.source?' — '+row.source:'')));
  const label=make(row.label,{x:pad,y}),value=make(row.value,{y,'font-weight':600});r.append(label,value);group.append(r);labels.push(label);values.push(value);
 });
 svg.append(group);
 const measure=n=>{try{return n.getComputedTextLength()||n.textContent.length*font*.6;}catch{return n.textContent.length*font*.6;}};
 const labelW=Math.max(font*8,...labels.map(measure)),valueW=Math.max(font*6,...values.map(measure));
 const bw=pad*3+labelW+valueW,bh=pad*2+font+step*rows.length;
 background.setAttribute('width',bw);background.setAttribute('height',bh);
 values.forEach(n=>n.setAttribute('x',pad*2+labelW));
 const p=overlayPlacement(base,[bw,bh],wide,pad);group.setAttribute('transform','translate('+p.x+' '+p.y+')');
 applyBox(owner,p.viewBox);owner.wide=wide;
}
function layout(owner){if(!owner.open)return;const wide=owner.host.clientWidth>=620;if(owner.group&&owner.wide===wide)return;draw(owner,wide);}
function setOpen(owner,open){
 owner.open=open;
 if(open)layout(owner);else {owner.group?.remove();owner.group=null;applyBox(owner,owner.base);}
 syncSpecificationToggle(owner.canvas.closest('#source-svg-panel'));
}
export function syncSpecificationToggle(panel){const owner=owners.get(panel?.querySelector('.source-svg-canvas'));const open=owner?.open??loadSpecsHudOpen();panel?.querySelectorAll('[data-detail-action="open-drawing-specs"]').forEach(b=>{b.setAttribute('aria-pressed',String(open));b.textContent=open?'Specs ✓':'Specs';});}
export function mountSpecificationOverlay(canvas,model,options={}){
 const host=canvas.querySelector('[data-pipespec-source-svg-host]'),svg=host?.querySelector('svg'),rows=specificationRows(model);
 const open=options.open??loadSpecsHudOpen();
 if(!svg||!validBox(getBase(svg))){
  // If there is no genuine SVG, preserve the source facts without pretending a drawing exists.
  const panel=canvas.ownerDocument.createElement('details');panel.className='source-data-overlay dimension-diagnostics';panel.dataset.dimensionDiagnostics='true';panel.open=open;
  const summary=canvas.ownerDocument.createElement('summary');summary.textContent='Source specifications — drawing unavailable';panel.append(summary);
  for(const row of rows){const line=canvas.ownerDocument.createElement('div');line.textContent=row.label+': '+row.value;line.title=row.source??'';panel.append(line);}
  canvas.append(panel);panel.addEventListener('toggle',()=>saveSpecsHudOpen(panel.open));return;
 }
 const owner={canvas,host,svg,base:getBase(svg),rows,open:false};owners.set(canvas,owner);
 setOpen(owner,open);
 if(typeof ResizeObserver==='function'){owner.observer=new ResizeObserver(()=>{if(!canvas.isConnected){owner.observer.disconnect();return;}layout(owner);});owner.observer.observe(host);}
}
export function toggleSpecificationOverlay(panel){
 const canvas=panel?.querySelector('.source-svg-canvas'),owner=owners.get(canvas);
 if(owner){saveSpecsHudOpen(!owner.open);setOpen(owner,!owner.open);return;}
 const fallback=canvas?.querySelector('[data-dimension-diagnostics]');if(fallback){fallback.open=!fallback.open;saveSpecsHudOpen(fallback.open);syncSpecificationToggle(panel);}
}
export function clearSpecificationOverlay(scope){
 for(const canvas of [scope,...(scope?.querySelectorAll?.('.source-svg-canvas')??[])]){const owner=owners.get(canvas);if(!owner)continue;owner.observer?.disconnect();owner.group?.remove();applyBox(owner,owner.base);owners.delete(canvas);}
}
