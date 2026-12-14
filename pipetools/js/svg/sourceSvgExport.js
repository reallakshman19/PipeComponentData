export function downloadOffsetsJson(text) {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof Blob === 'undefined') return;
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'dxf-symbol-offsets.json' });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

// Preserve computed typography and presentation of actual mounted source labels.
export function serializeSelectedSvg(svg){
 if(!svg||typeof XMLSerializer==='undefined')return '';
 const clone=svg.cloneNode(true);clone.setAttribute('xmlns','http://www.w3.org/2000/svg');clone.style.removeProperty('transform');
 const source=svg.querySelectorAll('text,tspan'),target=clone.querySelectorAll('text,tspan');
 const view=svg.ownerDocument.defaultView;
 for(let i=0;i<source.length;i++){
  const style=view?.getComputedStyle(source[i]);if(!style)continue;
  for(const key of ['font-family','font-size','font-weight','font-style','fill','opacity','visibility']){const value=style.getPropertyValue(key);if(value&&!value.includes('url('))target[i].style.setProperty(key,value,'important');}
 }
 return new XMLSerializer().serializeToString(clone);
}

// Export the actual mounted source drawing (including selected identity), not a screenshot.
export function downloadSelectedSvg(svg){
 const payload=serializeSelectedSvg(svg);if(!payload)return false;
 const url=URL.createObjectURL(new Blob([payload],{type:'image/svg+xml;charset=utf-8'}));
 const id=(svg.dataset.selectedRowId||'source-drawing').replace(/[^a-z0-9._-]/gi,'_');
 const a=Object.assign(document.createElement('a'),{href:url,download:id+'.svg'});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);return true;
}
