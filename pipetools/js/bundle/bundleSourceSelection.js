// Source selection is explicit: linked canonical analysis or independent schematic snapshot.
export function bundleSourceMode(tab,line){
 return line?.physicalRoute||tab==='simp'||tab==='screening2d'?'LINKED':'SNAPSHOT';
}
export function selectBundleLinkedSource(state,lineId){
 return {...state,activeSubTab:'screening2d',screening2d:{...state.screening2d,mode:'RACK_LINKED_STATIC',rackLineId:lineId,rackCaseId:state.screening2d?.rackCaseId??'BASE'},sharedProjectViews:{...state.sharedProjectViews,screening2d:false}};
}
export function linkedRackProject(project={},lineId){
 return lineId==null||lineId===''?project:{...project,selectedLineId:lineId,requireSelectedLine:true};
}
