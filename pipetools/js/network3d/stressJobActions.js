import { reconcileProjectPatch } from './projectStore.js';
export function createNetworkStressJobActions(state,requestRender){
  let stressJobSerial=0;
  return {
  updateNetwork3d(patch){state.network3d=reconcileProjectPatch(state.network3d,patch||{});requestRender();},
  beginNetworkStressJob(scope,signature){const id=++stressJobSerial;this.publishNetworkStressJob(scope,{id,signature,message:'Calculating…'});return id;},
  publishNetworkStressJob(scope,job){state.network3d={...state.network3d,stressJobs:{...state.network3d.stressJobs,[scope]:{...state.network3d.stressJobs?.[scope],...job}}};requestRender();},
  completeNetworkStressJob(scope,id,result){if(state.network3d.stressJobs?.[scope]?.id!==id)return;state.network3d={...state.network3d,stressResults:{...state.network3d.stressResults,[scope]:result}};this.publishNetworkStressJob(scope,{id,message:'Calculation completed.'});},
  failNetworkStressJob(scope,id,message){if(state.network3d.stressJobs?.[scope]?.id===id)this.publishNetworkStressJob(scope,{id,message});},
  publishNetworkCalculationHistory(scope,rows){state.network3d={...state.network3d,calculationHistory:{...state.network3d.calculationHistory,[scope]:rows}};requestRender();},
  };
}
