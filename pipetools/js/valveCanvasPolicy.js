import {formatFact,primaryDimensionFact,primaryWeightFact} from './dimensionDisplay.js';
import {componentIdentityFacts,componentPropertyFacts} from './componentSpecFacts.js';
import {propertyTitle} from './engineeringProperty.js';
import {copyIconButtonHtml} from './utils/copyHelper.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export function applyValveCanvasPolicy(row,scope=document){
 const body=scope?.getElementById?.('source-svg-body');
 if(!body)return;
 body.querySelectorAll('[data-valve-source-data-panel],[data-spec-dock]').forEach(node=>node.remove());
 body.classList.remove('valve-source-data-layout','spec-dock-layout');
 body.style.removeProperty('grid-template-rows');body.style.removeProperty('gap');
 const canvas=body.querySelector('.source-svg-canvas');
 if(!canvas||!row)return;
 const template=body.ownerDocument.createElement('template');
 template.innerHTML=renderSpecDockHtml(row);
 canvas.after(template.content);
 body.dataset.valveCanvasPolicy='svg-spec-overlay-v2';
}
export function renderSpecDockHtml(row){
 if(!row)return '';
 const family=String(row.componentType??row.component??row.family??'ITEM').toUpperCase();
 const identity=componentIdentityFacts(row);
 const ids=identity.filter(f=>!(f.path==='valveType'&&identity.some(x=>x.path==='subtype'&&x.value===f.value)));
 const identityText=ids.map(f=>f.label+' '+f.value).join(' · ');
 const facts=componentPropertyFacts(row);
 const primary=[primaryDimensionFact(row),primaryWeightFact(row)].filter(f=>f?.available&&f.applicability!=='ALTERNATIVE');
 const missing=facts.filter(f=>!f.available&&f.applicability!=='ALTERNATIVE');
 const available=facts.filter(f=>f.available).length;
 const line=primary.map(f=>'<span class="compact-spec-fact" title="'+esc(propertyTitle(f))+'"><b>'+esc(f.label)+'</b> '+esc(formatFact(f))+'</span>').join('');
 const weight=primary.find(f=>f.category==='weight');
 const copy=weight?copyIconButtonHtml({value:formatFact(weight),rawValue:weight.rawValue,label:weight.label,compact:true}):'';
 return '<section class="compact-db-summary" data-spec-dock="true" aria-label="Selected component database summary"><div class="compact-db-line" title="'+esc(identityText)+'"><strong>'+esc(family)+' DB Values</strong><span class="compact-db-identity">'+esc(identityText)+'</span></div><div class="compact-db-line" title="'+esc(primary.map(f=>f.label+' '+formatFact(f)).join(' · ')+(missing.length?' · Unavailable: '+missing.map(f=>f.label).join(', '):''))+'">'+(line||'<span>No source-backed specs</span>')+copy+'<span class="compact-db-count">'+available+' available'+(missing.length?' · '+missing.length+' Unavailable':'')+' · See SVG Specs</span></div></section>';
}
