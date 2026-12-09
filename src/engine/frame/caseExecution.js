import {normalizeMomentKeys} from './nodalLoads.js';
import {solveSpatialFrameKernel} from './solveSpatialFrame.js';
const mergeNodeOverrides=(base={},over={})=>Object.fromEntries([...new Set([...Object.keys(base),...Object.keys(over)])].map(id=>{
 const a=base[id]??{},b=over[id]??{},defined=o=>Object.fromEntries(Object.entries(o??{}).filter(([,v])=>v!=null&&v!==''));return [id,{...a,...defined(b),loads:normalizeMomentKeys(defined(a.loads),defined(b.loads)),restraint:{...a.restraint,...defined(b.restraint)},springs:{...a.springs,...defined(b.springs)},movement:{...a.movement,...defined(b.movement)}}];
}));
// Case-level pressure is authoritative over an archived scalar copy. If an
// existing detailed pressure state is present, synchronize its internal pressure too.
function resolveCasePressure(out,c){
 if(c.pressureMPa!=null&&c.pressureMPa!==''){
  out.pressureMPa=c.pressureMPa;
  if(out.pressure||out.casePressure)out.casePressure={...out.casePressure,internalMPa:c.pressureMPa};
 }
 if(c.pressureAxialBasis)out.pressureAxialBasis=c.pressureAxialBasis;
 return out;
}
export function settingsFor(base={},c={}){
 // Resolved case snapshots own their full effective input. Never re-add base loads.
 if(c.settingsBasis==='RESOLVED')return resolveCasePressure({...c.settings,...(c.settings?.componentRows===undefined&&base.componentRows!==undefined?{componentRows:base.componentRows}:{})},c);
 const supplied=Object.fromEntries(Object.entries(c.settings??{}).filter(([,v])=>v!=null&&v!==''));
 const memberCaseOverrides=Object.fromEntries([...new Set([...Object.keys(base.memberCaseOverrides??{}),...Object.keys(supplied.memberCaseOverrides??{})])].map(id=>[id,{...base.memberCaseOverrides?.[id],...supplied.memberCaseOverrides?.[id]}]));
 const out={...base,...supplied,memberCaseOverrides,...(c.pressureMPa!=null&&c.pressureMPa!==''?{pressureMPa:c.pressureMPa}:{}),...(c.pressureAxialBasis?{pressureAxialBasis:c.pressureAxialBasis}:{}),nodeOverrides:mergeNodeOverrides(base.nodeOverrides,supplied.nodeOverrides)};
 if(Array.isArray(c.settings?.accelerationMmS2))out.accelerationMmS2=[0,1,2].map(i=>c.settings.accelerationMmS2[i]??base.accelerationMmS2?.[i]??[0,0,-9806.65][i]);
 const pressureOverrides={};for(const k of new Set([...Object.keys(base.pressureOverrides??{}),...Object.keys(supplied.pressureOverrides??{})]))pressureOverrides[k]={...base.pressureOverrides?.[k],...supplied.pressureOverrides?.[k]};
 if(base.pressure||supplied.pressure)out.pressure={...base.pressure,...supplied.pressure};
 if(base.pressureOverrides||supplied.pressureOverrides)out.pressureOverrides=pressureOverrides;
 if(base.nodeLoadTerms||supplied.nodeLoadTerms)out.nodeLoadTerms=[...(base.nodeLoadTerms??[]),...(supplied.nodeLoadTerms??[])];
 if(supplied.pressure)out.casePressure={...base.casePressure,...supplied.pressure,...supplied.casePressure};
 return resolveCasePressure(out,c);
}

// Shared static execution contract; callers choose the explicit case policy.
export function executeStaticCase(geometry,settings){return solveSpatialFrameKernel(geometry,settings);}
