const positive=x=>x!=null&&x!==''&&typeof x!=='boolean'&&Number.isFinite(Number(x))&&Number(x)>0;
export function homogeneousFitDensity(settings={}){
 const {gasMassKgHr:mg,liquidMassKgHr:ml,gasDensityKgM3:rg,liquidDensityKgM3:rl}=settings;
 return [mg,ml,rg,rl].every(positive)?(Number(mg)+Number(ml))/(Number(mg)/Number(rg)+Number(ml)/Number(rl)):null;
}
// Hydrotest and empty mass ownership remain independent of operating FIT inputs.
export function operatingFitDensity(input){
 const settings=input.fitCases?.OPERATING??{};
 const selected=(input.gravityCase??'OPERATING')==='OPERATING'&&settings.phase==='MULTIPHASE'&&settings.structuralDensityBasis==='HOMOGENEOUS';
 return {selected,density:selected?homogeneousFitDensity(settings):null};
}
