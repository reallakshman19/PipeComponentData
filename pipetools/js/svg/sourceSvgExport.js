export function downloadOffsetsJson(text) {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof Blob === 'undefined') return;
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'dxf-symbol-offsets.json' });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

// Export the actual mounted source drawing (including selected identity), not a screenshot.
export function downloadSelectedSvg(svg){
 if(!svg||typeof XMLSerializer==='undefined')return false;
 const clone=svg.cloneNode(true);clone.setAttribute('xmlns','http://www.w3.org/2000/svg');clone.style.removeProperty('transform');
 const payload=new XMLSerializer().serializeToString(clone);
 const url=URL.createObjectURL(new Blob([payload],{type:'image/svg+xml;charset=utf-8'}));
 const id=(svg.dataset.selectedRowId||'source-drawing').replace(/[^a-z0-9._-]/gi,'_');
 const a=Object.assign(document.createElement('a'),{href:url,download:id+'.svg'});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);return true;
}
