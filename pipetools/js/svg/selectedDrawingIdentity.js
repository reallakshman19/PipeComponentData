// Exact catalog identity, not inferred physical geometry. Shared by the loading title and the mounted SVG.
import { componentIdentityFacts } from '../componentSpecFacts.js';
import { primaryWeightFact, primaryDimensionFact, formatFact } from '../dimensionDisplay.js';
import { propertyTitle } from '../engineeringProperty.js';
import { reflowDrawingIdentity } from './drawingIdentityTypography.js';
import { catalogFamily, catalogSubtype, catalogEnd, catalogSchedule, catalogRating } from '../catalogIdentity.js';

export function selectedDrawingIdentity(row={}) {
 const facts=new Map(componentIdentityFacts(row).map(f=>[f.path,String(f.value)]));
 const get=k=>facts.get(k);
 const fmt=v=>String(v??'').replace(/_/g,' ').trim();
 const add=(a,label,value)=>{if(value!=null&&String(value).trim()!=='')a.push(label+' '+fmt(value));};
 const name=[catalogFamily(row),catalogSubtype(row)].filter(Boolean).filter((v,i,a)=>i===0||v!==a[0]).map(fmt).join(' / ');
 const size=[], options=[];
 if(get('inletNps')&&get('outletNps')){
  add(size,'Inlet NPS',get('inletNps'));add(size,'Class',get('inletClassRating'));
  add(size,'Outlet NPS',get('outletNps'));add(size,'Class',get('outletClassRating'));
 }else{
  if(get('largeNps')&&get('smallNps')){add(size,'Large NPS',get('largeNps'));add(size,'Small NPS',get('smallNps'));}
  else add(size,row.sourceSeries==='API6B'?'API nominal':row.sourceSeries?'Source NB':'NPS',get('nps'));
  add(size,'DN',get('dn'));add(size,'Branch NPS',get('branchNps'));add(options,'Class',get('classRating'));
 }
 const rating=catalogRating(row);
 add(options,'Rating',rating);
 if(get('largeSchedule')||get('smallSchedule')){
  add(options,'Large SCH',get('largeSchedule'));add(options,'Small SCH',get('smallSchedule'));
 }else add(options,'SCH',catalogSchedule(row));
 add(options,'End',catalogEnd(row));add(options,'Facing',get('facing'));
 if(row.sourceDesignation&&row.sourceDesignation!==rating&&row.sourceDesignation!==get('standard'))add(options,'Source',row.sourceDesignation);
 add(options,'Standard',get('standard'));add(options,'Attachment',get('attachmentRule'));
 return {rowId:String(row.id??''),name, size, options, status:row.dataStatus??null};
}

export function selectedDrawingTitle(row){
 const i=selectedDrawingIdentity(row);
 return [i.name,...i.size,...i.options].filter(Boolean).join(' · ');
}

// The same selected construction drives the table and the SVG. Never turn kg/m into kg.
export function selectedDrawingWeight(row={}){
 const fact=primaryWeightFact(row);
 if(!fact?.available||fact.applicability==='ALTERNATIVE'||!['kg','kg/m','lb','lb/ft'].includes(fact.unit)||!['number','string'].includes(typeof fact.rawValue)||!Number.isFinite(Number(fact.rawValue))||Number(fact.rawValue)<0)return {text:'Weight: Unavailable',path:null};
 const label=fact.label==='Water-filled weight / m'?fact.label:fact.unit==='kg/m'||fact.unit==='lb/ft'?'Weight / length':'Weight';
 return {text:label+': '+formatFact(fact),path:fact.path,rawValue:fact.rawValue,unit:fact.unit,source:propertyTitle(fact)};
}
export function drawingIdentityMetadata(row,mode){
 const i=selectedDrawingIdentity(row),weight=selectedDrawingWeight(row);
 return {rowId:i.rowId,sourceMode:String(mode??''),sourceStatus:String(i.status??''),primaryDimensionPath:primaryDimensionFact(row)?.path??'',identityLines:JSON.stringify([i.name,i.size.join(' · '),i.options.join(' · ')].filter(Boolean).map(text=>({text})).concat([{...weight,weight:true}]))};
}
// Title strip is native SVG content and survives export. All CAD paths/anchors are untouched.
export function attachSelectedDrawingIdentity(svg,row,mode){
 if(!svg)return false;
 const identity=drawingIdentityMetadata(row,mode);
 const raw=svg.getAttribute('viewBox')?.trim().split(/[ ,]+/).map(Number);
 if(raw?.length!==4||!raw.every(Number.isFinite)||raw[2]<=0||raw[3]<=0)return false;
 svg.querySelector('[data-selected-drawing-identity]')?.remove();
 svg.dataset.selectedDrawingOriginalViewBox=svg.dataset.selectedDrawingOriginalViewBox??raw.join(' ');
 svg.dataset.selectedRowId=identity.rowId;
 const g=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg','g');
 g.dataset.selectedDrawingIdentity='true';Object.assign(g.dataset,identity);
 g.setAttribute('fill','#172b40');g.setAttribute('stroke','none');
 svg.append(g);
 reflowDrawingIdentity(svg);
 return true;
}
