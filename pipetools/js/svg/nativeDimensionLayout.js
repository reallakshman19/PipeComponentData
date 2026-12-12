import {bindDimensionReaderSearch} from './dimensionReaderSearch.js';
import {reflowDrawingIdentity} from './drawingIdentityTypography.js';
import {clearLabelSpread,labelSpreadEnabled,spreadNativeLabels} from './nativeLabelSpread.js';
import {sourceDrawingLabels} from './readableDrawingLabels.js';
import {visibleDrawingLines,lineClearance,lineInsideRect} from './dimensionLineClearance.js';
// Adapt the existing source text only. Source coordinates, paths and CAD geometry are immutable.
// Measurements are made with the view transform suspended, so manual pan/zoom remains independent.
const sourceSelector='text[data-pipetools-source-backed="true"]';
const staticSelector='text[data-pipetools-native-static-label="true"]';
const originalStyles=new WeakMap();
const panelBindings=new WeakSet();
const storageKey='pipetools.nativeDimensionSize.v1';
const typographyKeys={family:'pipetools.nativeDimensionFamily.v1',weight:'pipetools.nativeDimensionWeight.v1'};
const boundTypographyControls=new WeakSet();
function typographyPreference(panel,key,allowed){
 const control=panel?.querySelector('[data-native-dimension-'+key+']');
 if(!control)return null;
 if(!boundTypographyControls.has(control)){
  boundTypographyControls.add(control);
  try{const saved=localStorage.getItem(typographyKeys[key]);if(allowed.includes(saved))control.value=saved;}catch{}
  control.addEventListener('change',()=>{
   try{localStorage.setItem(typographyKeys[key],control.value);}catch{}
   const sizeControl=panel.querySelector('[data-native-dimension-size]');
   if(sizeControl&&sizeControl.value!=='uniform'){sizeControl.value='uniform';try{localStorage.setItem(storageKey,'uniform');}catch{}}
   refreshNativeDimensionLayout(panel.querySelector('[data-pipespec-source-svg-host]'));
  });
 }
 return allowed.includes(control.value)?control.value:null;
}
export function preferredDimensionTarget(panel,choice){
 if(choice==='original')return null;
 if(!['auto','uniform'].includes(choice))return Number(choice);
 const control=panel?.querySelector('[data-native-dimension-boost]');
 const allowed=['0','1','2','3','4'];
 if(control&&!boundTypographyControls.has(control)){boundTypographyControls.add(control);try{const saved=localStorage.getItem('pipetools.nativeDimensionBoost.v1');if(allowed.includes(saved))control.value=saved;}catch{}control.addEventListener('change',()=>{try{localStorage.setItem('pipetools.nativeDimensionBoost.v1',control.value);}catch{}refreshNativeDimensionLayout(panel.querySelector('[data-pipespec-source-svg-host]'));});}
 const sizeControl=panel?.querySelector('[data-native-dimension-size]');const base=parseFloat(getComputedStyle(sizeControl??panel).fontSize);
 const boost=control&&allowed.includes(control.value)?Number(control.value):2;
 return base+boost*4/3;
}
const modeValid=v=>v==='auto'||v==='uniform'||v==='original'||['12','16','20'].includes(v);
const rect=n=>n.getBoundingClientRect();
// Use the local glyph Y-axis, so a rotated long label is not mistaken for tall text.
export function glyphScreenHeight(node){
 try{const box=node.getBBox(),m=node.getScreenCTM();if(m&&box.height>0)return box.height*Math.hypot(m.c,m.d);}catch{}
 return Math.min(rect(node).width,rect(node).height);
}
// Search on oriented glyph height, not the rotated axis-aligned bounding rectangle.
export function fitOrientedFont(font,target,before,obstacles,bounds,measure,accept=()=>true){
 const ideal=target*font/Math.max(before.height,.001);
 let best=null,error=Infinity;
 const test=candidate=>{
  const m=measure(candidate);
  if(!safeTypographyChange(before.rect,m.rect,obstacles,bounds)||!accept(m.rect))return null;
  if(before.height<target&&m.height<before.height-.01)return null;
  const delta=Math.abs(m.height-target);
  if(delta<error){best=candidate;error=delta;}
  return m;
 };
 // Start near the actual original and desired size, rather than searching down from 4x.
 // Glyph quantization and line clearance can produce disconnected admissible intervals.
 const lo=Math.min(font,ideal),hi=Math.max(font,ideal);
 for(const candidate of [font,ideal,...Array.from({length:7},(_,i)=>lo+(hi-lo)*(i+1)/8)])test(candidate);
 let low=best??lo,high=Math.max(hi,low)*1.25;
 for(let i=0;i<9;i++){
  const candidate=(low+high)/2,m=test(candidate);
  if(!m||m.height>=target)high=candidate;else low=candidate;
 }
 return best;
}
export function overlapArea(a,b){
 return Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
}
export function outsideArea(a,b){return Math.max(0,a.width*a.height-overlapArea(a,b));}
function fitsEnvelope(before,after,obstacles,bounds){
 if(!(after.width>0&&after.height>=before.height-.01))return false;
 return safeTypographyChange(before,after,obstacles,bounds);
}
// Uniform mode may reduce oversize text, but never increase clipping or overlap.
export function safeTypographyChange(before,after,obstacles,bounds){
 if(!(after.width>0&&after.height>0))return false;
 // Subpixel tolerance is a rendering measurement tolerance, not a physical dimension.
 if(outsideArea(after,bounds)>outsideArea(before,bounds)+.25)return false;
 return obstacles.every(other=>overlapArea(after,other)<=overlapArea(before,other)+.25);
}
export function permitsGrowth(before,after,obstacles,bounds){
 return after.height>before.height&&fitsEnvelope(before,after,obstacles,bounds);
}
// Rasterized glyph height is quantized: a proportional size estimate may remain a pixel short.
// Search the measured safe interval, including plateaus, for the smallest size attaining the target.
export function measuredFontGrowth(font,before,target,obstacles,bounds,measure){
 if(!(font>0&&before.height>0&&target>before.height))return font;
 const upper=font*(target+2)/before.height;
 let low=font,high=upper,best=font,bestHeight=before.height;
 let attained=null;
 for(let i=0;i<10;i++){
  const candidate=i===0?upper:(low+high)/2;
  const box=measure(candidate);
  if(!fitsEnvelope(before,box,obstacles,bounds)){high=candidate;continue;}
  if(box.height>bestHeight+.01){best=candidate;bestHeight=box.height;}
  if(box.height>=target-.25){attained=candidate;high=candidate;}
  else low=candidate;
 }
 return attained??best;
}
function snapshot(n){
 if(!originalStyles.has(n))originalStyles.set(n,{
  font:n.style.getPropertyValue('font-size'),priority:n.style.getPropertyPriority('font-size'),
  family:n.style.getPropertyValue('font-family'),familyPriority:n.style.getPropertyPriority('font-family'),
  weight:n.style.getPropertyValue('font-weight'),weightPriority:n.style.getPropertyPriority('font-weight'),
  variable:n.style.getPropertyValue('--pipetools-native-font-size'),variablePriority:n.style.getPropertyPriority('--pipetools-native-font-size')
 });
 return originalStyles.get(n);
}
function restore(n){
 const s=snapshot(n);
 for(const [key,value,priority] of [['font-size',s.font,s.priority],['--pipetools-native-font-size',s.variable,s.variablePriority],['font-family',s.family,s.familyPriority],['font-weight',s.weight,s.weightPriority]]){
  if(value)n.style.setProperty(key,value,priority);else n.style.removeProperty(key);
 }
}
function size(n,v){
 n.style.setProperty('font-size',v+'px','important');
 n.style.setProperty('--pipetools-native-font-size',v+'px');
}
function mode(panel){
 const control=panel?.querySelector('[data-native-dimension-size]');
 if(!control)return 'auto';
 if(!panelBindings.has(control)){
  panelBindings.add(control);
  try{const saved=localStorage.getItem(storageKey);if(modeValid(saved))control.value=saved;}catch{}
  control.addEventListener('change',()=>{
   try{localStorage.setItem(storageKey,control.value);}catch{}
   refreshNativeDimensionLayout(panel.querySelector('[data-pipespec-source-svg-host]'));
  });
 }
 return modeValid(control.value)?control.value:'auto';
}
function status(host,summary){
 const footer=host.closest('#source-svg-panel')?.querySelector('[data-source-svg-footer]');
 if(!footer)return;
 let note=footer.querySelector('.native-text-layout-status');
 if(!note){note=document.createElement('div');note.className='native-text-layout-status';note.setAttribute('role','status');footer.append(note);}
 note.textContent=summary.total?summary.limited?summary.limited+' / '+summary.total+' labels space-limited · zoom or Open for detail':summary.total+' dimension labels · '+(summary.mode==='original'?'original size':'preferred size fitted'):'';
}
export function refreshNativeDimensionLayout(host){
 const viewport=host?.querySelector('.source-svg-viewport');
 const svg=viewport?.querySelector('[data-dxf-symbol-svg]');
 if(!svg?.isConnected)return null;
 clearLabelSpread(svg);
 const panel=host.closest('#source-svg-panel'),choice=mode(panel);
 const labels=[...svg.querySelectorAll(sourceSelector)].filter(n=>getComputedStyle(n).display!=='none');
 const staticLabels=[...svg.querySelectorAll(staticSelector)].filter(n=>!labels.includes(n)&&getComputedStyle(n).display!=='none');
 const labelHeight=glyphScreenHeight;
 const fontFamily=typographyPreference(panel,'family',['source','ui','Arial','Verdana','Tahoma','monospace']);
 const fontWeight=typographyPreference(panel,'weight',['source','400','500','600','700']);
 [...labels,...staticLabels].forEach(restore);
 const saved=['transform','transition'].map(k=>[k,viewport.style.getPropertyValue(k),viewport.style.getPropertyPriority(k)]);
 viewport.style.setProperty('transition','none','important');
 viewport.style.setProperty('transform','none','important');
 const summary={mode:choice,total:labels.length,improved:0,limited:0,normalized:0,targetPx:null,beforeMin:null,afterMin:null,afterMax:null};
 try{
  if(!(rect(svg).width>1&&rect(svg).height>1))return null;
  const target=preferredDimensionTarget(panel??host,choice);
  summary.targetPx=Number.isFinite(target)&&target>0?target:null;
  reflowDrawingIdentity(svg,{choice,targetPx:summary.targetPx,fontFamily,fontWeight,labels});
  const bounds=rect(svg); // After title reflow; actual clipping boundary.
  const original=labels.map(n=>({n,r:rect(n),height:labelHeight(n),font:parseFloat(getComputedStyle(n).fontSize)}));
  const heights=original.map(x=>x.height).filter(x=>x>0);
  summary.beforeMin=heights.length?Math.min(...heights):null;
  // The smallest current text receives first access to spare space.
  const staticNodes=[...svg.querySelectorAll('text')].filter(n=>!labels.includes(n)&&getComputedStyle(n).display!=='none');
  const statics=staticNodes.map(rect);
  const staticHeights=staticNodes.map(glyphScreenHeight).filter(h=>h>0);
  summary.staticCount=staticNodes.length;summary.staticMin=staticHeights.length?Math.min(...staticHeights):null;
  const current=new Map(original.map(x=>[x.n,x.r]));
  const lines=visibleDrawingLines(svg);
  const auditedOriginal=[...original.map(({n,r})=>({n,r})),...staticLabels.map(n=>({n,r:rect(n)}))];
  const initialLineInk=auditedOriginal.reduce((sum,{r})=>sum+lines.reduce((n,l)=>n+lineInsideRect(l,r),0),0);
  // The shared budget prevents tiny per-segment allowances accumulating across a sheet.
  const guard=(before,after)=>lineClearance(before,after,lines,.5/Math.max(1,original.length+staticLabels.length));
  if(choice==='uniform'&&summary.targetPx){
   // Size in actual rendered CSS pixels, not source DXF coordinate units.
   // Preserve original CAD anchors and any label that cannot be safely adjusted.
   for(const {n,r,font,height} of original.sort((a,b)=>(a.height>=target?0:1)-(b.height>=target?0:1)||(a.height>=target?b.height-a.height:a.height-b.height))){
    if(!(height>0&&font>0))continue;
    const others=[...current].filter(([key])=>key!==n).map(([,value])=>value).concat(statics);
    if(fontFamily&&fontFamily!=='source')n.style.setProperty('font-family',fontFamily==='ui'?getComputedStyle(panel.querySelector('[data-native-dimension-size]')).fontFamily:fontFamily,'important');
    if(fontWeight&&fontWeight!=='source')n.style.setProperty('font-weight',fontWeight,'important');
    const best=fitOrientedFont(font,summary.targetPx,{rect:r,height},others,bounds,value=>{size(n,value);return {rect:rect(n),height:labelHeight(n)};},after=>guard(r,after));
    if(best!=null){
     size(n,best);
     if(Math.abs(labelHeight(n)-summary.targetPx)<=Math.abs(height-summary.targetPx)+.25&&(height>=summary.targetPx||labelHeight(n)>=height-.01)&&safeTypographyChange(r,rect(n),others,bounds)&&guard(r,rect(n))){
      current.set(n,rect(n));summary.normalized++;if(labelHeight(n)>height+.25)summary.improved++;
     }else restore(n);
    }else restore(n);
    // If the selected font family is wider than the source, retain the source face for this label and grow it safely instead of leaving it microscopic.
    if(height<target&&labelHeight(n)<=height+.01){
     restore(n);
     const fallback=fitOrientedFont(font,target,{rect:r,height},others,bounds,value=>{size(n,value);return {rect:rect(n),height:labelHeight(n)};},after=>guard(r,after));
     if(fallback!=null){size(n,fallback);if(labelHeight(n)>height+.25&&safeTypographyChange(r,rect(n),others,bounds)&&guard(r,rect(n))){current.set(n,rect(n));summary.improved++;summary.sourceFontFallback=(summary.sourceFontFallback??0)+1;}else restore(n);}
     else restore(n);
    }
   }
  }
  for(const {n,r,font,height} of original.sort((a,b)=>a.height-b.height)){
   if(choice==='uniform')continue;
   if(!summary.targetPx||!(height>0&&font>0)||height>=target)continue;
   const others=[...current].filter(([key])=>key!==n).map(([,value])=>value).concat(statics);
   const fitted=fitOrientedFont(font,target,{rect:r,height},others,bounds,value=>{size(n,value);return {rect:rect(n),height:labelHeight(n)};},after=>guard(r,after));
   if(fitted!=null&&fitted>font){
    size(n,fitted);
    if(labelHeight(n)>height&&safeTypographyChange(r,rect(n),others,bounds)&&guard(r,rect(n))){current.set(n,rect(n));summary.improved++;}
    else restore(n);
   }
   else restore(n);
  }
  // Preserve static source text identity and geometry. Fit tagged CAD labels only,
  // after engineering values receive space priority; untagged titles remain untouched.
  const staticCurrent=new Map(staticNodes.map(n=>[n,rect(n)]));
  if(summary.targetPx&&choice==='uniform')for(const n of staticLabels){
   const r=rect(n),height=labelHeight(n),font=parseFloat(getComputedStyle(n).fontSize);
   if(!(height>0&&font>0))continue;
   const others=[...current.values(),...[...staticCurrent].filter(([key])=>key!==n).map(([,value])=>value)];
   if(fontFamily&&fontFamily!=='source')n.style.setProperty('font-family',fontFamily==='ui'?getComputedStyle(panel.querySelector('[data-native-dimension-size]')).fontFamily:fontFamily,'important');
   if(fontWeight&&fontWeight!=='source')n.style.setProperty('font-weight',fontWeight,'important');
   const best=fitOrientedFont(font,target,{rect:r,height},others,bounds,value=>{size(n,value);return {rect:rect(n),height:labelHeight(n)};},after=>guard(r,after));
   if(best!=null){size(n,best);if(Math.abs(labelHeight(n)-target)<=Math.abs(height-target)+.25&&(height>=target||labelHeight(n)>=height-.01)&&safeTypographyChange(r,rect(n),others,bounds)&&guard(r,rect(n))){staticCurrent.set(n,rect(n));continue;}}
   restore(n);
  }
  const staticFinal=staticNodes.map(labelHeight).filter(h=>h>0);
  summary.staticAfterMin=staticFinal.length?Math.min(...staticFinal):null;
  summary.lineSegments=lines.length;summary.beforeLineInk=initialLineInk;
  summary.afterLineInk=auditedOriginal.map(({n})=>rect(n)).reduce((sum,r)=>sum+lines.reduce((q,l)=>q+lineInsideRect(l,r),0),0);
  summary.newLineInk=auditedOriginal.reduce((sum,{n,r})=>{const after=rect(n);return sum+lines.reduce((q,line)=>q+Math.max(0,lineInsideRect(line,after)-lineInsideRect(line,r)),0);},0);
  const final=labels.map(labelHeight).filter(x=>x>0);
  summary.afterMin=final.length?Math.min(...final):null;
  summary.afterMax=final.length?Math.max(...final):null;
  summary.under10=final.filter(h=>h<10-.01).length;summary.under12=final.filter(h=>h<12-.01).length;
  summary.limited=summary.targetPx?final.filter(h=>choice==='uniform'?Math.abs(h-target)>1:h+0.5<target).length:0;
  svg.dataset.nativeTextLayout=JSON.stringify(summary);
  status(host,summary);
  // Use readable HTML values for constrained labels without changing CAD anchors.
  publishDimensionReader(host,sourceDrawingLabels(svg),summary,labelHeight);
  if(choice!=='original'&&labelSpreadEnabled(panel,refreshNativeDimensionLayout))summary.presentationCallouts=spreadNativeLabels(svg,labels,target,labelHeight,lines,lineInsideRect);
  svg.dataset.nativeTextLayout=JSON.stringify(summary);
  return summary;
 }finally{
  for(const [key,value,priority] of saved){if(value)viewport.style.setProperty(key,value,priority);else viewport.style.removeProperty(key);}
 }
}

function publishDimensionReader(host,labels,summary,heightOf){
 const reader=host.closest('#source-svg-panel')?.querySelector('[data-mobile-dimension-reader]');
 if(!reader)return;
 const target=summary.targetPx;
 const preference=dimensionReaderPreference(host.closest('#source-svg-panel'),reader);
 const readerUnder12=labels.filter(n=>heightOf(n)>0&&heightOf(n)<11.99).length;
 const signature=JSON.stringify(labels.map(n=>[n.textContent,n.getAttribute('data-pipetools-slot'),n.getAttribute('data-section-fact'),n.parentElement?.getAttribute('data-source-sheet-fact'),n.parentElement?.getAttribute('data-reference-fact-path'),Boolean(target&&heightOf(n)<target-1),Math.round(heightOf(n)*10)/10]));
 if(reader.dataset.readerSignature===signature)return;
 reader.dataset.readerSignature=signature;
 reader.replaceChildren();
 const doc=reader.ownerDocument;
 const title=doc.createElement('summary');
 title.textContent='Drawing dimensions ('+labels.length+')'+(readerUnder12?' · '+readerUnder12+' below 12 px':summary.limited?' · '+summary.limited+' space-limited':'');
 reader.append(title);
 // Constrained labels first. Search does not alter their mounted DOM indices.
 const entries=labels.map((n,index)=>({index,height:heightOf(n),value:n.textContent.trim(),path:n.getAttribute('data-pipetools-fact-path')||n.closest('[data-reference-fact-path]')?.getAttribute('data-reference-fact-path')||n.closest('[data-source-sheet-fact]')?.getAttribute('data-source-sheet-fact')||n.getAttribute('data-section-fact'),name:n.getAttribute('data-pipetools-slot')||n.getAttribute('data-section-fact')||n.parentElement?.getAttribute('data-source-sheet-fact')||n.parentElement?.getAttribute('data-reference-fact-path')||'Dimension',limited:heightOf(n)<12||(target&&heightOf(n)<target-1)})).filter(e=>e.value).sort((a,b)=>a.height-b.height||a.index-b.index);
 bindDimensionReaderSearch(reader,entries);
 reader.hidden=!labels.length;
 if(!reader.dataset.initialReadabilityOpen){reader.open=readerShouldOpen(preference,readerUnder12,typeof window!=='undefined'&&window.matchMedia('(max-width:768px)').matches);reader.dataset.initialReadabilityOpen='true';}
}

export function readerShouldOpen(preference,under12,mobile){return preference==='open'||(preference==='auto'&&mobile&&under12>0);}
const readerKey='pipetools.dimensionReader.v1';
const readerBindings=new WeakSet();
function dimensionReaderPreference(panel,reader){
 const c=panel?.querySelector('[data-dimension-reader-mode]');if(!c)return 'auto';
 if(!readerBindings.has(c)){readerBindings.add(c);try{const v=localStorage.getItem(readerKey);if(['auto','open','closed'].includes(v))c.value=v;}catch{}
 c.addEventListener('change',()=>{try{localStorage.setItem(readerKey,c.value);}catch{}const host=panel.querySelector('[data-pipespec-source-svg-host]');const active=panel.querySelector('[data-mobile-dimension-reader]');if(active){delete active.dataset.initialReadabilityOpen;delete active.dataset.readerSignature;}refreshNativeDimensionLayout(host);});}
 return c.value;
}
