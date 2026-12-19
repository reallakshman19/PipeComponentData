import { resolveSourceProperty } from './solvers/engine/props/engineeringData.js';

export const ISO_EXP_BASIS = '1.25 × (Sc + Sh)';
export const ISO_CASE_ALLOWABLE_FIELDS = ['coldAllowableMPa','hotAllowableMPa','hot2AllowableMPa'];
const positive = value => Number.isFinite(value) && value>0;

export function resolveIsoSc(seg,registry,coldTemperature) {
  const m=seg.meta??{};
  const temperatureF=coldTemperature??(Number.isFinite(m.tInstall)?m.tInstall:null);
  if (positive(m.coldAllowableMPa)) {
    const reference=m.caseAllowableSource?.trim();
    return {value:m.coldAllowableMPa,basis:'USER_ENTERED',temperatureF,source:reference??null,
      warning:reference?null:'Sc was entered without a source reference.'};
  }
  const selected=m.scMaterialId && m.scMaterialBasis===(seg.material ?? null) ? m.scMaterialId : seg.material;
  const matched=resolveSourceProperty(registry,selected,'basicAllowable',temperatureF,
    m.pipe?.wall_mm??seg.thickness,{type:seg.type,odMm:m.pipe?.od_mm??seg.diameter});
  if (positive(matched?.value) && matched.source.accessBasis!=='REPOSITORY_UNRECONCILED' &&
      (!m.codeEdition || matched.codeEdition===m.codeEdition)) {
    return {...matched,basis:'MAPPED'};
  }
  return {value:null,basis:'UNASSESSED',temperatureF,
    warning:'Sc unavailable. Set installation temperature and match a sourced material, or enter Sc with a reference.'};
}

export function isoCaseAllowables(segments,registry,caseId,profile) {
  return Object.fromEntries(segments.map(seg=>{
    const op2=['OPE2','SUS2','EXP2','EXP12'].includes(caseId);
    const sc=resolveIsoSc(seg,registry,op2?(profile?.memberOverrides?.[seg.id]?.tInstall??profile?.tInstall):null), m=seg.meta??{};
    const hot=op2?m.hot2AllowableMPa:m.hotAllowableMPa;
    const sh=positive(hot)?{value:hot,basis:'USER_ENTERED',source:m.caseAllowableSource??null}
      : {value:sc.value,basis:sc.value==null?'UNASSESSED':'SC_FALLBACK'};
    const range=caseId.startsWith('EXP');
    const warnings=[];
    let value=sh.value, equation=null;
    if (caseId==='HYD') {
      value=positive(profile?.allowableMPa) && profile?.allowableSource ? profile.allowableMPa : null;
      if (value==null) warnings.push('Enter a test allowable and source to assess HYD utilization.');
    } else {
      if (sh.basis==='SC_FALLBACK') warnings.push('Sh assumed equal to Sc. Enter the hot allowable.');
      if ((range || !positive(hot)) && sc.warning) warnings.push(sc.warning);
      if (range) {
        equation=ISO_EXP_BASIS;
        value=positive(sc.value)&&positive(sh.value)?1.25*(sc.value+sh.value):null;
      }
      if (positive(hot) && !sh.source) warnings.push('Sh was entered without a source reference.');
    }
    return [seg.id,{value,sc,sh,equation,warnings,testSource:caseId==='HYD'?profile?.allowableSource??null:null,
      provisional:value!=null && warnings.length>0}];
  }));
}
