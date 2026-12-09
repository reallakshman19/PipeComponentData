// View-only pagination. Never truncate the physical model, calculation or export.
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const pageSizes=[25,50,100,200];
export function pageSlice(items,page=0,size=50,query='',search=x=>String(x)){
 const matched=query.trim()?items.filter(x=>search(x).toLowerCase().includes(query.trim().toLowerCase())):items;
 const limit=pageSizes.includes(Number(size))?Number(size):50,pages=Math.max(1,Math.ceil(matched.length/limit)),index=Math.min(pages-1,Math.max(0,Number.isInteger(page)?page:0));
 return {items:matched.slice(index*limit,(index+1)*limit),index,pages,total:matched.length,start:index*limit};
}
export function pageControls(id,p){
 return p.pages>1?'<div class="segment-row flex-page-controls"><button type="button" data-flex-page="'+escape(id)+'" data-page-index="'+(p.index-1)+'" '+(p.index===0?'disabled':'')+'>Previous</button><span>'+ (p.start+1)+'–'+(p.start+p.items.length)+' of '+p.total+'</span><button type="button" data-flex-page="'+escape(id)+'" data-page-index="'+(p.index+1)+'" '+(p.index+1===p.pages?'disabled':'')+'>Next</button></div>':'';
}
export function pagedRows(id,items,view,render,search=x=>String(x)){
 const p=pageSlice(items,view.pages?.[id],view.pageSize,view.queries?.[id]??'',search);
 return {rows:p.items.map(render),controls:pageControls(id,p),page:p};
}
const states=new WeakMap();
export function workstationView(owner){let v=states.get(owner);if(!v){v={pageSize:50,pages:{},queries:{},scroll:{},open:{}};states.set(owner,v);}return v;}
export function bindPaging(root,view,refresh){
 root.querySelectorAll('[data-flex-page]').forEach(el=>el.addEventListener('click',()=>{view.pages[el.dataset.flexPage]=Number(el.dataset.pageIndex);refresh();}));
 root.querySelector('[data-flex-page-size]')?.addEventListener('change',e=>{view.pageSize=Number(e.target.value);view.pages={};refresh();});
 root.querySelectorAll('[data-flex-search]').forEach(el=>el.addEventListener('input',()=>{view.queries[el.dataset.flexSearch]=el.value;view.pages[el.dataset.flexSearch]=0;refresh();}));
}
export function captureView(root,view){
 const shell=root.querySelector('.physical-flex-shell');if(!shell)return;
 const tab=shell.dataset.activeTab,focus=document.activeElement;
 if(focus&&shell.contains(focus)&&focus.matches('[data-flex-search],[data-flex-import]'))view.focus={id:focus.dataset.flexSearch,import:focus.matches('[data-flex-import]'),start:focus.selectionStart,end:focus.selectionEnd};
 for(const el of shell.querySelectorAll('[data-flex-scroll-key]'))view.scroll[el.dataset.flexScrollKey==='tree'?'tree':tab+':'+el.dataset.flexScrollKey]=el.scrollTop;
 for(const el of shell.querySelectorAll('details[data-flex-disclosure]'))view.open[el.dataset.flexDisclosure]=el.open;
 view.lastTab=tab;
}
export function restoreView(root,view,tab){
 for(const el of root.querySelectorAll('[data-flex-scroll-key]'))el.scrollTop=view.scroll[el.dataset.flexScrollKey==='tree'?'tree':tab+':'+el.dataset.flexScrollKey]??0;
 for(const el of root.querySelectorAll('details[data-flex-disclosure]'))if(Object.hasOwn(view.open,el.dataset.flexDisclosure))el.open=view.open[el.dataset.flexDisclosure];
 if(view.focus){const f=view.focus.import?root.querySelector('[data-flex-import]'):[...root.querySelectorAll('[data-flex-search]')].find(el=>el.dataset.flexSearch===view.focus.id);if(f){f.focus({preventScroll:true});f.setSelectionRange(view.focus.start,view.focus.end);}view.focus=null;}
}
