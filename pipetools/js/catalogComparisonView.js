import {comparisonMatrix,catalogCsv,propertyGroups} from './catalogComparisonModel.js';
import {selectedDrawingTitle} from './svg/selectedDrawingIdentity.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sessions=new WeakMap();
function session(state){if(!sessions.has(state))sessions.set(state,{rows:new Map(),busy:false,group:'all',query:'',differences:false});return sessions.get(state);}
export function bindCatalogComparison(state){
 const host=document.querySelector('[data-catalog-actions]'),dialog=document.querySelector('[data-catalog-comparison]');
 if(!host||!dialog)return;
 const s=session(state),selected=state.selectedRow;
 function toolbar(){
  host.innerHTML='<button type="button" data-catalog-pin '+(!selected?'disabled':'')+'>'+ (selected&&s.rows.has(selected.id)?'Remove selected':'Add to comparison')+'</button><button type="button" data-catalog-open>Compare ('+s.rows.size+'/4)</button><button type="button" data-catalog-export="selected" '+(!selected?'disabled':'')+'>Export selected</button><button type="button" data-catalog-export="filtered" '+(!(state.rows?.length)?'disabled':'')+'>Export filtered</button><span data-catalog-message role="status"></span>';
 }
 function message(text){for(const n of [host.querySelector('[data-catalog-message]'),dialog.querySelector('[data-comparison-message]')])if(n)n.textContent=text;}
 function draw(){
  const rows=[...s.rows.values()],body=dialog.querySelector('[data-comparison-body]');
  const matrix=comparisonMatrix(rows).filter(r=>(!s.differences||r.different)&&(s.group==='all'||r.group===s.group)&&[r.label,r.path,...r.cells.map(c=>c?.display)].join(' ').toLowerCase().includes(s.query.toLowerCase()));
  const titles=rows.map(r=>selectedDrawingTitle(r));
  const remove=(r,i)=>'<button type="button" data-comparison-remove="'+esc(r.id)+'" aria-label="Remove component '+(i+1)+'">Remove</button>';
  const legend='<div class="comparison-column-legend">'+rows.map((r,i)=>'<div><strong>Component '+(i+1)+'</strong><div>'+esc(titles[i])+'</div>'+remove(r,i)+'</div>').join('')+'</div>';
  body.innerHTML=rows.length?legend+'<table><thead><tr><th>Property</th>'+rows.map((r,i)=>'<th scope="col">Component '+(i+1)+'</th>').join('')+'</tr></thead><tbody>'+matrix.map(r=>'<tr data-comparison-different="'+r.different+'"><th scope="row"><small>'+esc(r.group)+'</small>'+esc(r.label)+'<small>'+esc(r.path)+'</small></th>'+r.cells.map((c,i)=>'<td data-component-label="Component '+(i+1)+'" data-cell-state="'+(!c?'missing':c.available?'available':'unavailable')+'" title="'+esc(c?.provenance??'Not present in source record')+'">'+esc(c?.display??'Not present')+(c?.applicability==='ALTERNATIVE'?'<small>Alternative</small>':'')+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'<p>Select actual catalog rows and add them to comparison. Records can be retained across family and filter changes.</p>';
  dialog.querySelector('[data-comparison-count]').textContent=rows.length+' / 4 components · '+matrix.length+' properties';
  dialog.querySelector('[data-catalog-export="compared"]').disabled=!rows.length||s.busy;
  dialog.querySelector('[data-comparison-clear]').disabled=!rows.length;
 }
 async function exportMode(mode){
  if(s.busy)return;
  const rows=mode==='selected'?(state.selectedRow?[state.selectedRow]:[]):mode==='filtered'?[...(state.rows??[])]:[...s.rows.values()];
  if(!rows.length){message('No records to export');return;}
  s.busy=true;message('Preparing '+rows.length+' records…');
  try{
   const csv=await catalogCsv(rows,(n,total)=>message('Exporting '+n+' / '+total));
   const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
   const a=Object.assign(document.createElement('a'),{href:url,download:'component-'+mode+'.csv'});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   message('Exported '+rows.length+' source records');
  }catch(e){message('Export failed: '+e.message);}finally{s.busy=false;}
 }
 toolbar();
 host.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-catalog-pin')&&selected){
   if(s.rows.has(selected.id))s.rows.delete(selected.id);
   else if(s.rows.size>=4){message('Four components retained; remove one to add another.');return;}
   else s.rows.set(selected.id,selected);
   toolbar();if(dialog.open)draw();
  }else if(b.hasAttribute('data-catalog-open')){draw();if(!dialog.open)dialog.showModal();}
  else if(b.dataset.catalogExport)void exportMode(b.dataset.catalogExport);
 };
 dialog.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-comparison-close'))dialog.close();
  else if(b.hasAttribute('data-comparison-clear')){s.rows.clear();toolbar();draw();}
  else if(b.dataset.comparisonRemove){s.rows.delete(b.dataset.comparisonRemove);toolbar();draw();}
  else if(b.dataset.catalogExport)void exportMode(b.dataset.catalogExport);
 };
 const group=dialog.querySelector('[data-comparison-group]'),query=dialog.querySelector('[data-comparison-query]');
 group.innerHTML='<option value="all">All groups</option>'+propertyGroups.map(g=>'<option>'+esc(g)+'</option>').join('');
 const differences=dialog.querySelector('[data-comparison-differences]');
 group.value=s.group;query.value=s.query;differences.checked=s.differences;differences.onchange=()=>{s.differences=differences.checked;draw();};
 group.onchange=()=>{s.group=group.value;draw();};
 query.oninput=()=>{s.query=query.value;draw();};
 if(dialog.open)draw();
}
