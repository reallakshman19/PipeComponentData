import { PSI_TO_MPA } from '../units.js';
import { MATERIAL_MODULUS, MATERIAL_EXPANSION } from './materialCurves.js';

const curveFor=(table,key,scale=1)=>table.temperatures.map((t,i)=>[t,table.values[key][i]===null?null:table.values[key][i]*scale]);
export const B313_EXPANSION_IN_PER_100FT=Object.freeze({
  'Carbon Steel':curveFor(MATERIAL_EXPANSION,'Carbon Steel Carbon-Moly-Low-Chrome (Through 3Cr-Mo)'),
  'Austenitic Stainless Steel 18 Cr 8 Ni':curveFor(MATERIAL_EXPANSION,'Austenitic Stainless Steels 18Cr-8Ni')
});
export const B313_MODULUS_PSI=Object.freeze({
  'Carbon Steel':curveFor(MATERIAL_MODULUS,'Carbon steels, C ≤ 0.3%',1e6),
  'Austenitic Stainless Steel 18 Cr 8 Ni':curveFor(MATERIAL_MODULUS,'Austenitic steels (TP304, 310, 316, 321, 347)',1e6)
});
export const B313_AMBIENT_EXPANSION_IN_PER_100FT = 0.00;
export const B313_AMBIENT_TEMP_F = 70;

// Explicit compatibility names, not fuzzy grade inference. The material curves are
// repository transcriptions: downstream reports carry the actual table keys.
const CS='Carbon steels, C ≤ 0.3%';
const SS='Austenitic steels (TP304, 310, 316, 321, 347)';
const CEXP='Carbon Steel Carbon-Moly-Low-Chrome (Through 3Cr-Mo)';
const SEXP='Austenitic Stainless Steels 18Cr-8Ni';
const pairs=new Map([
  [CS,CEXP],['Carbon steels, C > 0.3%',CEXP],['Carbon-moly steels',CEXP],
  ['Cr-Mo steels, ½%-2%',CEXP],['Cr-Mo steels, 2¼%-3%',CEXP],
  ['Cr-Mo steels, 5%-9%','5Cr-Mo Through 9Cr-Mo'],[SS,SEXP],
  ['Chromium steels, Cr12%, 17%, 27%','12Cr,  17Cr,  27Cr'],
  ['36% Ni steel (Invar)','Invar 36Ni'],['Gray cast iron','Gray Cast Iron'],
  ['70Cu-30Ni (C71500)','70Cu-30Ni'],['Alloy 400 N04400','UNS N04400 67Ni-30Cu'],
  ['Alloy N10675','UNS N10675'],['Alloy N06035','UNS N06035 Series Ni-Cr-Mo'],
  ['Grades 1, 2, 3, and 7','Titanium Gr. 1,2,3,7, 11,12,16,17'],
  ['Copper (C11000)','Copper and Copper Alloys'],
]);
const aliases=new Map([
  ['carbon steel',CS],['cs',CS],['a106',CS],['a53',CS],['carbon steels, c <= 0.30%',CS],
  ['austenitic stainless steel 18 cr 8 ni',SS],['austenitic stainless steel 18cr-8ni',SS],
  ['ss',SS],['stainless steel',SS],['austenitic stainless steel',SS],
  ['tp304',SS],['tp316',SS],['304',SS],['316',SS],
]);
export function resolveMaterialTableKey(name) {
  if(typeof name!=='string'||!name.trim())return null;
  const n=name.trim();
  if(Object.hasOwn(MATERIAL_MODULUS.values,n))return n;
  return aliases.get(n.toLowerCase())??null;
}
export function resolveExpansionTableKey(name) {
  return pairs.get(resolveMaterialTableKey(name))??null;
}
export function normalizeMaterialKey(name='') {
  const key=resolveMaterialTableKey(name);
  return key===CS?'Carbon Steel':key===SS?'Austenitic Stainless Steel 18 Cr 8 Ni':key;
}
export function interpolateCurve(curve,tempF) {
  if(!Array.isArray(curve)||!curve.length||typeof tempF!=='number'||!Number.isFinite(tempF))return null;
  for(let i=0;i<curve.length;i++){
    const [t,v]=curve[i];
    if(tempF===t)return Number.isFinite(v)?v:null;
    if(i+1===curve.length)break;
    const [t2,v2]=curve[i+1];
    if(tempF>t&&tempF<t2)return Number.isFinite(v)&&Number.isFinite(v2)?v+(tempF-t)*(v2-v)/(t2-t):null;
  }
  return null;
}
export function interpolateMaterialTable(table,key,tempF){
  const row=table?.values?.[key];
  if(!row)return null;
  return interpolateCurve(table.temperatures.map((t,i)=>[t,row[i]]),tempF);
}
export function resolveMaterialThermalProps(material='Carbon Steel',tOperateF=70,tInstallF=70,overrides={}){
  const modulusKey=resolveMaterialTableKey(material);
  const expansionKey=overrides.expansionTableKey??resolveExpansionTableKey(material);
  const opMod=interpolateMaterialTable(MATERIAL_MODULUS,modulusKey,tOperateF);
  const refMod=interpolateMaterialTable(MATERIAL_MODULUS,modulusKey,tInstallF);
  const expOp=interpolateMaterialTable(MATERIAL_EXPANSION,expansionKey,tOperateF);
  const expInst=interpolateMaterialTable(MATERIAL_EXPANSION,expansionKey,tInstallF);
  const E_psi=overrides.modulusPsi??(opMod===null?null:opMod*1e6);
  const referenceE_psi=overrides.referenceModulusPsi??(refMod===null?null:refMod*1e6);
  const expansionInPer100ft=overrides.expansionInPer100ft??(expOp===null||expInst===null?null:expOp-expInst);
  if(!(Number.isFinite(E_psi)&&E_psi>0&&Number.isFinite(expansionInPer100ft)))return null;
  return { materialKey:normalizeMaterialKey(material)??material, modulusTableKey:modulusKey,expansionTableKey:expansionKey,
    E_psi,E_MPa:E_psi*PSI_TO_MPA,referenceE_psi,referenceE_MPa:referenceE_psi===null?null:referenceE_psi*PSI_TO_MPA,
    expansionInPer100ft,thermalStrain:expansionInPer100ft/1200,tOperateF,tInstallF,
    basis:Object.keys(overrides).length?'REPOSITORY_TABLE_WITH_EXPLICIT_OVERRIDE':'REPOSITORY_SPL2_MATERIAL_CURVES' };
}
