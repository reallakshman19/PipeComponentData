// Shared coordinator and real job routing for the four UI consumers.
import {createCalculationCoordinator,executionDefaults} from './calculationExecution.js';
import {runNetworkSolverJob} from '../network3d/networkSolveJob.js';
import {linkedRackProject} from '../bundle/bundleSourceSelection.js';
const owners=new WeakMap();
export const workspaceCalculations=createCalculationCoordinator((method,payload,options)=>runNetworkSolverJob({method,payload,rows:options?.assets?.componentRows??[]}));
export function workspaceOwner(state,name){let m=owners.get(state);if(!m){m=new Map();owners.set(state,m);}if(!m.has(name))m.set(name,{});return m.get(name);}
export function releaseWorkspace(state,name){const m=owners.get(state),o=m?.get(name);if(o){workspaceCalculations.dispose(o);m.delete(name);}}
// Only retain the completed whole-rack result when moving directly between the two owner views.
export function releaseModuleWorkspaces(state,nextModule){
 const bundle=state.bundleState?.activeSubTab==='rack'&&state.bundleState?.wholeRackView===true,section=state.settings?.showAdvanced3d===true&&state.sectionDesigner?.ui?.centerTab==='structural3d';
 const shared=state.activeModule==='2D Bundle Calc'&&bundle&&nextModule==='Section Designer'&&section||state.activeModule==='Section Designer'&&section&&nextModule==='2D Bundle Calc'&&bundle;
 if(state.activeModule==='2D Bundle Calc'){releaseWorkspace(state,'simplified');releaseWorkspace(state,'linked');releaseWorkspace(state,'loop-design-study');releaseWorkspace(state,'rack-design-study');}
 if(['2D Bundle Calc','Section Designer'].includes(state.activeModule)){
   if(shared){const owner=owners.get(state)?.get('rack');if(owner)workspaceCalculations.cancelPending(owner);}
   else releaseWorkspace(state,'rack');
 }
}
export function rackJobInput(sd,assets,linked=false,caseId='BASE',lineId,basis='AUTO'){
 const source=linked?linkedRackProject(sd,lineId):sd;
 const project={lines:source.lines,globalSettings:source.globalSettings,structuralSettings:source.structuralSettings,...(linked?{selectedLineId:source.selectedLineId,...(source.requireSelectedLine?{requireSelectedLine:true}:{})}:{})};
 if(project.globalSettings){const {executionMode,executionPolicy,...physical}=project.globalSettings;project.globalSettings=physical;}
 const {catalogState,...data}=assets??{};
 return {method:linked?'workspace-linked':'workspace-rack',payload:{project,assets:data,...(linked?{caseId,basis}:{})},rows:data.componentRows??[]};
}
export function simplifiedJobInput(b){return {method:'workspace-simplified',payload:{units:b.units,simpHeader:b.simpHeader,simpSegments:b.simpSegments,globals:b.globals},rows:b.pipeCatalogRows??[]};}
export function runWorkspace(state,name,input,prefs,notify){return workspaceCalculations.run(workspaceOwner(state,name),input.method,input.payload,input.rows,notify,{mode:prefs?.executionMode??'foreground',policy:prefs?.executionPolicy});}
export function retryWorkspace(state,name,notify){if(workspaceCalculations.retryFailed(workspaceOwner(state,name)))notify?.();}
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export function executionControls(prefs={},run){
 const p=prefs.executionPolicy??{},mode=prefs.executionMode??'foreground';
 return '<label>Calculation execution <select data-workspace-execution>'+[['auto','Auto — recommended'],['foreground','Foreground'],['worker','Background worker']].map(([v,l])=>'<option value="'+v+'" '+(mode===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label><details><summary>Execution settings</summary><label>Auto worker threshold (ms)<input type="number" min="1" data-workspace-policy="autoWorkerThresholdMs" value="'+esc(p.autoWorkerThresholdMs??executionDefaults.autoWorkerThresholdMs)+'"></label><label>Initial estimate (ms/member-case)<input type="number" min="0.001" step="0.01" data-workspace-policy="estimatedMemberCaseMs" value="'+esc(p.estimatedMemberCaseMs??executionDefaults.estimatedMemberCaseMs)+'"></label><label>Worker failure<select data-workspace-policy="workerFallback"><option value="same-method" '+(p.workerFallback!=='report'?'selected':'')+'>Same method in foreground</option><option value="report" '+(p.workerFallback==='report'?'selected':'')+'>Report; choose manually</option></select></label></details><span data-workspace-execution-status role="status" class="chip">'+esc(run?.pending?'Calculating in background':run?'Execution: '+run.execution+' · '+(run.elapsedMs??0).toFixed(1)+' ms':'Not calculated')+'</span>'+(run?.warning?'<span class="muted">'+esc(run.warning)+'</span>':'')+(run?.retryable?'<button type="button" data-workspace-retry>Retry background calculation</button>':'');
}
export function bindExecutionControls(root,prefs,update,retry){root.querySelector('[data-workspace-execution]')?.addEventListener('change',e=>update({executionMode:e.target.value}));root.querySelectorAll('[data-workspace-policy]').forEach(el=>el.addEventListener('change',()=>{const key=el.dataset.workspacePolicy,v=key==='workerFallback'?el.value:Number(el.value);if(key==='workerFallback'||Number.isFinite(v)&&v>0)update({executionPolicy:{...prefs?.executionPolicy,[key]:v}});}));root.querySelector('[data-workspace-retry]')?.addEventListener('click',()=>retry?.());}
