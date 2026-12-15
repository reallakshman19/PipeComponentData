import {reflowDrawingIdentity} from './drawingIdentityTypography.js';
import {clearLabelSpread,labelSpreadEnabled,spreadNativeLabels} from './nativeLabelSpread.js';
import {visibleDrawingLines,lineClearance,lineInsideRect} from './dimensionLineClearance.js';
import {fitSharedDimensionFont,renderedFontPx} from './sharedDimensionTypography.js';
// Adapt the existing source text only. Source coordinates, paths and CAD geometry are immutable.
// Measurements are made with the view transform suspended, so manual pan/zoom remains independent.
const sourceSelector='text[data-pipetools-source-backed="true"]';
const staticSelector='text[data-pipetools-native-static-label="true"]';
const originalStyles=new WeakMap();
const panelBindings=new WeakSet();
const storageKey='pipetools.nativeDimensionSize.v1';
const typographyKeys={family:'pipetools.nativeDimensionFamily.v1',weight:'pipetools.nativeDimensionWeight.v1'};
const boundTypographyControls=new WeakSet();
const typographyModes=new WeakMap();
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
 const boost=control&&allowed.includes(control.value)?Number(control.value):0;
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
 if(!control)return 'uniform';
 if(!panelBindings.has(control)){
  panelBindings.add(control);
  try{const saved=localStorage.getItem(storageKey);if(modeValid(saved))control.value=saved;}catch{}
  control.addEventListener('change',()=>{
   try{localStorage.setItem(storageKey,control.value);}catch{}
   refreshNativeDimensionLayout(panel.querySelector('[data-pipespec-source-svg-host]'));
  });
 }
 return modeValid(control.value)?control.value:'uniform';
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
 if(panel&&choice==='uniform'&&typographyModes.get(panel)!=='uniform')for(const key of ['family','weight']){
  const c=panel.querySelector('[data-native-dimension-'+key+']');if(!c)continue;
  // Re-entering Uniform restores an explicit saved choice, or the default selected in the UI.
  let v=c.querySelector('option[selected]')?.value??'source';
  try{const saved=localStorage.getItem(typographyKeys[key]);if(saved&&[...c.options].some(o=>o.value===saved))v=saved;}catch{}
  c.value=v;
 }
 if(panel)typographyModes.set(panel,choice);
 const fontFamily=typographyPreference(panel,'family',['source','ui','Arial','Verdana','Tahoma','monospace']);
 const fontWeight=typographyPreference(panel,'weight',['source','400','500','600','700']);
 if(choice!=='uniform')for(const key of ['family','weight']){const control=panel?.querySelector('[data-native-dimension-'+key+']');if(control)control.value='source';}
 const boostControl=panel?.querySelector('[data-native-dimension-boost]');if(boostControl)boostControl.disabled=!['auto','uniform'].includes(choice);
 const spreadControl=panel?.querySelector('[data-label-spread-mode]');if(spreadControl)spreadControl.disabled=choice==='original';
 const spreadEnabled=labelSpreadEnabled(panel,refreshNativeDimensionLayout);
 [...labels,...staticLabels].forEach(restore);
 const saved=['transform','transition'].map(k=>[k,viewport.style.getPropertyValue(k),viewport.style.getPropertyPriority(k)]);
 viewport.style.setProperty('transition','none','important');
 viewport.style.setProperty('transform','none','important');
 const summary={mode:choice,total:labels.length,improved:0,limited:0,normalized:0,targetPx:null,beforeMin:null,afterMin:null,afterMax:null};
 try{
  if(!(rect(svg).width>1&&rect(svg).height>1))return null;
  const target=preferredDimensionTarget(panel??host,choice);
  summary.targetPx=Number.isFinite(target)&&target>0?target:null;
  const identity=svg.querySelector('[data-selected-drawing-identity]');
  const reference=labels.find(n=>n.getAttribute('data-pipetools-fact-path')===identity?.dataset.primaryDimensionPath)??labels[0]??staticLabels[0];
  const sourceStyle=reference&&getComputedStyle(reference);
  const uiStyle=getComputedStyle(panel?.querySelector('[data-native-dimension-size]')??host);
  // Source choice means the same source face for the entire drawing, not a mixture of individual faces.
  const family=choice==='uniform'&&fontFamily&&fontFamily!=='source'?(fontFamily==='ui'?uiStyle.fontFamily:fontFamily):sourceStyle?.fontFamily??uiStyle.fontFamily;
  const weight=choice==='uniform'&&fontWeight&&fontWeight!=='source'?fontWeight:sourceStyle?.fontWeight??uiStyle.fontWeight;
  reflowDrawingIdentity(svg,{choice,targetPx:summary.targetPx,fontFamily:family,fontWeight:weight,labels});
  const bounds=rect(svg); // After title reflow; actual clipping boundary.
  const original=labels.map(n=>({n,r:rect(n),height:labelHeight(n),font:parseFloat(getComputedStyle(n).fontSize)}));
  const heights=original.map(x=>x.height).filter(x=>x>0);
  summary.beforeMin=heights.length?Math.min(...heights):null;
  // The smallest current text receives first access to spare space.
  const staticNodes=[...svg.querySelectorAll('text')].filter(n=>!labels.includes(n)&&getComputedStyle(n).display!=='none');
  const staticHeights=staticNodes.map(glyphScreenHeight).filter(h=>h>0);
  summary.staticCount=staticNodes.length;summary.staticMin=staticHeights.length?Math.min(...staticHeights):null;
  const lines=visibleDrawingLines(svg);
  const auditedOriginal=[...original.map(({n,r})=>({n,r})),...staticLabels.map(n=>({n,r:rect(n)}))];
  const initialLineInk=auditedOriginal.reduce((sum,{r})=>sum+lines.reduce((n,l)=>n+lineInsideRect(l,r),0),0);
  const managed=[...labels,...staticLabels];
  if(choice!=='original'&&summary.targetPx){
   const result=fitSharedDimensionFont({nodes:managed,target:summary.targetPx,family,weight,bounds,
    obstacles:staticNodes.filter(n=>!staticLabels.includes(n)).map(rect),lines,rect,overlapArea,outsideArea,lineClearance,size,restore});
   summary.commonFontPx=result.sizePx;
   summary.normalized=result.sizePx==null?0:result.count;
   summary.commonSizeLimited=result.sizePx==null||result.sizePx+0.25<target;
   if(result.sizePx==null)summary.typographyWarning='Common size could not fit source anchors; original typography retained. Use Read/Locate or Original.';
   summary.improved=original.filter(({n,height})=>labelHeight(n)>height+.25).length;
  }
  const effective=managed.map(renderedFontPx).filter(x=>x>0);
  summary.fontMinPx=effective.length?Math.min(...effective):null;
  summary.fontMaxPx=effective.length?Math.max(...effective):null;
  const staticFinal=staticNodes.map(labelHeight).filter(h=>h>0);
  summary.staticAfterMin=staticFinal.length?Math.min(...staticFinal):null;
  summary.lineSegments=lines.length;summary.beforeLineInk=initialLineInk;
  summary.afterLineInk=auditedOriginal.map(({n})=>rect(n)).reduce((sum,r)=>sum+lines.reduce((q,l)=>q+lineInsideRect(l,r),0),0);
  summary.newLineInk=auditedOriginal.reduce((sum,{n,r})=>{const after=rect(n);return sum+lines.reduce((q,line)=>q+Math.max(0,lineInsideRect(line,after)-lineInsideRect(line,r)),0);},0);
  const final=labels.map(labelHeight).filter(x=>x>0);
  summary.afterMin=final.length?Math.min(...final):null;
  summary.afterMax=final.length?Math.max(...final):null;
  summary.under10=final.filter(h=>h<10-.01).length;summary.under12=final.filter(h=>h<12-.01).length;
  summary.limited=summary.targetPx&&summary.commonSizeLimited?managed.length:0;
  svg.dataset.nativeTextLayout=JSON.stringify(summary);
  if(choice!=='original'&&summary.commonFontPx!=null&&spreadEnabled)summary.presentationCallouts=spreadNativeLabels(svg,labels,target,labelHeight,lines,lineInsideRect);
  svg.dataset.nativeTextLayout=JSON.stringify(summary);
  return summary;
 }finally{
  for(const [key,value,priority] of saved){if(value)viewport.style.setProperty(key,value,priority);else viewport.style.removeProperty(key);}
 }
}

