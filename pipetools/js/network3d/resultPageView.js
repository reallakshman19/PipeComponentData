import {pageSlice,pageSizes} from './workstationPaging.js';
// Shared local view-only pager. Does not mutate case results or exports.
export function bindResultPage(host,rows,render,search){
 let page=0;host.innerHTML='<div class="bundle-inline-fields"><label>Find<input data-result-filter></label><label>Rows per page<select data-result-size>'+pageSizes.map(n=>'<option>'+n+'</option>').join('')+'</select></label></div><div data-result-page></div><button type="button" data-result-prev>Previous</button><span data-result-count role="status"></span><button type="button" data-result-next>Next</button>';
 const q=host.querySelector('[data-result-filter]'),size=host.querySelector('[data-result-size]'),target=host.querySelector('[data-result-page]'),prev=host.querySelector('[data-result-prev]'),next=host.querySelector('[data-result-next]'),count=host.querySelector('[data-result-count]');size.value='50';
 const draw=()=>{const p=pageSlice(rows,page,Number(size.value),q.value,search);page=p.index;target.innerHTML=render(p.items);count.textContent=p.total?' '+(p.start+1)+'–'+(p.start+p.items.length)+' of '+p.total+' ':' No matching rows ';prev.disabled=page===0;next.disabled=page===p.pages-1;};
 q.addEventListener('input',()=>{page=0;draw();});size.addEventListener('change',()=>{page=0;draw();});prev.addEventListener('click',()=>{page--;draw();});next.addEventListener('click',()=>{page++;draw();});draw();
}
