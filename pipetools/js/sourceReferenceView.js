// Source-only reference tables are deliberately separate from the normalized catalog.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const url=new URL('../data/source-reference-flom.json',import.meta.url);
let request;
const cache=()=>request??=(fetch(url).then(r=>{if(!r.ok)throw Error('Source references '+r.status);return r.json();}).catch(e=>{request=null;throw e;}));
export function sourceReferenceMarkup(family){
 if(family!=='FLANGE')return '';
 return '<details class="catalog-source-references" data-catalog-source-references><summary>Orifice-meter flange source references</summary><div data-source-reference-content>Open to load original reference tables.</div></details>';
}
export function bindSourceReferenceView(root){
 const details=root.querySelector('[data-catalog-source-references]');
 if(!details)return;
 const target=details.querySelector('[data-source-reference-content]');
 let selectedId=null;
 const render=pack=>{
  const table=pack.tables.find(t=>t.id===selectedId)??pack.tables[0];
  if(!table)return;
  selectedId=table.id;
  target.innerHTML='<p class="source-reference-note">'+esc(pack.note)+'</p><label>Source table <select data-reference-table>'+pack.tables.map(t=>'<option value="'+esc(t.id)+'" '+(t.id===table.id?'selected':'')+'>'+esc(t.source.split('/').at(-1))+'</option>').join('')+'</select></label><p class="source-reference-path">'+esc(table.source)+' · '+table.rows.length+' source rows</p><div class="source-reference-scroll"><table><thead><tr><th>CSV row</th>'+table.header.map((h,i)=>'<th>'+esc(i===0?'NB (column 1)':i===1?'NB (column 2)':h)+'</th>').join('')+'</tr></thead><tbody>'+table.rows.map(r=>'<tr><td>'+r.sourceRowNumber+'</td>'+r.cells.map(c=>'<td>'+esc(c===''?'—':c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  target.querySelector('[data-reference-table]').onchange=e=>{selectedId=e.target.value;render(pack);};
 };
 details.addEventListener('toggle',async()=>{if(!details.open)return;try{render(await cache());}catch(e){target.textContent=e.message;}});
}
