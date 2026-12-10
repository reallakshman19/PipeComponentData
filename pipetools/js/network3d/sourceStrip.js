// Preserve the real source selector across asynchronous catalogue/worker redraws.
// Never replace a focused/native select while its input/change event is in flight.
export function renderSourceStrip(host,html){
 const doc=host.ownerDocument,template=doc.createElement('template');template.innerHTML=html;
 const fresh=template.content.querySelector('#n3d-source'),current=host.querySelector('#n3d-source');
 const row=current?.closest('.segment-row'),newRow=fresh?.closest('.segment-row'),label=current?.closest('label'),newLabel=fresh?.closest('label');
 if(!row||!newRow||!label||!newLabel||label.parentNode!==row||newLabel.parentNode!==newRow||row.firstElementChild!==label||newRow.firstElementChild!==newLabel||current.options.length!==fresh.options.length||[...current.options].some((o,i)=>o.value!==fresh.options[i].value)){
  host.replaceChildren(template.content);const control=host.querySelector('#n3d-source');if(control)control.dataset.renderedSource=control.value;return;
 }
 const authoritative=fresh.value;
 for(const [i,opt] of [...current.options].entries()){const next=fresh.options[i];if(opt.textContent!==next.textContent)opt.textContent=next.textContent;}
 if(current.dataset.renderedSource!==authoritative)current.value=authoritative;
 current.dataset.renderedSource=authoritative;
 // Retain the label and select in their original connected DOM position.
 while(label.nextSibling)label.nextSibling.remove();
 while(newLabel.nextSibling)row.append(newLabel.nextSibling);
}
