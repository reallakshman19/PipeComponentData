/** Presentation units and unsaved form values, separate from canonical F/MPa model properties. */
import { tempToDegF, pressureToMPa } from '../../../src/iso3d/isoProcessAndSupportModel.js';
const temps=new Set(['tOperate','tInstall']),pressures=new Set(['internalMPa','externalMPa']);
const finite=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));
const fromF=(v,u)=>u==='C'?(v-32)*5/9:v;
const fromMPa=(v,u)=>u==='bar'?v*10:u==='psi'?v/0.006894757293168361:v;
const fmt=v=>String(Math.round(v*1e10)/1e10);
export function isoProcessDisplay(key,value,units){
 if(!finite(value))return value??'';
 return temps.has(key)?fmt(fromF(Number(value),units.tempUnit)):pressures.has(key)?fmt(fromMPa(Number(value),units.pressureUnit)):value;
}
export function convertIsoProcessDraft(values,oldUnits,newUnits){
 const out={...values};
 for(const [key,raw] of Object.entries(values)){
  if(!finite(raw))continue;
  if(temps.has(key))out[key]=isoProcessDisplay(key,tempToDegF(Number(raw),oldUnits.tempUnit),newUnits);
  if(pressures.has(key))out[key]=isoProcessDisplay(key,pressureToMPa(Number(raw),oldUnits.pressureUnit),newUnits);
 }
 return out;
}
export function getIsoProcessDraft(iso,segId){
 const d=iso.processDraft;
 return d?.segId===segId&&d.segments===iso.doc.segments?d.values:{};
}
export function setIsoProcessDraft(state,segId,values){
 state.iso3d={...state.iso3d,processDraft:{segId,segments:state.iso3d.doc.segments,values}};
}
