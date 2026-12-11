import {designRevision,makeDesignProposal,proposalLoopPatch,undoLoopFields} from './designProposals.js';
import {rackCandidate} from '../bundle/rackDesignStudy.js';
import {applyLoopDesign} from '../bundle/loopDesignStudy.js';
import {describeBayDimensions} from '../bundle/rackBayDimensions.js';
import {describeSpacing} from '../bundle/rackSpacingDesign.js';
import {describeBayCenters} from '../bundle/rackBayProfiles.js';
import {renderImpactActions} from '../bundle/physicalImpactActions.js';
import {describePhysicalEdits} from '../bundle/physicalDesignVariants.js';
import {describeLinePatches} from '../bundle/rackLineAlternatives.js';
import {renderConstraintReview} from './designConstraintReview.js';
// Shared disclosure remains open while a background result replaces its DOM.
let registryExpanded=false;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function saveDesignProposal(actions,kind,source,entry,origin){
 const p=makeDesignProposal(kind,source,entry,origin);
 // Store the exact resulting stiffness matrix, not a repeatedly applied multiplier.
 if(kind==='rack'&&p.patch.scale!=null)p.patch.couplingTarget=rackCandidate(source,p.patch).globalSettings.rackCouplingJson;
 actions.updateBundleState?.(b=>({...b,designProposals:[...(b.designProposals??[]),p]}));return p;
}
export function renderDesignProposals(state){
 const b=state.bundleState??{},rows=b.designProposals??[],revisions=Object.fromEntries([...new Set(rows.map(p=>p.kind))].map(k=>[k,designRevision(k,k==='rack'?state.sectionDesigner:b)])),body=rows.map(p=>{
 const stale=p.sourceRevision!==revisions[p.kind],detail=p.kind==='rack'?[...describeLinePatches(p.patch),...describeBayCenters(p.patch.bayCenters),...describeBayDimensions(p.patch.bayDimensions),...describeSpacing(p.patch.spacingPositions),...describePhysicalEdits(p.patch.physicalEdits),...(p.patch.scale!=null?['Stiffness multiplier '+p.patch.scale]:[])].join('; '):Object.entries(p.patch).map(([k,v])=>k+' '+(v??'none')).join('; ');
 return '<article class="bundle-card"><strong>'+esc(p.kind+' / '+p.candidateId+(p.patch.coordinatedProfile?' / '+p.patch.coordinatedProfile:'')+' / '+p.state)+'</strong><p>'+esc(p.origin+' · '+p.createdAt+' · revision '+p.sourceRevision+' · '+p.screen)+'</p><p>'+esc(detail)+'</p>'+(p.nozzleWitness?'<details><summary>Historical nozzle comparison witness</summary><p>'+esc('Recorded at '+p.sourceRevision+' · '+p.nozzleWitness.comparisonBasis+' · '+(p.nozzleWitness.comparisonWarning??'Recalculate current owner before relying on recorded results.'))+'</p>'+[['Force',p.nozzleWitness.force],['Moment',p.nozzleWitness.moment],['Vendor',p.nozzleWitness.vendor]].filter(([,w])=>w).map(([label,w])=>'<p>'+esc(label+' · '+[w.lineId,w.id,w.caseId].filter(Boolean).join(' / ')+' · F N '+(w.forceN??[]).join(' / ')+' · M Nmm '+(w.momentNmm??[]).join(' / ')+' · datum mm '+(w.pointMm??[]).join(' / '))+'</p>').join('')+'</details>':'')+(p.constraintWitness?'<p>Historical constraint review at saved revision; recalculate before relying on it.</p>'+renderConstraintReview(p.constraintWitness):'')+(p.impact?.length?'<p>Recorded candidate impact at saved revision (historical if source changes).</p>'+renderImpactActions(p.impact):'')+(stale?'<p class="muted">Source changed. Recorded screen is historical. Explicit application retains current unrelated inputs and applies the stored proposed dimensions/stiffness; recalculate before relying on it.</p>':'')+'<button type="button" data-proposal-apply="'+esc(p.id)+'">'+(stale?'Apply to current source (recalculate)':'Apply to owner')+'</button> <button type="button" data-proposal-remove="'+esc(p.id)+'">Remove proposal</button> <button type="button" data-proposal-open="'+esc(p.id)+'">Open owner workspace</button> <button type="button" data-proposal-study="'+esc(p.id)+'">Open design study</button></article>';
 }).join('');
 return '<details class="bundle-card" data-design-proposals '+(registryExpanded?'open':'')+'><summary>Design proposals ('+rows.length+')</summary><p>Shared persistent input proposals; application is an explicit edit, not engineering approval.</p>'+body+(b.designLoopUndo?.fields?.length?'<button type="button" data-proposal-loop-undo>Undo last Loop design</button>':'')+(state.sectionDesigner?.designRackUndo?.fields?.length?'<button type="button" data-proposal-rack-undo>Undo last rack design</button>':'')+'<p role="status">'+esc(b.designProposalMessage??'')+'</p></details>';
}
export function bindDesignProposals(host,state,actions){
 const root=host.querySelector('[data-design-proposals]');if(!root)return;
 root.querySelector(':scope > summary')?.addEventListener('click',()=>{registryExpanded=!root.open;});root.addEventListener('toggle',()=>{if(root.isConnected)registryExpanded=root.open;});
 const b=state.bundleState??{},message=(text,id)=>actions.updateBundleState?.(prev=>({...prev,designProposalMessage:text,designProposals:(prev.designProposals??[]).map(p=>p.id===id?{...p,state:'APPLIED',appliedAt:new Date().toISOString()}:p)}));
 const study=p=>{actions.updateBundleState?.(prev=>({...prev,activeSubTab:p.kind==='rack'?'rack':'loop',...(p.kind==='rack'?{wholeRackView:true}:{})}));actions.setModule?.('2D Bundle Calc');};
 root.querySelectorAll('[data-proposal-study]').forEach(el=>el.addEventListener('click',()=>{const p=(b.designProposals??[]).find(x=>x.id===el.dataset.proposalStudy);if(p)study(p);}));
 root.querySelectorAll('[data-proposal-open]').forEach(el=>el.addEventListener('click',()=>{const p=(b.designProposals??[]).find(x=>x.id===el.dataset.proposalOpen);if(!p)return;if(p.kind==='rack'){const id=Object.keys(p.patch.bayDimensions??{})[0]??Object.keys(p.patch.spacingPositions??{})[0]??Object.keys(p.patch.bayCenters??{})[0]??Object.keys(p.patch.individual??{})[0]??p.patch.physicalEdits?.[0]?.lineId??p.patch.lineIds?.[0];if(state.sectionDesigner?.lines?.some(l=>l.id===id))actions.updateSectionDesigner?.({type:'SELECT_LINE',id});actions.setModule?.('Section Designer');}else study(p);}));
 root.querySelectorAll('[data-proposal-remove]').forEach(el=>el.addEventListener('click',()=>actions.updateBundleState?.(prev=>({...prev,designProposals:(prev.designProposals??[]).filter(p=>p.id!==el.dataset.proposalRemove)}))));
 root.querySelectorAll('[data-proposal-apply]').forEach(el=>el.addEventListener('click',()=>{const p=(b.designProposals??[]).find(x=>x.id===el.dataset.proposalApply);if(!p)return;
  if(p.kind==='rack'){actions.updateSectionDesigner?.({type:'APPLY_RACK_DESIGN',patch:p.patch,proposalId:p.id});message(state.sectionDesigner?.designRackMessage??'Rack edit requested.',state.sectionDesigner?.designLastProposal===p.id?p.id:null);}
  else if(p.kind==='loop'){try{const patch=proposalLoopPatch(p,b.units);actions.updateBundleState?.(prev=>{const out=applyLoopDesign(prev,{patch});return {...out.state,designLoopUndo:out.undo??prev.designLoopUndo,designProposalMessage:'Loop proposal applied; recalculate current geometry.',designProposals:(prev.designProposals??[]).map(x=>x.id===p.id?{...x,state:'APPLIED',appliedAt:new Date().toISOString()}:x)};});}catch(e){message(e.message);}}
 }));
 root.querySelector('[data-proposal-loop-undo]')?.addEventListener('click',()=>actions.updateBundleState?.(prev=>{const out=undoLoopFields(prev,prev.designLoopUndo);return {...out.state,designLoopUndo:out.remaining.length?{...prev.designLoopUndo,fields:out.remaining}:null,designProposalMessage:'Restored '+out.restored+' fields; '+out.remaining.length+' conflicts retained.'};}));
 root.querySelector('[data-proposal-rack-undo]')?.addEventListener('click',()=>{actions.updateSectionDesigner?.({type:'UNDO_RACK_DESIGN'});message(state.sectionDesigner?.designRackMessage??'Rack undo requested.');});
}
