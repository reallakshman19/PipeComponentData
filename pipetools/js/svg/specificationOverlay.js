// Selected-row source facts in an independent pane; native SVG and export unchanged.
import {copyIconButtonHtml} from '../utils/copyHelper.js';
import {displaySourceText} from '../engineeringProperty.js';
import {setMobileDialStageTab} from '../mobileDialWorkbench.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const owners=new WeakMap();
export function specificationRows(model){
 const facts=(model.shown??[]).map(f=>({key:f.path,label:f.label,value:f.value,rawValue:f.rawValue,source:f.provenanceTitle??f.source,tag:f.tag??'DB',kind:f.applicability==='ALTERNATIVE'?'alternative':'active'}));
 const missing=(model.missingActive??[]).map(f=>({key:f.path,label:f.label,value:'Unavailable',source:f.source,tag:'Missing',kind:'missing'}));
 const notices=[...(model.missing??[]),...(model.warnings??[])].map((value,i)=>({key:'notice-'+i,label:'Note',value,kind:'notice',tag:'Note'}));
 const alt=model.alternateSourceReview;
 const refs=(alt?.fields??[]).map((f,i)=>({key:'alternate-source-'+i,label:f.header,value:String(f.raw),source:String(alt.alternateSource??'')+' row '+alt.alternateRow+' column '+f.column,kind:'alternative',tag:'Source only'}));
 return [...facts.filter(f=>f.kind==='active'),...facts.filter(f=>f.kind==='alternative'),...missing,...notices,...refs];
}
export function renderCalloutList(model,{pending=false}={}){
 const rows=specificationRows(model),mapped=rows.filter(f=>f.kind==='active'&&['SVG','Callout'].includes(f.tag)).length,db=rows.filter(f=>f.kind==='active'&&f.tag==='DB').length,missing=rows.filter(f=>f.kind==='missing').length;
 const stats=esc(model.sourceCode??'Source')+' · '+mapped+' mapped · '+db+' DB · '+missing+' unavailable';
 const groups=[['active','Selected / common'],['alternative','Alternative / source only'],['missing','Unavailable'],['notice','Drawing notes']];
 const markup=groups.map(([kind,title])=>{const list=rows.filter(f=>f.kind===kind);if(!list.length)return '';const alt=kind==='alternative'&&model.alternateSourceReview;return '<section class="callout-group"><h3>'+title+'</h3>'+(alt?'<div class="callout-source-review" data-valve-alternate-review><b>Alternate source — not active dimensions</b><small>Source only</small><p>'+esc(alt.reason)+'</p><p>'+esc(displaySourceText(alt.alternateSource))+' · CSV row '+esc(alt.alternateRow)+'</p>'+list.filter(f=>f.tag==='Source only').map(f=>'<div>'+esc(f.label)+': '+esc(f.value)+' (raw source)</div>').join('')+'</div>':'')+list.filter(f=>f.tag!=='Source only').map(f=>{
 const focus=kind==='active'&&['SVG','Callout'].includes(f.tag);
 const copy=kind==='active'||(kind==='alternative'&&f.tag!=='Source only')?copyIconButtonHtml({value:String(f.value??''),rawValue:f.rawValue,label:f.label,compact:true}):'';
 return '<div class="callout-row" data-spec-entry data-spec-key="'+esc(f.key)+'" data-fact-path="'+esc(f.key)+'" data-spec-available="'+String(kind==='active'||kind==='alternative')+'" data-spec-alternative="'+String(kind==='alternative')+'" data-spec-label="'+esc(f.label)+'" data-spec-value="'+esc(f.value)+'" data-spec-kind="'+esc(f.tag)+'" title="'+esc(displaySourceText(f.source))+'"><span class="callout-label">'+esc(f.label)+'<small>'+esc(f.tag)+'</small></span><strong>'+esc(f.value)+'</strong><span class="callout-actions">'+(focus?'<button type="button" class="detail-icon-btn" data-focus-fact="'+esc(f.key)+'" aria-label="Locate '+esc(f.label)+' on drawing" title="Locate on drawing">↗</button>':'')+copy+'</span></div>';
 }).join('')+'</section>';}).join('');
 return '<p class="callout-stats">'+stats+(pending?' · loading drawing':'')+'</p>'+(markup||'<p class="callout-empty">No stored source specifications.</p>');
}
const workspace=doc=>doc?.getElementById('pipespec-workspace');
export function bindCalloutWorkspace(doc){
 const ws=workspace(doc);if(!ws||ws.dataset.calloutBound==='true')return;
 ws.dataset.calloutBound='true';setInspector(doc,false);
 doc.defaultView?.matchMedia('(max-width:768px)').addEventListener?.('change',()=>syncSpecificationToggle(doc.getElementById('source-svg-panel')));
 ws.querySelector('[data-inspector-toggle]')?.addEventListener('click',()=>setInspector(doc,ws.dataset.rightPane!=='inspector'));
 ws.querySelector('[data-inspector-close]')?.addEventListener('click',()=>setInspector(doc,false));
 // Drawing action dispatch owns this button; do not bind a second listener.
}
export function setInspector(doc,open){
 const ws=workspace(doc);if(!ws)return;
 ws.dataset.rightPane=open?'inspector':'callouts';
 ws.querySelector('[data-inspector-toggle]')?.setAttribute('aria-pressed',String(open));
 syncSpecificationToggle(doc.getElementById('source-svg-panel'));
}
export function syncSpecificationToggle(panel){
 const ws=workspace(panel?.ownerDocument);
 const doc=panel?.ownerDocument;
 const mobile=Boolean(doc?.defaultView?.matchMedia('(max-width:768px)').matches);
 const shell=doc?.querySelector('.app-shell');
 panel?.querySelectorAll('[data-detail-action="open-drawing-specs"]').forEach(b=>{
  if(mobile){b.removeAttribute('aria-pressed');b.setAttribute('aria-expanded',String(shell?.dataset.mobileStage==='specs'));b.setAttribute('aria-controls','callout-panel');}
  else{b.removeAttribute('aria-expanded');b.setAttribute('aria-pressed',String(ws?.dataset.rightPane!=='inspector'));}
 });
}
export function mountSpecificationOverlay(canvas,model,options={}){
 if(!canvas?.isConnected)return;
 const doc=canvas.ownerDocument,body=doc.getElementById('callout-body');
 if(!body)return;
 owners.set(body,canvas);body.innerHTML=renderCalloutList(model,options);
 syncSpecificationToggle(doc.getElementById('source-svg-panel'));
}
export function toggleSpecificationOverlay(panel){
 const doc=panel?.ownerDocument;if(!doc)return;
 const shell=doc.querySelector('.app-shell');
 if(doc.defaultView?.matchMedia('(max-width:768px)').matches&&shell){
  const next=shell.dataset.mobileStage==='specs'?'drawing':'specs';
  setMobileDialStageTab(next,doc,true);
  syncSpecificationToggle(panel);
  return;
 }
 setInspector(doc,false);
}
export function resetCalloutPanel(doc){
 const body=doc?.getElementById('callout-body');if(!body)return;
 owners.delete(body);body.innerHTML='<p class="callout-empty">Select a component to view source specifications.</p>';
}
export function clearSpecificationOverlay(scope){
 const doc=scope?.ownerDocument??scope,body=doc?.getElementById?.('callout-body'),owner=body&&owners.get(body);
 if(owner&&(!owner.isConnected||scope===doc||scope===owner||scope?.contains?.(owner)||owner.contains?.(scope)))resetCalloutPanel(doc);
}
