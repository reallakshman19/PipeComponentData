import { basicSectionGeometry,basicSectionLayout,basicSectionLoops } from '../common/basicCalculationCache.js';
import { rackCatalogAssets } from '../project/rackCatalogAssets.js';
import { focusSolverTarget } from '../common/solverNavigation.js';

export function sectionReadouts(state,rerender) {
  const sd=state.sectionDesigner,dbOptions=rackCatalogAssets(state,rerender);
  let layoutCalc,layoutResult,layoutError,preview,loopCalc;
  try{
    layoutCalc=basicSectionGeometry(state,sd,dbOptions);
    preview=layoutCalc.result;
    layoutResult=preview?.layout;
  }catch(error){
    layoutError=error.message;
  }
  if(!layoutResult)try{
    layoutCalc=basicSectionLayout(state,sd,dbOptions);
    layoutResult=layoutCalc.result;
  }catch(error){
    layoutError=error.message;
  }
  try { loopCalc=basicSectionLoops(state,sd,dbOptions); }
  catch(error){loopCalc={result:{status:'UNDEFINED',lines:[],diagnostics:[{severity:'ERROR',message:error.message}]}};}
  return {dbOptions,viewState:{...sd,loopResults:loopCalc.result},layoutCalc,layoutError,layoutResult,loopCalc,preview};
}

export function bindTierPlanNavigation(root,actions,viewport) {
  const go=(tier,lineId)=>{
    Object.assign(viewport,{scale:1,panX:0,panY:0});
    if(lineId)actions.updateSectionDesigner({type:'SELECT_LINE',id:lineId});
    actions.updateSectionDesigner({type:'UPDATE_UI',patch:{centerTab:'loopPlan',loopPlanTierFilter:tier,linkSectionToLoop:true,rackPlanProjection:'XY'}});
    actions.rerender?.(true);
    focusSolverTarget(root.ownerDocument.getElementById('module-stage'),'sd-preview');
  };
  for(const button of root.querySelectorAll('[data-minimap-open-tier]'))button.addEventListener('click',()=>go(button.dataset.minimapOpenTier));
  for(const group of root.querySelectorAll('[data-minimap-line]')){
    const show=()=>go(group.dataset.minimapTier,group.dataset.minimapLine);
    group.addEventListener('click',show);
    group.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show();}});
  }
}
