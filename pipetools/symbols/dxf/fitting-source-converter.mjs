import { convertSourceDrawing } from './source-line-converter.mjs';

// Original plan-view circles belong to the component body.
export function sourceCircles(text) {
  const lines=text.split(/\r?\n/), out=[];
  let section='', entity=null;
  const flush=()=>{
    if(section!=='ENTITIES'||entity?.type!=='CIRCLE'||entity['67']==='1')return;
    const [cx,cy,r]=[10,20,40].map(k=>Number(entity[k]));
    if(![cx,cy,r].every(Number.isFinite)||r<=0)throw Error('Invalid original circle');
    out.push({cx,cy,r,color:Number(entity[62]||256)});
  };
  for(let i=0;i+1<lines.length;i+=2){
    const k=lines[i].trim(),v=lines[i+1].trim();
    if(k==='0'){flush();if(v==='SECTION')section=lines[i+3]?.trim();entity={type:v};}
    else if(entity)entity[k]=v;
  }
  flush();return out;
}
const n=x=>Number(x.toFixed(5));
function originalSheet(text,spec){
  const result=convertSourceDrawing(text,{...spec,ignoreEntityTypes:spec.includeCircle?['CIRCLE']:[]});
  if(!spec.includeCircle)return result;
  const circles=sourceCircles(text);
  if(!circles.length||circles.some(c=>![4,7].includes(c.color)))throw Error('Unexpected original circle color or count');
  const circleMarkup=circles.map(c=>'<circle cx="'+n(c.cx)+'" cy="'+n(-c.cy)+'" r="'+n(c.r)+'" stroke="'+(c.color===7?'#172535':'#8baab8')+'" stroke-width="1.25" vector-effect="non-scaling-stroke" fill="none"/>').join('');
  result.svg=result.svg.replace('</g>',circleMarkup+'</g>');
  return {...result,circleCount:circles.length};
}
export function convertFittingSource(spec, texts){
  if(texts.length!==spec.sources.length)throw Error('Source count mismatch');
  const sheets=texts.map(text=>originalSheet(text,{...spec,code:spec.code,dimensions:spec.dimensions||[]}));
  if(sheets.length===1)return sheets[0];
  if(!spec.referenceOnly)throw Error('Multiple original sheets require explicit reference semantics');
  const panels=sheets.map((s,i)=>{
    const box=s.svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
    const body=s.svg.match(/<g data-source-body="true">([\s\S]*?)<\/g>/)[1];
    return {box,body,source:spec.sources[i].split('/').at(-1)};
  });
  const width=Math.max(...panels.map(p=>p.box[2])), label=width*.045, gap=label*2;
  let y=0;
  const contents=panels.map(p=>{
    const [x0,y0,w,h]=p.box, dx=(width-w)/2-x0, dy=y+label*1.5-y0;
    const labelY=y+label;
    y+=h+label*1.5+gap;
    return '<text x="'+n(width/2)+'" y="'+n(labelY)+'" text-anchor="middle" font-size="'+n(label)+'" fill="#334155">'+p.source+' · original reference</text><g data-original-source="'+p.source+'" transform="translate('+n(dx)+' '+n(dy)+')">'+p.body+'</g>';
  }).join('');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+n(width)+' '+n(y)+'" preserveAspectRatio="xMidYMid meet" data-original-dxf="'+spec.code+'"><g data-source-body="true">'+contents+'</g></svg>\n';
  return {svg,binding:null,bodyCount:sheets.reduce((n,s)=>n+s.bodyCount,0),circleCount:0};
}
