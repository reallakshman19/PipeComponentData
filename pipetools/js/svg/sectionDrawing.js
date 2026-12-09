import {dimensionFacts,formatFact,valueFromPaths} from '../dimensionDisplay.js';
import {inspectPipeGeometry} from '../../../src/db/pipeGeometry.js';
import {draftingLine,dimensionSegment,draftingText,svgEscape} from './dimensionDrafting.js';

// One uniform drawing scale, independently selected to fit the paper. Never infer missing source dimensions.
const SHEET={width:420,height:310,cx:159,cy:149,outerRadius:92};
const pt=(x,y)=>({x,y});
const positive=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
function readFact(row,label){
 const fact=dimensionFacts(row).find(f=>f.label===label);
 if(!fact)return null;
 const raw=valueFromPaths(row,fact.path);
 if(raw==null||raw===''||typeof raw==='boolean'||!Number.isFinite(Number(raw)))return null;
 return {...fact,value:Number(raw)};
}
export function sectionDrawingModel(row={},sourceCode='Pipe1'){
 const od=readFact(row,'OD'),id=readFact(row,'ID'),wall=readFact(row,'Wall / Thk');
 const outer=positive(od?.value),inner=outer&&positive(id?.value)&&id.value<od.value;
 const pipe=sourceCode==='Pipe1';
 const thicknessValid=pipe&&inner&&positive(wall?.value)&&2*wall.value<od.value&&!inspectPipeGeometry(row).boreConflict;
 const radius=outer?SHEET.outerRadius:null;
 const boreRadius=inner?radius*id.value/od.value:null;
 const warnings=[];
 if(!outer)warnings.push('OD unavailable or invalid');
 else if(!inner)warnings.push('Bore unavailable or invalid');
 if(pipe&&positive(wall?.value)&&inner&&!thicknessValid)warnings.push('Source wall and bore are inconsistent');
 if(pipe&&!positive(wall?.value)&&inner)warnings.push('Wall thickness unavailable');
 if(!pipe&&!positive(wall?.value))warnings.push('Axial thickness unavailable');
 return {sourceCode,pipe,od,id,wall,outer,inner,thicknessValid,radius,boreRadius,warnings,sheet:{...SHEET}};
}
function dimensionLabel(fact,prefix,x,y,anchor='middle'){
 return draftingText(prefix+' '+formatFact(fact),x,y,{size:15,anchor,extra:`data-section-fact="${svgEscape(fact.label)}" data-pipetools-fact-path="${svgEscape(fact.path)}" data-pipetools-source-backed="true"`});
}
function diameter(model,fact,r,y,labelY,prefix){
 const {cx,cy}=model.sheet;
 const a=pt(cx-r,y),b=pt(cx+r,y),end=y+(y<cy?-5:5);
 return draftingLine(pt(a.x,cy),pt(a.x,end),{stroke:'#668477',width:.8})+
 draftingLine(pt(b.x,cy),pt(b.x,end),{stroke:'#668477',width:.8})+
 dimensionSegment(a,b,{extra:`data-section-dimension="${fact.label}"`})+dimensionLabel(fact,prefix,cx,labelY);
}
function wallDimension(model){
 const {cx,cy}=model.sheet;
 const dx=Math.cos(-Math.PI/6),dy=Math.sin(-Math.PI/6);
 const a=pt(cx+model.boreRadius*dx,cy+model.boreRadius*dy),b=pt(cx+model.radius*dx,cy+model.radius*dy);
 const shoulder=pt(b.x+dx*23,b.y+dy*23);
 return dimensionSegment(a,b,{extra:'data-section-dimension="Wall / Thk"'})+
 draftingLine(b,shoulder)+draftingLine(shoulder,pt(277,shoulder.y))+
 draftingLine(pt(277,shoulder.y),pt(399,shoulder.y))+
 dimensionLabel(model.wall,'t',280,shoulder.y-8,'start');
}
function makeSlot(fact,shown,reason,rawFact=null){
 if(!shown)return {slot:fact,status:'not-populated',reason,confidence:0,sourceFactAvailable:!!rawFact,expectedFactPath:rawFact?.path||'',reasonCode:rawFact?'GEOMETRY_INCONSISTENT':'SOURCE_UNAVAILABLE',suppressedOverlayLabels:[]};
 return {slot:shown.label,status:'populated',confidence:1,reason:'Dimension endpoints derived from source OD/ID',factLabel:shown.label,factPath:shown.path,displayValue:formatFact(shown),targetTextAfter:formatFact(shown),suppressedOverlayLabels:[shown.label,shown.path]};
}
export function renderSectionDrawing(row,sourceCode){
 const m=sectionDrawingModel(row,sourceCode);
 const {cx,cy,width,height}=m.sheet;
 let content='';
 if(m.outer){
  const r=m.radius,ri=m.boreRadius;
  const fill=m.inner?'url(#section-hatch)':'none';
  content+=`<circle data-section-outer="true" cx="${cx}" cy="${cy}" r="${r}" stroke="#182b3a" stroke-width="1.8" fill="${fill}" vector-effect="non-scaling-stroke"/>`;
  if(m.inner)content+=`<circle data-section-inner="true" cx="${cx}" cy="${cy}" r="${ri}" stroke="#182b3a" stroke-width="1.8" fill="#fff" vector-effect="non-scaling-stroke"/>`;
  content+=draftingLine(pt(cx-r-11,cy),pt(cx+r+11,cy),{stroke:'#7795a6',width:.75,extra:'stroke-dasharray="7 4 1.5 4"'});
  content+=draftingLine(pt(cx,cy-r-8),pt(cx,cy+r+8),{stroke:'#7795a6',width:.75,extra:'stroke-dasharray="7 4 1.5 4"'});
  content+=diameter(m,m.od,r,36,25,'OD Ø');
  if(m.inner)content+=diameter(m,m.id,ri,263,286,'ID Ø');
  if(m.thicknessValid)content+=wallDimension(m);
  if(!m.pipe&&positive(m.wall?.value))content+=dimensionLabel(m.wall,'Axial t',275,110,'start');
  content+=draftingText(m.pipe?'PIPE SECTION':'GASKET PLAN',275,177,{anchor:'start',size:11,color:'#526579'});
  if(m.warnings.length)m.warnings.forEach((warning,i)=>{const words=warning.split(' ');let lines=[''];for(const word of words){if((lines.at(-1)+' '+word).trim().length>23)lines.push(word);else lines[lines.length-1]=(lines.at(-1)+' '+word).trim();}lines.forEach((line,j)=>{content+=draftingText(line,275,199+i*35+j*13,{anchor:'start',size:10,color:'#925416'});});});
 }else{
  content+=draftingText('Dimensioned geometry unavailable',width/2,137,{size:17});
  content+=draftingText('See selected DB record below.',width/2,162,{size:13,color:'#526579'});
 }
 const slots=[makeSlot('OD',m.outer?m.od:null,'Source OD unavailable or invalid',m.od),makeSlot('ID',m.inner?m.id:null,'Source bore unavailable or invalid',m.id)];
 if(m.pipe)slots.push(makeSlot('Wall / Thk',m.thicknessValid?m.wall:null,'Source wall unavailable or inconsistent with bore',m.wall));
 else slots.push(makeSlot('Axial thickness',m.outer&&positive(m.wall?.value)?m.wall:null,'Source axial thickness unavailable or invalid',m.wall));
 const populated=slots.filter(s=>s.status==='populated');
 const markup=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" data-engineering-section="${sourceCode}" role="img" aria-label="${m.pipe?'Source dimensioned pipe cross-section':'Source dimensioned flat gasket plan'}"><defs><pattern id="section-hatch" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="#eef3f5"/><path d="M-1 1L1 -1M0 7L7 0M6 8L8 6" stroke="#9eb4bf" stroke-width=".65"/></pattern></defs>${content}</svg>`;
 return {model:m,markup,slotPopulation:{sourceCode,slots,populatedLabels:populated.map(s=>s.slot),missingLabels:slots.filter(s=>s.status!=='populated').map(s=>s.slot),suppressedOverlayLabels:populated.flatMap(s=>s.suppressedOverlayLabels),populatedCount:populated.length,failedCount:slots.length-populated.length,confidenceThreshold:1}};
}
