// Shared measured SVG typography; generated header occupies its own sheet margin.
const NS='http://www.w3.org/2000/svg';
const number=v=>Number.isFinite(v)&&v>0;
export function wrapIdentityText(text,width,measure){
 const lines=[];let line='';
 for(const word of String(text).split(/\s+/).filter(Boolean)){
  const next=line?line+' '+word:word;
  if(measure(next)<=width){line=next;continue;}
  if(line){lines.push(line);line='';}
  if(measure(word)<=width){line=word;continue;}
  for(const char of Array.from(word)){
   if(line&&measure(line+char)>width){lines.push(line);line='';}
   line+=char;
  }
 }
 if(line)lines.push(line);
 return lines;
}
export function reflowDrawingIdentity(svg,{choice='auto',targetPx=null,fontFamily=null,fontWeight=null,labels=[]}={}){
 const g=svg?.querySelector('[data-selected-drawing-identity]');if(!g)return null;
 const [x,y,w,h]=svg.dataset.selectedDrawingOriginalViewBox.split(' ').map(Number);
 if(!number(w)||!number(h))return null;
 const records=JSON.parse(g.dataset.identityLines);
 const reference=labels.find(n=>n.getAttribute('data-pipetools-fact-path')===g.dataset.primaryDimensionPath)??labels[0]??svg.querySelector('text[data-pipetools-source-backed="true"]');
 const panel=svg.closest('#source-svg-panel'),control=panel?.querySelector('[data-native-dimension-size]');
 const style=reference&&getComputedStyle(reference),ui=control&&getComputedStyle(control);
 const mobileDial=typeof window!=='undefined'&&window.matchMedia?.('(max-width: 768px)').matches&&svg.closest?.('.app-shell[data-mobile-dial-ui="true"]');
 if(mobileDial){
  svg.setAttribute('viewBox',[x,y,w,h].join(' '));
  g.removeAttribute('transform');g.setAttribute('opacity','0');g.setAttribute('pointer-events','none');
  g.replaceChildren();
  const pad=Math.max(1,Math.min(w,h)*.01);
  records.forEach((rec,idx)=>{const t=svg.ownerDocument.createElementNS(NS,'text');t.setAttribute('x',String(x+pad));t.setAttribute('y',String(y+pad+Math.min(h*.5,(idx+1)*1.2)));t.setAttribute('font-size','1');t.setAttribute('stroke','none');t.textContent=rec.text;if(rec.weight){t.dataset.selectedDrawingWeight='true';if(rec.path){t.dataset.weightFactPath=rec.path;t.dataset.weightRawValue=String(rec.rawValue);t.dataset.weightUnit=rec.unit;t.dataset.weightSource=rec.source;}}g.append(t);});
  g.dataset.identityTypography=JSON.stringify({choice,family:style?.fontFamily??'system-ui',weight:style?.fontWeight??'400',targetPx:null,actualPx:null,spaceLimited:false,mobileSuppressed:true});
  return {family:style?.fontFamily??'system-ui',weight:style?.fontWeight??'400',targetPx:null,actualPx:null};
 }
 g.removeAttribute('opacity');g.removeAttribute('pointer-events');
 const family=(choice!=='original'&&fontFamily&&fontFamily!=='source'?(fontFamily==='ui'?ui?.fontFamily:fontFamily):style?.fontFamily)??ui?.fontFamily??'system-ui, sans-serif';
 const weight=choice!=='original'&&fontWeight&&fontWeight!=='source'?fontWeight:style?.fontWeight??ui?.fontWeight??'400';
 // Start each measurement from the immutable source sheet, not the header-expanded
 // viewBox left by the preceding mode. Otherwise the native glyph scale feeds back
 // into Auto's header size and changes the admissible dimension font intervals.
 svg.setAttribute('viewBox',[x,y,w,h].join(' '));
 const width=svg.getBoundingClientRect().width,height=svg.getBoundingClientRect().height;
 const baseScale=Math.min(width/w,height/h);
 // Use native source scale in Original; otherwise use the same screen-pixel target as dimensions.
 let nativePx=0;
 try{if(reference){const b=reference.getBBox(),m=reference.getScreenCTM();nativePx=b.height*Math.hypot(m.c,m.d);}}catch{}
 const desired=choice==='original'?nativePx||parseFloat(ui?.fontSize):choice==='auto'?Math.max(targetPx||0,nativePx):targetPx;
 const probe=svg.ownerDocument.createElementNS(NS,'text');
 probe.setAttribute('visibility','hidden');probe.setAttribute('stroke','none');
 g.replaceChildren(probe);g.setAttribute('font-family',family);g.setAttribute('font-weight',weight);
 probe.setAttribute('font-size','100');probe.textContent='Ag 0123';
 let ratio=1;try{const measured=probe.getBBox().height/100;if(number(measured))ratio=measured;}catch{}
 // Hidden panes receive sheet-relative sizing; visible refresh replaces it with measured sizing.
 const scale=number(baseScale)?baseScale:0;
 let font=number(desired)&&scale?desired/(ratio*scale):Math.min(w/48,h/28);
 let rows=[],extra=0;
 const layout=()=>{
  probe.setAttribute('font-size',String(font));
  const pad=font*.7,available=Math.max(font,w-2*pad);
  rows=records.flatMap(record=>wrapIdentityText(record.text,available,text=>{probe.textContent=text;try{return probe.getComputedTextLength()||text.length*font*.65;}catch{return text.length*font*.65;}}).map(text=>({...record,text})));
  extra=2*pad+rows.length*font*1.35;
 };
 // Recalculate scale after reserving title space; keep a substantial drawing area even on narrow screens.
 for(let i=0;i<4;i++){
  layout();
  const adjusted=scale?Math.min(width/w,height/(h+extra)):0;
  if(!number(desired)||!number(adjusted))break;
  const next=desired/(ratio*adjusted);
  if(Math.abs(next-font)/font<.025)break;
  font=next;
 }
 layout();
 for(let i=0;i<8&&extra>h*.75;i++){font*=Math.min(.9,h*.75/extra);layout();}
 g.removeAttribute('transform');
 const pad=font*.7,lineHeight=font*1.35;
 g.replaceChildren();g.setAttribute('font-size',String(font));
 // Explicit typography survives serialization and does not depend on app CSS.
 for(const [i,record] of rows.entries()){
  const t=svg.ownerDocument.createElementNS(NS,'text');
  t.setAttribute('x',String(x+pad));t.setAttribute('y',String(y-extra+pad+font+i*lineHeight));
  t.setAttribute('font-family',family);t.setAttribute('font-weight',weight);t.setAttribute('font-size',String(font));t.setAttribute('stroke','none');
  t.textContent=record.text+' ';
  if(record.weight){t.dataset.selectedDrawingWeight='true';if(record.path){t.dataset.weightFactPath=record.path;t.dataset.weightRawValue=String(record.rawValue);t.dataset.weightUnit=record.unit;t.dataset.weightSource=record.source;}}
  g.append(t);
 }
 svg.setAttribute('viewBox',[x,y-extra,w,h+extra].join(' '));
 // Measure the completed strip and adjust generated text positions, not source geometry.
 try{
  const box=g.getBBox(),nodes=[...g.querySelectorAll('text')];
  if(box.width>0&&box.height>0){
   const factor=Math.min(1,(w-2*pad)/box.width);
   if(factor<1)for(const t of nodes)t.setAttribute('font-size',String(font*factor));
   const fitted=g.getBBox(),dx=x+pad-fitted.x,dy=y-pad-(fitted.y+fitted.height);
   for(const t of nodes){t.setAttribute('x',String(Number(t.getAttribute('x'))+dx));t.setAttribute('y',String(Number(t.getAttribute('y'))+dy));}
   const top=fitted.y+dy-pad;
   const extra=Math.max(0,y-top);
   svg.setAttribute('viewBox',[x,y-extra,w,h+extra].join(' '));
  }
 }catch{} // A hidden sheet is measured again when it becomes visible.
 const measured=g.querySelector('text');let actual=null;
 try{const m=measured?.getScreenCTM(),b=measured?.getBBox();if(m&&b)actual=b.height*Math.hypot(m.c,m.d);}catch{}
 g.dataset.identityTypography=JSON.stringify({choice,family,weight,targetPx:number(desired)?desired:null,actualPx:actual,spaceLimited:number(desired)&&actual!=null&&actual+1<desired});
 return {family,weight,targetPx:desired,actualPx:actual};
}
