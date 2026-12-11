import { resolveMaterialProperties } from '../props/materialProps.js';

export function resolveRackLoopMaterial(line, settings={}) {
  const material=line.material??settings.material??'Carbon Steel';
  const operatingF=line.tOperate??settings.tOperate;
  const installationF=line.tInstall??settings.tInstall??70;
  const properties=resolveMaterialProperties(material,operatingF,installationF,{
    allowFamilyScreening:line.allowFamilyScreening??settings.allowFamilyScreening,
    rangePolicy:line.materialRangePolicy??settings.materialRangePolicy,
    materialCurves:line.materialCurves??settings.materialCurves?.[material],
    modulusPsi:line.modulusPsi??line.materialProps?.modulusPsi,
    expansionInPer100ft:line.expansionInPer100ft??line.materialProps?.expansionInPer100ft,
  });
  return {operatingF,installationF,properties};
}
