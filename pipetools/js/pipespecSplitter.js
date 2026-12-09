const workspace=document.getElementById('pipespec-workspace');
const splitter=workspace?.querySelector('.pipespec-splitter');
const table=workspace?.querySelector('.table-panel');
const drawing=workspace?.querySelector('.source-svg-panel');
if(splitter&&table&&drawing){
 const key=()=> 'pipespec.split.'+(workspace.classList.contains('layout-focus-table')?'table':workspace.classList.contains('layout-focus-svg')?'svg':'normal');
 const ratio=()=>table.clientWidth/(table.clientWidth+drawing.clientWidth);
 function apply(v,persist=false){
  if(!Number.isFinite(v))return;v=Math.max(.2,Math.min(.8,v));
  workspace.style.setProperty('--pipe-table-fr',v+'fr');workspace.style.setProperty('--pipe-drawing-fr',(1-v)+'fr');
  splitter.setAttribute('aria-valuenow',String(Math.round(v*100)));
  if(persist)try{localStorage.setItem(key(),String(v));}catch{}
 }
 function restore(){
  workspace.style.removeProperty('--pipe-table-fr');workspace.style.removeProperty('--pipe-drawing-fr');
  try{const saved=localStorage.getItem(key());if(saved!==null)apply(Number(saved));}catch{}
 }
 restore();new MutationObserver(restore).observe(workspace,{attributes:true,attributeFilter:['class']});
 let drag;
 splitter.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={id:e.pointerId,x:e.clientX,start:ratio(),width:table.clientWidth+drawing.clientWidth};splitter.setPointerCapture(e.pointerId);e.preventDefault();});
 splitter.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId&&drag.width>0)apply(drag.start+(e.clientX-drag.x)/drag.width,true);});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])splitter.addEventListener(event,()=>{drag=null;});
 splitter.addEventListener('keydown',e=>{const next={ArrowLeft:ratio()-.03,ArrowRight:ratio()+.03,Home:.2,End:.8}[e.key];if(next!==undefined){e.preventDefault();apply(next,true);}});
}
