// Length alternatives are source facts, not a selected nipple length or a measured drawing.
// Keep these values on an exportable reference sheet, without adding dimension arrows.
import {factFromPaths,formatFact} from '../dimensionDisplay.js';
import {svgEscape} from './dimensionDrafting.js';
const fields=[['Closed length','dimensions.closedLengthMm'],['Short length','dimensions.shortLengthMm'],['Long minimum','dimensions.minLongLengthMm'],['Long maximum','dimensions.maxLongLengthMm'],['Mass per metre','weights.weightKgPerM']];
export function nippleReferenceFacts(row,code){
 if(code!=='Fswa3'||row?.componentType!=='FITTING'||row.subtype!=='NIPPLE')return [];
 return fields.map(([label,path])=>({label,path,fact:factFromPaths(row,[path],{label})}));
}
export function addNippleReferencePanel(svg,row,code){
 return appendReferenceFactPanel(svg,row,nippleReferenceFacts(row,code),{heading:'Source length alternatives — none selected',note:'No installed length or total mass inferred',kind:'nipple'});
}
export function appendReferenceFactPanel(svg,row,facts,{heading,note,kind}){
 if(!facts.length)return;
 const box=svg.viewBox.baseVal;
 const {x,y,width:w,height:h}=box;
 const size=w/Math.max(30,heading.length*.64,note.length*.64),step=size*1.7,pad=size*.65,top=y+h+pad;
 const extra=step*(facts.length+3);
 const g=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg','g');
 g.setAttribute('data-'+kind+'-reference-panel','true');
 const txt=(value,xx,yy,attrs='')=>`<text x="${xx}" y="${yy}" font-family="Arial, sans-serif" font-size="${size}" fill="#172535" ${attrs}>${svgEscape(value)}</text>`;
 g.innerHTML=txt(heading,x+pad,top+size,'font-weight="600"')+
 facts.map(({label,path,fact},i)=>{
  const yy=top+step*(i+2);
  const value=fact?.basis==='SOURCE_VALUE'&&Number.isFinite(fact.rawValue)&&fact.rawValue>0?formatFact(fact):'Unavailable';
  return `<g data-reference-fact-path="${svgEscape(path)}"><title>${svgEscape(fact?.source??row.source)} · CSV row ${svgEscape(fact?.sourceRowNumber??row.sourceRowNumber)} · ${svgEscape(fact?.sourceColumn)} · ${svgEscape(fact?.sourceColumnNumber??'')}</title>${txt(label,x+pad,yy)}${txt(value,x+w-pad,yy,'text-anchor="end" font-weight="600"')}</g>`;
 }).join('')+txt(note,x+pad,top+step*(facts.length+2));
 svg.append(g);
 svg.setAttribute('viewBox',[x,y,w,h+pad+extra].join(' '));
}
