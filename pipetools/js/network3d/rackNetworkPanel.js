// Separate request owner from selected-line calculations; changing rack inputs
// invalidates the whole-rack result without touching the selected-line solver.
import {rackJobInput,runWorkspace,releaseWorkspace} from '../common/workspaceExecution.js';
import {solverInputKey} from './solveCache.js';
import {rackCatalogAssets} from '../project/rackCatalogAssets.js';
import {renderRackResults,bindRackResults} from '../common/rackResultsView.js';
const requests=new WeakMap(),owner='network-whole-rack';
export function rackNetworkInput(state,rerender){
 const input=rackJobInput(state.sectionDesigner??{},rackCatalogAssets(state,rerender));
 return {...input,key:solverInputKey(input.method,input.payload,input.rows)};
}
export function clearRackNetwork(state){requests.delete(state);releaseWorkspace(state,owner);}
export function rackNetworkPanel(state,actions,linked,visible=true){
 if(!linked){clearRackNetwork(state);return {html:'',bind(){}};}
 if(!visible)return {html:'',bind(){}};
 const input=rackNetworkInput(state,actions.rerender),requested=requests.get(state)===input.key;
 if(!requested&&requests.has(state))clearRackNetwork(state);
 const run=requested?runWorkspace(state,owner,input,state.network3d,actions.rerender):null;
 const result=run?.result;
 return {html:'<section class="bundle-card" data-network-rack-panel><h4>Whole rack — source-owned analysis</h4><p>All rack lines and named cases; uses Section Designer physical inputs and its selected solver, not local Network overrides. Selected-line results remain separate.</p><button type="button" data-network-rack-calculate>Calculate whole rack</button> <button type="button" data-network-rack-clear>Clear rack result</button><span role="status">'+(run?.pending?'Calculating current rack':result?'Current rack result':'No current whole-rack result')+'</span>'+(result?renderRackResults(result):'')+'</section>',bind(host){
  host.querySelector('[data-network-rack-calculate]')?.addEventListener('click',()=>{requests.set(state,input.key);actions.rerender?.();});
  host.querySelector('[data-network-rack-clear]')?.addEventListener('click',()=>{clearRackNetwork(state);actions.rerender?.();});
  bindRackResults(host,()=>result);
 }};
}
