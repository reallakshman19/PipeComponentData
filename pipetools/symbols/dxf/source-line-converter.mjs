// Original Pipedata drawings in this import batch are model-space LINE entities.
// Retain actual coordinates; omit only old dimension scaffolds/placeholders and non-plot viewports.
export function parseSourceLines(text){
 const ls=text.split(/\r?\n/);let section='',entity=null,lines=[],ignored={};
 const flush=()=>{if(!entity||section!=='ENTITIES')return;
  if(entity.type==='LINE'){
   if(entity['67']==='1'){ignored.paperSpace=(ignored.paperSpace||0)+1;return;}
   const coords=[10,20,11,21].map(k=>Number(entity[k]));
   if(!coords.every(Number.isFinite))throw Error('Non-finite LINE coordinate');
   lines.push({coords,color:Number(entity[62]||256),layer:entity[8],handle:entity[5]});
  }else if(!['SECTION','ENDSEC'].includes(entity.type))ignored[entity.type]=(ignored[entity.type]||0)+1;
 };
 for(let i=0;i+1<ls.length;i+=2){const k=ls[i].trim(),v=ls[i+1].trim();if(k==='0'){flush();if(v==='SECTION')section=ls[i+3]?.trim();entity={type:v};}else if(entity)entity[k]=v;}
 flush();return {lines,ignored};
}
const n=x=>Number(x.toFixed(5));
const inside=(p,b)=>p[0]>=b[0]&&p[0]<=b[2]&&p[1]>=b[1]&&p[1]<=b[3];
export function convertSourceDrawing(text,spec){
 const {lines,ignored}=parseSourceLines(text);
 if(Object.keys(ignored).some(k=>!['VIEWPORT','paperSpace',...(spec.ignoreEntityTypes||[])].includes(k)))throw Error('Unsupported source entity: '+JSON.stringify(ignored));
 const body=lines.filter(l=>[7,4].includes(l.color));
 if(!body.length)throw Error('No source body lines');
 const dims=(spec.dimensions||[]).map(d=>{
  const scaffold=lines.filter(l=>l.color===3&&inside(l.coords.slice(0,2),d.region)&&inside(l.coords.slice(2),d.region));
  if(!scaffold.length)throw Error(spec.code+' missing dimension scaffold '+d.label);
  return {...d,scaffold};
 });
 const visible=[...body,...dims.flatMap(d=>d.scaffold)];
 const x=visible.flatMap(l=>[l.coords[0],l.coords[2]]),y=visible.flatMap(l=>[-l.coords[1],-l.coords[3]]);
 const minX=Math.min(...x),maxX=Math.max(...x),minY=Math.min(...y),maxY=Math.max(...y);
 const scale=Math.max(maxX-minX,maxY-minY),pad=scale*.11,font=Math.max(12,scale*.035);
 const attrs=l=>{const [a,b,c,d]=l.coords;return 'x1="'+n(a)+'" y1="'+n(-b)+'" x2="'+n(c)+'" y2="'+n(-d)+'"';};
 const line=l=>'<line '+attrs(l)+' stroke="'+(l.color===7?'#172535':l.color===4?'#8baab8':'#166534')+'" stroke-width="'+(l.color===4?'0.65':'1.25')+'" vector-effect="non-scaling-stroke" fill="none"/>';
 const slots={};
 for(const d of dims){const [ax,ay]=d.anchor;slots[d.label]={semanticLabel:d.label,displayLabel:d.label,labelText:[d.label],preferredValueKeys:[d.path],strictValueKeys:true,displayPrefix:d.prefix||'',format:'mm',suppressOverlayLabels:[d.label],target:{targetBox:[ax-font*3,-ay-font,ax+font*3,-ay+font],valueAnchor:{x:ax,y:-ay,textAnchor:d.align||'middle',dominantBaseline:'central',fontSize:Math.round(font)},geometryBox:[d.region[0],-d.region[3],d.region[2],-d.region[1]],hideGeometryWhenMissing:true}};
 }
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[minX-pad,minY-pad,maxX-minX+2*pad,maxY-minY+2*pad].map(n).join(' ')+'" preserveAspectRatio="xMidYMid meet" data-original-dxf="'+spec.code+'"><g data-source-body="true">'+body.map(line).join('\n')+'</g>'+dims.map(d=>'<g data-native-scaffold="'+d.label+'">'+d.scaffold.map(line).join('\n')+'</g>').join('')+'</svg>\n';
 const binding={version:'PipeToolsSvgSlotBinding.v2',sourceCode:spec.code,strategy:'populate-native-svg-text',coordinateSpace:'source-svg-viewBox',confidenceThreshold:.85,description:'Original DXF coordinate bindings; unverified facts remain in specification panel.',slots};
 return {svg,binding,bodyCount:body.length,sourceCount:lines.length,dimensions:dims.map(d=>({label:d.label,path:d.path,lines:d.scaffold.length})),ignored};
}
