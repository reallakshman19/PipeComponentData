import {displaySourceText} from './engineeringProperty.js';
import {describeBranchColumns} from './branchReferenceColumns.js';
// Source-only references remain separate from normalized component identities.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const urls={FLANGE:[new URL('../data/source-reference-flom.json',import.meta.url),new URL('../data/source-reference-api6b.json',import.meta.url),new URL('../data/source-reference-bs10.json',import.meta.url)],OLET:[new URL('../data/source-reference-branch.json',import.meta.url)]};
const requests=new Map(),selection=new Map();
function load(family){
 if(!requests.has(family))requests.set(family,Promise.allSettled(urls[family].map(async url=>{const r=await fetch(url);if(!r.ok)throw Error('Source references '+r.status+' '+url.pathname);return r.json();})).then(results=>{const packs=results.filter(r=>r.status==='fulfilled').map(r=>r.value),warnings=results.filter(r=>r.status==='rejected').map(r=>String(r.reason));if(warnings.length)requests.delete(family);return {tables:packs.flatMap(p=>p.tables.map(t=>({...t,referenceNote:p.note}))),note:packs[0]?.note,warnings};}).catch(e=>{requests.delete(family);throw e;}));
 return requests.get(family);
}
export function sourceReferenceMarkup(family){
 if(!urls[family])return '';
 const title=family==='FLANGE'?'Orifice-meter flange source references / API 6B / BS 10':'Branch fitting source references (Wbol / Wbpi)';
 return '<details class="catalog-source-references" data-catalog-source-references data-reference-family="'+family+'"><summary>'+title+'</summary><div data-source-reference-content>Open to load original reference tables.</div></details>';
}
function tableMarkup(table){
 const width=Math.max(0,...table.rows.map(r=>r.cells.length));
 const heading=(table.rawHeader?table.header:table.header?.map((h,i)=>i===0?'NB (column 1)':i===1?'NB (column 2)':h))??describeBranchColumns(table).columns.map(c=>'Column '+c.column+' · '+(c.labels.map(l=>l.text).join(' / ')||'Unlabelled')+(c.unit?' ['+c.unit+']':''));
 return '<div class="source-reference-scroll"><table><thead><tr><th>CSV row</th>'+heading.map((h,i)=>'<th>'+ (table.rawHeader?'<small>Col '+(i+1)+'</small> ':'')+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+table.rows.map(r=>'<tr><td>'+r.sourceRowNumber+'</td>'+Array.from({length:heading.length},(_,i)=>'<td>'+esc(i>=r.cells.length?'Not present':r.cells[i]===''?'—':r.cells[i])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
export function bindSourceReferenceView(root){
 const details=root.querySelector('[data-catalog-source-references]');if(!details)return;
 const family=details.dataset.referenceFamily,target=details.querySelector('[data-source-reference-content]');
 const render=pack=>{
  const table=pack.tables.find(t=>t.id===selection.get(family))??pack.tables[0];if(!table){target.textContent=pack.warnings?.join('; ')||'No source tables available';return;}
  selection.set(family,table.id);
  target.innerHTML=(pack.warnings?.length?'<p role="status" class="source-reference-note">'+esc(pack.warnings.join('; '))+' · Reopen to retry missing references.</p>':'')+'<label>Source table <select data-reference-table>'+pack.tables.map(t=>'<option value="'+esc(t.id)+'" '+(t.id===table.id?'selected':'')+'>'+esc(t.source.split('/').slice(-2).join('/'))+'</option>').join('')+'</select></label><p class="source-reference-path">'+esc(displaySourceText(table.source))+' · '+table.rows.length+' source rows'+(table.witnesses?' · '+table.witnesses.length+' candidate sample witnesses':'')+'</p>'+(!table.header?'<p class="source-reference-note">Column units shown only where explicitly labelled. Unresolved endpoints and component identities remain reference-only.</p>':'')+tableMarkup(table)+'<details class="source-reference-provenance"><summary>Source notes</summary><p class="source-reference-note">'+esc(displaySourceText(table.referenceNote??pack.note))+'</p></details>';
  target.querySelector('[data-reference-table]').onchange=e=>{selection.set(family,e.target.value);render(pack);};
 };
 details.addEventListener('toggle',async()=>{if(!details.open)return;try{render(await load(family));}catch(e){target.textContent=e.message;}});
}
