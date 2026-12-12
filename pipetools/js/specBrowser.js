import {factGroup,propertyGroups} from './catalogComparisonModel.js';
// Shared catalogue property browser. Filters never modify the engineering model.
import {writeClipboardText} from './utils/copyHelper.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function specEntryAttrs({label,value,path,tag='DB',applicability,available=true,provenance='',category=''}) {
 return ' data-spec-entry data-spec-group="'+esc(factGroup({path,category,applicability}))+'" data-spec-label="'+esc(label)+'" data-spec-value="'+esc(value)+'" data-spec-key="'+esc(path)+'" data-spec-kind="'+esc(tag)+'" data-spec-alternative="'+(applicability==='ALTERNATIVE')+'" data-spec-available="'+Boolean(available)+'" data-spec-provenance="'+esc(provenance)+'"';
}
export function specMatches(item,query='',filter='all',group='all') {
 if(group!=='all'&&item.specGroup!==group)return false;
 const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 const hay=[item.specLabel,item.specValue,item.specKey,item.specProvenance].join(' ').toLowerCase();
 if(!terms.every(term=>hay.includes(term)))return false;
 if(filter==='mapped')return item.specAvailable==='true'&&['SVG','Callout'].includes(item.specKind);
 if(filter==='db')return item.specAvailable==='true'&&item.specKind==='DB';
 if(filter==='alternative')return item.specAlternative==='true';
 if(filter==='unavailable')return item.specAvailable==='false';
 if(filter==='active')return item.specAvailable==='true'&&item.specAlternative!=='true';
 return true;
}
export function specBrowserControls({mapping=false}={}) {
 const choices=[['all','All fields'],['active','Active / common'],...(mapping?[['mapped','On drawing'],['db','DB only']]:[]),['alternative','Alternatives'],['unavailable','Unavailable']];
 return '<div class="spec-browser-tools" data-spec-browser-tools><label>Find specification<input type="search" data-spec-query placeholder="Name, value or source" aria-label="Find specification"></label><label>Show<select data-spec-filter aria-label="Filter specifications">'+choices.map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join('')+'</select></label><label>Group<select data-spec-group-filter aria-label="Property group"><option value="all">All groups</option>'+propertyGroups.filter(g=>g!=='Identity').map(g=>'<option>'+g+'</option>').join('')+'</select></label><button type="button" data-spec-copy class="detail-icon-btn">Copy shown</button><span role="status" data-spec-count></span><button type="button" data-spec-clear class="detail-icon-btn">Clear</button></div>';
}
export function specRowsTsv(rows) {
 const clean=v=>String(v??'').replace(/[\t\r\n]+/g,' ');
 return [['Property','Value','Mapping','Applicability','Source'],...rows.map(d=>[d.specLabel,d.specValue,d.specKind,d.specAlternative==='true'?'Alternative':'Active/common',d.specProvenance])].map(row=>row.map(clean).join('\t')).join('\n');
}
export function bindSpecBrowser(panel) {
 const tools=panel?.querySelector('[data-spec-browser-tools]');if(!tools)return;
 const query=tools.querySelector('[data-spec-query]'),filter=tools.querySelector('[data-spec-filter]'),count=tools.querySelector('[data-spec-count]'),group=tools.querySelector('[data-spec-group-filter]');
 const rows=()=>[...panel.querySelectorAll('[data-spec-entry]')];
 function apply(){const all=rows();let shown=0;for(const row of all){row.hidden=!specMatches(row.dataset,query.value,filter.value,group.value);if(!row.hidden)shown++;}count.textContent=shown+' / '+all.length+' fields';tools.querySelector('[data-spec-copy]').disabled=shown===0;}
 query.oninput=apply;filter.onchange=apply;group.onchange=apply;
 tools.querySelector('[data-spec-clear]').onclick=()=>{query.value='';filter.value='all';group.value='all';apply();query.focus();};
 tools.querySelector('[data-spec-copy]').onclick=async()=>{try{await writeClipboardText(specRowsTsv(rows().filter(r=>!r.hidden).map(r=>r.dataset)));count.textContent='Copied displayed fields';}catch(e){count.textContent='Copy failed: '+e.message;}};
 apply();
}
