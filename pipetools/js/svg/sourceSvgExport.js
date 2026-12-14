export function downloadOffsetsJson(text) {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof Blob === 'undefined') return;
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'dxf-symbol-offsets.json' });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

// A detached drawing must not depend on PipeTools workspace CSS. Freeze presentation
// on actual source graphics without changing coordinates, IDs, or source fact attributes.
const graphics='g,a,svg,use,image,path,line,rect,circle,ellipse,polygon,polyline,text,tspan,textPath';
const paint=['display','visibility','opacity','fill','fill-opacity','fill-rule','stroke','stroke-width','stroke-opacity','stroke-linecap','stroke-linejoin','stroke-dasharray','stroke-dashoffset','stroke-miterlimit','vector-effect','paint-order','clip-path','mask','filter','marker-start','marker-mid','marker-end'];
const typography=['font-family','font-size','font-weight','font-style','letter-spacing','word-spacing','text-anchor','dominant-baseline','alignment-baseline'];
function portableValue(svg,value){
 if(!value.includes('url('))return value;
 let valid=true;
 const result=value.replace(/url\(\s*["']?([^"')]+)["']?\s*\)/g,(_,ref)=>{
  try{
   const doc=svg.ownerDocument;
   const resolved=new URL(ref,doc.baseURI);
   const documentUrl=new URL(doc.URL);
   const fragment=resolved.hash.slice(1);
   resolved.hash='';documentUrl.hash='';
   if(fragment&&(ref.startsWith('#')||resolved.href===documentUrl.href)&&svg.getElementById(fragment))return 'url("#'+fragment+'")';
  }catch{}
  valid=false;return _;
 });
 return valid?result:null;
}
export function serializeSelectedSvg(svg){
 if(!svg||typeof XMLSerializer==='undefined')return '';
 const clone=svg.cloneNode(true);clone.setAttribute('xmlns','http://www.w3.org/2000/svg');clone.style.removeProperty('transform');
 const source=svg.querySelectorAll(graphics),target=clone.querySelectorAll(graphics);
 const view=svg.ownerDocument.defaultView;
 for(let i=0;i<source.length;i++){
  const style=view?.getComputedStyle(source[i]);if(!style)continue;
  const keys=source[i].matches('text,tspan,textPath')?[...paint,...typography]:paint;
  for(const key of keys){
   const value=portableValue(svg,style.getPropertyValue(key));
   if(value)target[i].style.setProperty(key,value,'important');
  }
 }
 return new XMLSerializer().serializeToString(clone);
}

// Use one document for popup and inline fallback; no duplicate SVG definition IDs
// in the application DOM and no competing preview-only color rules.
export function selectedSvgPreviewDocument(svg){
 const content=serializeSelectedSvg(svg);if(!content)return '';
 return '<!doctype html><html><head><meta charset="utf-8"><title>PipeSpec SVG Preview</title><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}body{background:#f8fafc;display:grid;place-items:center}svg{width:100%;height:100%;max-width:100%;max-height:100%;transform:none!important;display:block}</style></head><body>'+content+'</body></html>';
}

// Export the actual mounted source drawing (including selected identity), not a screenshot.
export function downloadSelectedSvg(svg){
 const payload=serializeSelectedSvg(svg);if(!payload)return false;
 const url=URL.createObjectURL(new Blob([payload],{type:'image/svg+xml;charset=utf-8'}));
 const id=(svg.dataset.selectedRowId||'source-drawing').replace(/[^a-z0-9._-]/gi,'_');
 const a=Object.assign(document.createElement('a'),{href:url,download:id+'.svg'});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);return true;
}
