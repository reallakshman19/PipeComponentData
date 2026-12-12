import { resolveCatalogPipe, parseNps, normalizeSchedule } from '../../../src/engine/props/catalogBridge.js';
import { resolveMaterialProperties } from '../../../src/engine/props/materialProps.js';
import { MATERIAL_MODULUS, MATERIAL_EXPANSION } from '../../../src/engine/props/materialCurves.js';
import { SPL2_DB } from '../../../spl2-bundle/js/spl2/spl2_database.js';

export const UNIT_MAP = Object.freeze({
  Imperial: Object.freeze({
    temp: '°F', lenSm: 'in', lenLg: 'ft', stress: 'psi', force: 'lbs',
    moment: 'ft-lb', dens: 'lb/ft³', exp: 'in/100ft', mod: 'ksi',
    wind: 'lb/ft²', weight: 'lb/ft', inertia: 'in⁴',
  }),
  SI: Object.freeze({
    temp: '°C', lenSm: 'mm', lenLg: 'm', stress: 'MPa', force: 'N',
    moment: 'N-m', dens: 'kg/m³', exp: 'mm/m', mod: 'MPa',
    wind: 'kg/m²', weight: 'kg/m', inertia: 'mm⁴',
  }),
});

export function sortedNpsList(rows=[]){
 const sizes=new Map(Object.keys(SPL2_DB.pipe_schedules).map(k=>[parseNps(k),k]));
 for(const r of rows){const n=parseNps(r.nps);if(n>0&&!sizes.has(n))sizes.set(n,String(r.nps));}
 return [...sizes].sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
}
export function scheduleListForNps(nps,rows=[]){
 const sizes=Object.keys(SPL2_DB.pipe_schedules).find(k=>parseNps(k)===parseNps(nps)),map=new Map(Object.keys(SPL2_DB.pipe_schedules[sizes]?.schedules??{}).map(k=>[normalizeSchedule(k),k]));
 for(const r of rows)if(parseNps(r.nps)===parseNps(nps)&&r.schedule&&!map.has(normalizeSchedule(r.schedule)))map.set(normalizeSchedule(r.schedule),String(r.schedule));
 return [...map.values()];
}
export function bundlePipeSection(row={},rows=[]){
 const ref=row.sectionRef,nps=parseNps(row.nps),schKey=normalizeSchedule(row.sch),active=ref&&nps!==null&&parseNps(ref.nps)===nps&&normalizeSchedule(ref.schedule)===schKey;
 if(active)return {odMm:ref.odMm,wallMm:ref.wallMm,sourceId:ref.id??null,basis:ref.sectionBasis??'SELECTED_DB_RECORD',weightKgPerM:ref.dryWeightKgPerM??null,warnings:row.handoffMaterialWarning?[row.handoffMaterialWarning]:[]};
 const db=resolveCatalogPipe(row.nps,row.sch,{pipeRows:rows});
 if(!db.missing)return {odMm:db.odMm,wallMm:db.wallMm,sourceId:db.sourceId,weightKgPerM:db.weightKgPerM,basis:'NORMALIZED_DB',warnings:db.warnings??[]};
 if(db.dataSource!=='MISSING_DATA')return {odMm:null,wallMm:null,sourceId:null,basis:db.dataSource,warnings:['Exact catalog dimensions conflict or are invalid.']};
 if(!schKey)return {odMm:null,wallMm:null,sourceId:null,basis:'UNAVAILABLE',warnings:['Pipe schedule not supplied; select an explicit catalog schedule or retain an explicit physical section.']};
 const size=Object.keys(SPL2_DB.pipe_schedules).find(k=>parseNps(k)===parseNps(row.nps)),entry=SPL2_DB.pipe_schedules[size],sch=Object.keys(entry?.schedules??{}).find(k=>normalizeSchedule(k)===normalizeSchedule(row.sch));
 return {odMm:entry?.od_in,wallMm:entry?.schedules?.[sch],sourceId:null,basis:'LEGACY_SPL2_CATALOG',warnings:['Legacy workbook dimensions used; exact normalized DB record unavailable.']};
}

export function materialList() {
  return Object.keys(SPL2_DB.modulus.values);
}

export function defaultMaterialKey() {
  return materialList().find((m) => m.includes('Carbon steels, C')) ?? materialList()[0];
}

export function unitLabels(units = 'SI') {
  return UNIT_MAP[units === 'Imperial' ? 'Imperial' : 'SI'];
}

export function convertValue(val, type, toSI, digits = 2) {
  if(val==null||val==='')return val;
  const num = Number(val);
  if (!Number.isFinite(num)) return val;
  let next = num;
  if (type === 'temp') next = toSI ? ((num - 32) * 5) / 9 : (num * 9) / 5 + 32;
  else if (type === 'stress') next = toSI ? num * 0.006894757293168 : num / 0.006894757293168;
  else if (type === 'lenLg') next = toSI ? num * 0.3048 : num / 0.3048;
  else if (type === 'lenSm') next = toSI ? num * 25.4 : num / 25.4;
  else if (type === 'dens') next = toSI ? num * 16.0185 : num / 16.0185;
  else if (type === 'wind') next = toSI ? num * 4.88243 : num / 4.88243;
  return next; // retain precision; rendering owns rounding
}

export function convertInp(val, type, isSI) {
  if(val==null||val==='')return null;
  const num = Number(val);
  if (!isSI || !Number.isFinite(num)) return num;
  if (type === 'temp') return (num * 9) / 5 + 32;
  if (type === 'lenLg') return num / 0.3048;
  if (type === 'lenSm') return num / 25.4;
  if (type === 'stress') return num / 0.006894757293168;
  if (type === 'dens') return num / 16.0185;
  if (type === 'wind') return num / 4.88243;
  return num;
}

export function convertOut(val, type, isSI) {
  if(val==null||val==='')return null;
  const num = Number(val);
  if (!Number.isFinite(num)) return num;
  if (type === 'mod') return isSI ? num * 6894.757 : num * 1000;
  if (!isSI) return num;
  if (type === 'temp') return ((num - 32) * 5) / 9;
  if (type === 'lenLg') return num * 0.3048;
  if (type === 'lenSm') return num * 25.4;
  if (type === 'stress') return num * 0.006894757293168;
  if (type === 'force') return num * 4.44822;
  if (type === 'moment') return num * 1.35582;
  if (type === 'weight') return num * 1.48816394357;
  if (type === 'exp') return num * 0.833333;
  if (type === 'inertia') return num * 416231.42;
  return num;
}

export function interpolateValue(table, matKey, targetTemp) {
  if (!table?.values?.[matKey]) return null;
  const temps = table.temperatures;
  const vals = table.values[matKey];
  for (let i = 0; i < temps.length - 1; i += 1) {
    if (temps[i] <= targetTemp && temps[i + 1] >= targetTemp) {
      const [t1, t2, v1, v2] = [temps[i], temps[i + 1], vals[i], vals[i + 1]];
      if (v1 == null || v2 == null) break;
      return t2 === t1 ? v1 : v1 + ((targetTemp - t1) / (t2 - t1)) * (v2 - v1);
    }
  }
  return null;
}

export function resolveExpansionKey(mat) {
  const prefix = String(mat ?? '').substring(0, 10).toLowerCase();
  return Object.keys(SPL2_DB.expansion.values).find((k) => k.toLowerCase().includes(prefix))
    || null;
}

// Linked engineering properties are evaluated at the current temperature, rather than
// silently replacing unavailable exact-grade properties with a workbook family.
// Snapshot temperatures are source data, not the destination workspace's ambient default.
export function bundleInstallF(row,ambient,isSI){
 if(row.linkedLineId!=null||row.materialLink){
   if(Object.hasOwn(row,'installTemp'))return convertInp(row.installTemp,'temp',isSI);
   return Number.isFinite(row.materialLink?.tInstallF)?row.materialLink.tInstallF:null;
 }
 return convertInp(row.installTemp??ambient,'temp',isSI);
}
export function resolveBundleMaterial(row,tempF,installF,{thermal=true}={}){
 const link=row.materialLink,tInstall=installF===undefined?link?.tInstallF:installF;
 if((link||row.linkedLineId!=null)&&(!Number.isFinite(tempF)||thermal&&!Number.isFinite(tInstall)||link&&!link.material))return {ec:null,referenceEc:null,exp:null,warnings:['Linked material or temperature unavailable; no substitute assumed.']};
 if(link){const options={...link.options},changed=!Number.isFinite(link.tOperateF)||Math.abs(tempF-link.tOperateF)>1e-6||thermal&&(!Number.isFinite(link.tInstallF)||Math.abs(tInstall-link.tInstallF)>1e-6);
  if(changed){if(options.modulusPsi!=null)options.modulusPsi=options.materialCurves?.modulusPsi?undefined:0;if(options.expansionInPer100ft!=null){if(options.materialCurves?.expansion)delete options.expansionInPer100ft;else options.expansionInPer100ft='unavailable';}}
  const p=resolveMaterialProperties(link.material,tempF,tInstall,options);return {ec:p.E_psi===null?null:p.E_psi/1e6,referenceEc:p.referenceE_psi==null?null:p.referenceE_psi/1e6,exp:p.expansionInPer100ft,materialBasis:p,warnings:[...p.warnings,...(changed?['Linked temperature changed; constant supplied properties require a matching temperature or sourced curve.']:[])]};}
 if(row.materialProps)return {ec:row.materialProps.E_psi==null?null:row.materialProps.E_psi/1e6,referenceEc:row.materialProps.referenceE_psi==null?null:row.materialProps.referenceE_psi/1e6,exp:row.materialProps.expansionInPer100ft,materialBasis:row.materialProps,warnings:row.materialProps.warnings??[]};
 const p=resolveMaterialProperties(row.mat,tempF,installF,{rangePolicy:'unavailable'});return {ec:p.E_psi===null?null:p.E_psi/1e6,referenceEc:p.referenceE_psi==null?null:p.referenceE_psi/1e6,exp:p.expansionInPer100ft,warnings:p.warnings,materialBasis:p};
}

function tableIssue(table,key,temperatures,property) {
 const grid=table.temperatures;
 if (!key || !table.values[key]) return `${property} is unavailable for this material.`;
 const outside=temperatures.filter(t=>t<grid[0]||t>grid.at(-1));
 if(outside.length)return `${property} table covers ${grid[0]} to ${grid.at(-1)} °F. Input ${outside.join(' / ')} °F is outside that range.`;
 return `${property} has a gap in the source table at the selected temperatures.`;
}

// Use the resolved properties as the authority. Table metadata explains unavailable values.
export function materialProblems(properties, operatingF, installationF, thermal=true) {
 const basis=properties.materialBasis??properties;
 const E=properties.ec??basis.E_psi;
 const expansion=Object.hasOwn(properties,'exp')?properties.exp:basis.expansionInPer100ft;
 if (!Number.isFinite(operatingF) || thermal&&!Number.isFinite(installationF)) {
  return [{field:!Number.isFinite(operatingF)?'temp':'installTemp',message:thermal?'Enter operating and installation temperatures.':'Enter an operating temperature.'}];
 }
 const messages=[];
 if (!(E>0)) messages.push({field:'mat',message:basis.modulusTableKey?tableIssue(MATERIAL_MODULUS,basis.modulusTableKey,[operatingF],'Elastic modulus'):'Elastic modulus is unavailable for this material and operating temperature.'});
 if (thermal&&!Number.isFinite(expansion)) {
  const message=basis.expansionTableKey?tableIssue(MATERIAL_EXPANSION,basis.expansionTableKey,[operatingF,installationF],'Thermal expansion'):
   basis.modulusTableKey?'This material has no mapped thermal expansion curve.':'Differential thermal expansion is unavailable for this material and temperatures.';
  messages.push({field:'mat',message});
 }
 return messages;
}
