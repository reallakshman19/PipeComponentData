// Exact catalog identity, not inferred physical geometry. Shared by the loading title and the mounted SVG.
import { componentIdentityFacts } from '../componentSpecFacts.js';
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

// Add a title strip in new sheet space; original CAD geometry and native anchors remain untouched.
// The strip travels with the SVG, including serialized/opened SVG, rather than being a floating HUD.
export function attachSelectedDrawingIdentity(svg,row,mode){
 if(!svg)return false;
 const i=selectedDrawingIdentity(row);
 const raw=svg.getAttribute('viewBox')?.trim().split(/[ ,]+/).map(Number);
 if(raw?.length!==4||!raw.every(Number.isFinite)||raw[2]<=0||raw[3]<=0)return false;
 svg.querySelector('[data-selected-drawing-identity]')?.remove();
 const original=svg.dataset.selectedDrawingOriginalViewBox;
 const [x,y,w,h]=original?original.split(' ').map(Number):raw;
 const full=[i.name,i.size.join(' · '),i.options.join(' · ')].filter(Boolean);
 const base=Math.min(w/48,h/28,w/(Math.max(...full.map(s=>s.length),1)*0.68));
 const panel=svg.closest?.('#source-svg-panel');const control=panel?.querySelector('[data-native-dimension-boost]');
 const saved=(()=>{try{return localStorage.getItem('pipetools.nativeDimensionBoost.v1');}catch{return null;}})();
 const pt=Number(saved??control?.value??2);const screenScale=svg.clientWidth>0?Math.min(svg.clientWidth/w,(svg.clientHeight||svg.clientWidth*h/w)/h):null;
 const font=base+(screenScale&&Number.isFinite(pt)?Math.max(0,Math.min(4,pt))*4/3/screenScale:base*.25);
 const cap=Math.max(10,Math.floor((w/font-2)/.68));
 const lines=full.flatMap(line=>{const out=[];let chunk='';for(const word of line.split(' ')){if(chunk&&chunk.length+word.length+1>cap){out.push(chunk+' ');chunk=word;}else chunk+=(chunk?' ':'')+word;}if(chunk)out.push(chunk);return out;});
 const pad=font*.8, lineHeight=font*1.45, extra=pad*2+lines.length*lineHeight;
 const doc=svg.ownerDocument, ns='http://www.w3.org/2000/svg';
 const g=doc.createElementNS(ns,'g');
 g.setAttribute('data-selected-drawing-identity','true');
 g.setAttribute('data-row-id',i.rowId);
 g.setAttribute('data-source-mode',String(mode??''));g.setAttribute('data-source-status',String(i.status??''));
 g.setAttribute('font-family','system-ui, sans-serif');
 g.setAttribute('font-size',String(font));
 g.setAttribute('fill','#172b40');
 for(const [n,line] of lines.entries()){
  const t=doc.createElementNS(ns,'text');
  t.setAttribute('x',String(x+pad));t.setAttribute('y',String(y-extra+pad+font+n*lineHeight));
  t.setAttribute('font-size',String(font));t.setAttribute('stroke','none');
  if(n===0)t.setAttribute('font-weight','600');
  t.textContent=line;g.append(t);
 }
 svg.dataset.selectedDrawingOriginalViewBox=[x,y,w,h].join(' ');
 svg.dataset.selectedRowId=i.rowId;
 svg.setAttribute('viewBox',[x,y-extra,w,h+extra].join(' '));
 svg.append(g);
 // Exact SVG text measurement, not an estimated character count. Keep the entire identity inside its own strip.
 if(svg.isConnected){const measured=g.getBBox();
 if(measured.width>w-pad*2){const ratio=(w-pad*2)/measured.width;for(const t of g.querySelectorAll('text'))t.setAttribute('font-size',String(font*ratio));}}
 return true;
}
