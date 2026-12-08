import {MATERIAL_MODULUS,MATERIAL_EXPANSION} from '../../../src/engine/props/materialCurves.js';
import {resolveMaterialTableKey,resolveExpansionTableKey} from '../../../src/engine/props/materialProps.js';
// Preserve the repository transcription, without asserting code-edition conformity.
export const MATERIAL_CURVE_BLOB='a48e4c32aeaefad3678de8e0c901640245df45ae';
// A content fingerprint distinguishes edited saved tables from the original blob.
export function materialContentFingerprint(modulus,expansion){let h=2166136261;for(const c of JSON.stringify([modulus,expansion]))h=Math.imul(h^c.charCodeAt(0),16777619);return 'fnv1a32:'+((h>>>0).toString(16).padStart(8,'0'));}
export function createMaterialSnapshot(){
 const keys=[...Object.keys(MATERIAL_MODULUS.values),'CS','SS','Carbon Steel','Stainless Steel'];
 return {source:'Repository SPL2 material curves',sourceBlob:MATERIAL_CURVE_BLOB,contentFingerprint:materialContentFingerprint(MATERIAL_MODULUS,MATERIAL_EXPANSION),modulus:MATERIAL_MODULUS,expansion:MATERIAL_EXPANSION,
   modulusKeys:Object.fromEntries(keys.map(k=>[k,resolveMaterialTableKey(k)])),expansionKeys:Object.fromEntries(keys.map(k=>[k,resolveExpansionTableKey(k)]))};
}
function validTable(t){
 return !!t&&Array.isArray(t.temperatures)&&t.temperatures.length>1&&t.temperatures.every((v,i)=>Number.isFinite(v)&&(!i||v>t.temperatures[i-1]))&&
   !!t.values&&Object.values(t.values).every(a=>Array.isArray(a)&&a.length===t.temperatures.length&&a.every(v=>v===null||Number.isFinite(v)));
}
export function materialTable(input,requested,kind){
 const saved=input.materialCurveSnapshot;
 if(saved!=null){
   const table=saved[kind],keys=saved[kind+'Keys'];
   const key=keys?.[requested]??(kind==='modulus'?resolveMaterialTableKey(requested):resolveExpansionTableKey(requested));
   return {table:validTable(table)?table:null,key,source:saved.sourceBlob??'SAVED_SOURCE_UNVERIFIED',saved:true};
 }
 return {table:kind==='modulus'?MATERIAL_MODULUS:MATERIAL_EXPANSION,key:kind==='modulus'?resolveMaterialTableKey(requested):resolveExpansionTableKey(requested),source:MATERIAL_CURVE_BLOB,saved:false};
}
