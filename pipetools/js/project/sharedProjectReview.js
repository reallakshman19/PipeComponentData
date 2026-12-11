import {advancedVisible} from '../settings/analysisVisibility.js';
import {prepareNetworkStaticInput,runNetworkStatic} from '../network3d/ui.js';
import {staticFrameMap} from '../network3d/staticLoads.js';
import {engineeringOutput,renderEngineeringOutput,bindEngineeringOutput} from '../network3d/engineeringOutput.js';
import {renderRouteView,bindRouteView} from '../network3d/routeView.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function sharedProjectReview(state,actions,workspace){
 if(!advancedVisible(state.settings))return {html:'<section class="bundle-card"><p>Advanced project review is hidden. Existing project inputs are retained; enable advanced 3D in Settings to review.</p></section>'};
 const n3=state.network3d,line=state.sectionDesigner?.lines?.find(l=>l.id===state.sectionDesigner?.selectedLineId),owner=n3?.sourceMode==='sectionLine'&&n3.rackInputMode!=='local'?line?.physicalRoute:null;
 const p=owner?{id:line.id,name:'Rack '+line.id,revision:owner.revision??0}:n3?.portableProject;
 if(!p||(!owner&&n3.sourceMode!=='editableRoute'))return {html:'<section class="bundle-card"><p>Open or capture an editable engineering project in Network first. Rack and Simplified source inputs remain unchanged.</p><button data-shared-open-network>Open Network editor</button></section>'};
 try{
  const input=prepareNetworkStaticInput(state,actions.rerender);
  if(!['spatial-frame-3d','piping-load-cases','physical-flexibility-cases'].includes(input.solverId))throw Error('Select a static frame or independent load-case method in Network.');
  const run=runNetworkStatic(state,input,actions.rerender),result=run.result;if(run.pending)return {html:'<section class="bundle-card" data-shared-execution="worker" data-shared-pending="true"><p role="status">Calculating current project revision in background.</p><button data-shared-open-network>Open Network editor</button></section>'};if(!result)throw Error(input.error??'Calculation unavailable.');
  const frames=staticFrameMap(input.solverId,result,input.staticCaseId),caseId=Object.hasOwn(frames,n3.displayCaseId)?n3.displayCaseId:Object.keys(frames)[0];
  const output=engineeringOutput(input.geom,frames,input.settings.nozzleDefinitions??[],['piping-load-cases','physical-flexibility-cases'].includes(input.solverId)?result:null,{settings:input.settings});
  const details={workspace,sourceId:p.id,projectRevision:p.revision,selectedCaseId:caseId,geometry:input.geom,inputs:{solverId:input.solverId,payload:run.rackEffectiveSpec??input.payload,componentRows:input.componentRows,rackResultBasis:run.rackResultBasis},result,warnings:result.warnings??[]};
  const html='<section class="bundle-card" data-shared-workspace="'+esc(workspace)+'" data-shared-execution="'+esc(run.execution)+'" data-shared-pending="false" data-shared-reused="'+Boolean(run.reused)+'"><h4>Shared engineering project — '+esc(p.name)+'</h4><p>Revision '+esc(p.revision)+' · '+esc(caseId)+' · '+esc(run.execution)+' · '+esc(result.results?.cases?.[caseId]?.coupling?.basis??run.rackResultBasis??'Independent project')+' · Read-only review of '+(owner?'rack-owned physical inputs':'Network-owned inputs')+'. No conversion to rack layout or uniform thermal model.</p><button data-shared-open-network>Edit same project in Network</button><label>Displayed case <select data-shared-case>'+Object.keys(frames).map(id=>'<option value="'+esc(id)+'" '+(id===caseId?'selected':'')+'>'+esc(id)+'</option>').join('')+'</select></label>'+renderRouteView(input.geom,frames[caseId],input.settings.screenAllowablePsi,{...n3,sourceMode:'review'})+renderEngineeringOutput(output)+'</section>';
  return {html,details,output,viewState:{...n3,sourceMode:'review'},projectSpec:run.rackEffectiveSpec??(['piping-load-cases','physical-flexibility-cases'].includes(input.solverId)?input.payload:{baseSettings:input.payload.settings})};
 }catch(e){return {html:'<section class="bundle-card"><p>'+esc(e.message)+'</p><button data-shared-open-network>Open Network editor</button></section>'};}
}
export function bindSharedProjectReview(host,review,actions){
 host.querySelector('[data-shared-open-network]')?.addEventListener('click',()=>actions.setModule?.('3D Stress & Network'));
 host.querySelector('[data-shared-case]')?.addEventListener('change',e=>actions.updateNetwork3d?.({displayCaseId:e.target.value}));
 if(review?.output){bindEngineeringOutput(host,()=>review,actions);bindRouteView(host,review.viewState,review.details.geometry,actions);}
}
