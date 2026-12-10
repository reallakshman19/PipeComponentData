import {impactTarget} from '../bundle/physicalImpactActions.js';
import {bindDecisionExports} from './designDecision.js';
import {selectBundleLinkedSource} from '../bundle/bundleSourceSelection.js';
import {switchRouteSource} from '../network3d/geometryEditor.js';
import {renderDesignProposals,bindDesignProposals} from './designProposalView.js';
import {workstationView} from '../network3d/workstationPaging.js';
import {advancedVisible} from '../settings/analysisVisibility.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderDesignNavigation(state,lineId,caseId='BASE'){
 const lines=state.sectionDesigner?.lines??[],line=lines.find(l=>l.id===lineId);
 return '<div class="bundle-card" data-design-navigation><strong>Design workflow</strong><p>'+esc(line?'Rack owner: '+lineId+' · case '+caseId:lineId?'Source '+lineId+' unavailable; local inputs retained.':'Independent model — choose an existing rack source.')+'</p><label>Source line<select data-design-line><option value="">Select source</option>'+lines.map(l=>'<option value="'+esc(l.id)+'" '+(l.id===lineId?'selected':'')+'>'+esc(l.id)+'</option>').join('')+'</select></label><label>Source case<select data-design-case>'+['BASE',...(state.sectionDesigner?.globalSettings?.rackCases??[]).map(c=>c.id)].map(id=>'<option '+(id===caseId?'selected':'')+'>'+esc(id)+'</option>').join('')+'</select></label><button data-design-go="section">Section Designer</button> <button data-design-go="bundle">Linked Bundle analysis</button> <button data-design-go="rack">Whole rack study</button> '+(advancedVisible(state.settings)?'<button data-design-go="network">Network analysis</button>':'')+'<span role="status" data-design-nav-status></span></div>'+renderDesignProposals(state);
}
export function navigateDesignSource(state,actions,target,lineId,caseId){
 const line=state.sectionDesigner?.lines?.find(l=>l.id===lineId);
 if(target==='network'&&!advancedVisible(state.settings))return false;
 if(!['BASE',...(state.sectionDesigner?.globalSettings?.rackCases??[]).map(c=>c.id)].includes(caseId))return false;
 if(target!=='rack'&&!line)return false;
 if(line)actions.updateSectionDesigner?.({type:'SELECT_LINE',id:lineId});
 if(target==='section')actions.setModule?.('Section Designer');
 if(target==='bundle'){actions.updateBundleState?.(b=>{const next=selectBundleLinkedSource(b,lineId);return {...next,screening2d:{...next.screening2d,rackCaseId:caseId}};});actions.setModule?.('2D Bundle Calc');}
 if(target==='rack'){actions.updateBundleState?.(b=>({...b,activeSubTab:'rack',wholeRackView:true}));actions.setModule?.('2D Bundle Calc');}
 if(target==='network'){if(!advancedVisible(state.settings))return false;actions.updateNetwork3d?.({...switchRouteSource(state.network3d??{},'sectionLine'),sourceMode:'sectionLine',rackInputMode:'linked',sourceRackCaseId:caseId,displayCaseId:caseId,solverId:'inherit-rack-static',flexibilityTab:'Results'},true);actions.setModule?.('3D Stress & Network');}
 return true;
}
export function bindDesignNavigation(host,state,actions){
 host.querySelectorAll('[data-design-navigation]').forEach(root=>root.querySelectorAll('[data-design-go]').forEach(el=>el.addEventListener('click',()=>{if(!navigateDesignSource(state,actions,el.dataset.designGo,root.querySelector('[data-design-line]').value,root.querySelector('[data-design-case]').value))root.querySelector('[data-design-nav-status]').textContent='Select an available source line first.';})));
 bindDesignProposals(host,state,actions);bindDecisionExports(host);
 host.querySelectorAll('[data-impact-open]').forEach(el=>el.addEventListener('click',()=>{const {impactLine,impactId,impactOpen,impactCase}=el.dataset,t=impactTarget(state.sectionDesigner,impactLine,impactId,impactOpen==='case'?'member':impactOpen,impactCase)??(impactOpen==='case'?impactTarget(state.sectionDesigner,impactLine,impactId,'node',impactCase):null);if(!t){el.textContent='Current source reference unavailable';return;}if(impactOpen==='case'){navigateDesignSource(state,actions,'section',t.lineId,t.caseId);if(advancedVisible(state.settings))actions.updateSectionDesigner?.({type:'UPDATE_UI',patch:{centerTab:'structural3d'}});return;}if(!advancedVisible(state.settings)){navigateDesignSource(state,actions,'section',t.lineId,t.caseId);return;}if(navigateDesignSource(state,actions,'network',t.lineId,t.caseId)){const v=workstationView(state),tree=t.type==='node'?'treeNodes':'treeMembers';v.queries[tree]=t.id;v.pages[tree]=0;actions.updateNetwork3d?.({[t.type==='node'?'selectedBoundaryNodeId':'selectedComponentId']:t.id,displayCaseId:t.caseId,rackInputMode:t.caseId==='BASE'?'physical':'linked',flexibilityTab:t.tab},true);}}));
 host.querySelectorAll('[data-decision-focus]').forEach(el=>el.addEventListener('click',()=>{
  const {decisionFocus:kind,decisionId:id,decisionLine:lineId,decisionCase:caseId}=el.dataset;
  if(kind.startsWith('loop-')){const t=host.querySelector(kind==='loop-member'?'[data-loop-field="h"]':'[data-loop-field="guideLeft"]');t?.scrollIntoView({block:'center'});t?.focus();return;}
  if(kind.startsWith('rack-')){
   if(kind==='rack-member'&&lineId){
    if(advancedVisible(state.settings)&&navigateDesignSource(state,actions,'network',lineId,caseId)){const v=workstationView(state);v.queries.treeMembers=id;v.pages.treeMembers=0;actions.updateNetwork3d?.({selectedComponentId:id,displayCaseId:caseId,flexibilityTab:'Properties'},true);}
    else{navigateDesignSource(state,actions,'section',lineId,caseId);if(state.sectionDesigner?.editingLineId!==lineId)actions.updateSectionDesigner?.({type:'SELECT_LINE',id:lineId,toggleEdit:true});}return;
   }
   if(host.querySelector('[data-rack-study]')){const d=host.querySelector('[data-rack-owner-controls]');if(d)d.open=true;const t=kind==='rack-clearance'?host.querySelector('[data-rack-study-field="minClearance"]'):host.querySelector('[data-rack-coupling]');t?.scrollIntoView({block:'center'});t?.focus();return;}
   navigateDesignSource(state,actions,'rack',lineId,caseId);return;
  }
  if(state.activeModule==='3D Stress & Network'){const member=kind==='member',v=workstationView(state),tree=member?'treeMembers':'treeNodes';v.queries[tree]=id;v.pages[tree]=0;actions.updateNetwork3d?.({[member?'selectedComponentId':'selectedBoundaryNodeId']:id,displayCaseId:caseId,flexibilityTab:member?'Properties':'Supports'},true);}
 }));
}
