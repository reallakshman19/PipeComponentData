// Navigation only: never modify engineering inputs or solver intent.
export const advancedVisible=settings=>settings?.showAdvanced3d===true;
export const visibleModule=(name,settings)=>name!=='3D Stress & Network'||advancedVisible(settings);
export const visibleBundleTab=(id,settings)=>id!=='project'||advancedVisible(settings);
export const visibleSectionTab=(id,settings)=>!['structural3d','sharedProject'].includes(id)||advancedVisible(settings);
export function reconcileVisibleNavigation(state){
 const settings=state.settings;
 if(!visibleModule(state.activeModule,settings))state.activeModule='2D Bundle Calc';
 if(state.bundleState&&!visibleBundleTab(state.bundleState.activeSubTab,settings))state.bundleState={...state.bundleState,activeSubTab:'simp'};
 if(state.sectionDesigner?.ui&&!visibleSectionTab(state.sectionDesigner.ui.centerTab,settings))state.sectionDesigner={...state.sectionDesigner,ui:{...state.sectionDesigner.ui,centerTab:'section'}};
 return state;
}
