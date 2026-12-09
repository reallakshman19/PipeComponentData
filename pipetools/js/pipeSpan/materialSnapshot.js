import {PSI_TO_MPA} from '../../../src/engine/units.js';
import {MATERIAL_MODULUS,MATERIAL_EXPANSION} from '../../../src/engine/props/materialCurves.js';
import {resolveMaterialTableKey,resolveExpansionTableKey,interpolateMaterialTable} from '../../../src/engine/props/materialProps.js';
// Preserve the repository transcription, without asserting code-edition conformity.
export const MATERIAL_CURVE_BLOB='a48e4c32aeaefad3678de8e0c901640245df45ae';
// A content fingerprint distinguishes edited saved tables from the original blob.
export function materialContentFingerprint(modulus,expansion){let h=2166136261;for(const c of JSON.stringify([modulus,expansion]))h=Math.imul(h^c.charCodeAt(0),16777619);return 'fnv1a32:'+((h>>>0).toString(16).padStart(8,'0'));}
export function createMaterialSnapshot(){
 const keys=[...Object.keys(MATERIAL_MODULUS.values),'CS','SS','Carbon Steel','Stainless Steel'];
 return {source:'Repository SPL2 material curves',sourceBlob:MATERIAL_CURVE_BLOB,contentFingerprint:materialContentFingerprint(MATERIAL_MODULUS,MATERIAL_EXPANSION),modulus:MATERIAL_MODULUS,expansion:MATERIAL_EXPANSION,
   modulusKeys:Object.fromEntries(keys.map(k=>[k,resolveMaterialTableKey(k)])),expansionKeys:Object.fromEntries(keys.map(k=>[k,resolveExpansionTableKey(k)]))};
}
export function validMaterialTable(t){
 return !!t&&Array.isArray(t.temperatures)&&t.temperatures.length>1&&t.temperatures.every((v,i)=>Number.isFinite(v)&&(!i||v>t.temperatures[i-1]))&&
   !!t.values&&typeof t.values==='object'&&!Array.isArray(t.values)&&Object.keys(t.values).length>0&&Object.values(t.values).every(a=>Array.isArray(a)&&a.length===t.temperatures.length&&a.every(v=>v===null||Number.isFinite(v)));
}
export function materialTable(input,requested,kind){
 const saved=input.materialCurveSnapshot;
 if(saved!=null){
   const table=saved[kind],keys=saved[kind+'Keys'];
   const mapped=keys&&Object.hasOwn(keys,requested)?keys[requested]:table?.values&&Object.hasOwn(table.values,requested)?requested:null;
   const key=typeof mapped==='string'&&table?.values&&Object.hasOwn(table.values,mapped)?mapped:null;
   return {table:validMaterialTable(table)?table:null,key,source:saved.sourceBlob??'SAVED_SOURCE_UNVERIFIED',saved:true};
 }
 return {table:kind==='modulus'?MATERIAL_MODULUS:MATERIAL_EXPANSION,key:kind==='modulus'?resolveMaterialTableKey(requested):resolveExpansionTableKey(requested),source:MATERIAL_CURVE_BLOB,saved:false};
}

// Fingerprints are integrity diagnostics, not authentication or code compliance.
// Retain the v1 fingerprint algorithm for all existing project files.
const liveFingerprint=materialContentFingerprint(MATERIAL_MODULUS,MATERIAL_EXPANSION);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function inspectMaterialSnapshot(saved){
 if(saved==null)return {status:'LIVE',sourceBlob:MATERIAL_CURVE_BLOB,recordedFingerprint:liveFingerprint,actualFingerprint:liveFingerprint,warnings:[]};
 const warnings=[],valid=validMaterialTable(saved.modulus)&&validMaterialTable(saved.expansion);
 const actualFingerprint=valid?materialContentFingerprint(saved.modulus,saved.expansion):null;
 const recordedFingerprint=typeof saved.contentFingerprint==='string'?saved.contentFingerprint:null;
 const fingerprintMatch=valid&&recordedFingerprint!==null?actualFingerprint===recordedFingerprint:null;
 const live=createMaterialSnapshot(),aliasChanges=[];
 for(const kind of ['modulus','expansion']){
  const aliases=saved[kind+'Keys'],current=live[kind+'Keys'];
  for(const name of new Set([...Object.keys(aliases??{}),...Object.keys(current)])){
   const a=aliases&&Object.hasOwn(aliases,name)?aliases[name]:null,b=current[name]??null;
   if(!same(a,b))aliasChanges.push({kind,name,saved:a,current:b});
  }
 }
 if(!valid)warnings.push('Saved material table is malformed or empty. Affected table calculations are unavailable; manual properties remain available.');
 if(recordedFingerprint===null)warnings.push('Saved material fingerprint is absent; its integrity cannot be checked.');
 if(fingerprintMatch===false)warnings.push('Saved material content differs from its recorded fingerprint. Valid saved values retained; review before adopting current source.');
 if(saved.sourceBlob===MATERIAL_CURVE_BLOB&&valid&&actualFingerprint!==liveFingerprint)warnings.push('Saved material content differs from the current repository table despite the matching source blob label.');
 if(saved.sourceBlob!==MATERIAL_CURVE_BLOB)warnings.push('Saved material source revision differs from current repository. Saved values retained.');
 if(aliasChanges.length)warnings.push('Saved material mappings differ from current mappings; saved mappings retained and unresolved names are not inferred.');
 const status=!valid?'INVALID':fingerprintMatch===false?'EDITED':!recordedFingerprint?'UNVERIFIED':actualFingerprint!==liveFingerprint||saved.sourceBlob!==MATERIAL_CURVE_BLOB||aliasChanges.length?'DIFFERENT':'MATCH';
 return {status,sourceBlob:saved.sourceBlob??null,recordedFingerprint,actualFingerprint,fingerprintMatch,aliasChanges,warnings};
}
export function compareMaterialSnapshots(saved,requested,temperaturesC=[]){
 const audit=inspectMaterialSnapshot(saved),live=createMaterialSnapshot(),active=saved??live,curves=[],properties=[];
 for(const kind of ['modulus','expansion']){
  const a=active[kind],b=live[kind],ok=validMaterialTable(a);
  const keys=audit.status==='MATCH'||audit.status==='LIVE'?new Set():new Set([...Object.keys(a?.values??{}),...Object.keys(b.values)]);
  for(const key of keys){
   const temps=[...new Set([...(ok?a.temperatures:[]),...b.temperatures])].sort((x,y)=>x-y);
   let changed=0,unavailable=0,maxDelta=0;
   for(const t of temps){
    const av=ok?interpolateMaterialTable(a,key,t):null,bv=interpolateMaterialTable(b,key,t);
    if(av!==bv){changed++;if(!Number.isFinite(av)||!Number.isFinite(bv))unavailable++;else maxDelta=Math.max(maxDelta,Math.abs(av-bv));}
   }
   if(changed)curves.push({kind,key,changed,unavailable,maxDelta,unit:kind==='modulus'?'million psi':'in/100 ft'});
  }
  const s=materialTable({materialCurveSnapshot:saved??null},requested,kind),c=materialTable({},requested,kind);
  for(const {name,temperatureC} of temperaturesC){
   const t=Number.isFinite(temperatureC)?temperatureC*1.8+32:null;
   const av=t===null?null:interpolateMaterialTable(s.table,s.key,t),bv=t===null?null:interpolateMaterialTable(c.table,c.key,t);
   const factor=kind==='modulus'?1e6*PSI_TO_MPA:1;
   properties.push({kind,name,temperatureC,savedKey:s.key,currentKey:c.key,saved:Number.isFinite(av)?av*factor:null,current:Number.isFinite(bv)?bv*factor:null,delta:Number.isFinite(av)&&Number.isFinite(bv)?(bv-av)*factor:null,unit:kind==='modulus'?'MPa':'in/100 ft'});
  }
 }
 return {...audit,currentBlob:MATERIAL_CURVE_BLOB,currentFingerprint:liveFingerprint,curves,properties};
}

// Only an in-process calculation transaction can carry a reusable audit.
// JSON project fields cannot impersonate this private Symbol.
const auditKey=Symbol('material audit');
export function withMaterialAudit(assets){return {...assets,[auditKey]:inspectMaterialSnapshot(assets.materialCurves)};}
export function materialAuditFor(assets){return assets[auditKey]??inspectMaterialSnapshot(assets.materialCurves);}
