// Presentation state only: one active source per workspace. Never persist solver outputs here.
const current=new Map();
export function bindRecordDisclosure(host,details){
 const workspace=details?.workspace;if(!workspace)return;
 const source=String(details.sourceId??''),prior=current.get(workspace);
 const state=prior?.source===source?prior:{source,opened:new Set()};current.set(workspace,state);
 host.querySelectorAll('details[data-n3-section]').forEach(el=>{
  const key=el.dataset.n3Section;if(state.opened.has(key))el.open=true;
  const remember=open=>{if(current.get(workspace)!==state||!el.isConnected)return;if(open)state.opened.add(key);else state.opened.delete(key);};
  el.querySelector(':scope > summary')?.addEventListener('click',()=>remember(!el.open));
  el.addEventListener('toggle',()=>remember(el.open));
 });
}
