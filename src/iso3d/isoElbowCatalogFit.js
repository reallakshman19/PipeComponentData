import { readIsoCatalogMeasure, isoCatalogComponentMass } from './isoCatalogDimensions.js';
import { extractSpecBindingFromRow } from './isoCatalogBinding.js';

export function isoElbowRowAngle(row) {
  const subtype=String(row?.subtype??row?.type??'').toUpperCase();
  return row && (readIsoCatalogMeasure(row,['angleDeg'])??Number(subtype.match(/(?:^|[\s_-])(45|90|180)(?:$|[\s_-])/)?.[1]));
}

export function isoElbowCatalogFit(row,angle,od,wall,pipeRows=[]) {
  const subtype=String(row?.subtype??row?.type??'').toUpperCase();
  if (!/^ELBOW/.test(subtype) || row.catalogIdentityConflict) return {error:'Choose a unique PipeSpec elbow.'};
  const degrees=isoElbowRowAngle(row), turn=Number((angle*180/Math.PI).toFixed(3));
  if (!Number.isFinite(angle) || ![45,90].includes(degrees) || Math.abs(degrees-angle*180/Math.PI)>.01) {
    return {error:`This corner turns ${turn}°. Choose a PipeSpec elbow that matches the turn.`};
  }
  const end=String(row.endType??row.endConnection??'').toUpperCase();
  if (/THREAD|SOCKET/.test(end+' '+row.id) || row.dimensions?.socketDepthMm || row.dimensions?.threadLengthMm) {
    return {error:`The ${degrees}° angle matches. Threaded and socket-weld elbows need connection-specific takeout geometry. Choose a butt-weld row for this preview.`};
  }
  const section=extractSpecBindingFromRow(row,{pipeRows});
  if (!Number.isFinite(od) || !Number.isFinite(wall) || !section.ok || !['catalogue','matchedPipe'].includes(section.patch.sectionBasis) ||
      Math.abs(section.patch.odMm-od)>1 || Math.abs(section.patch.wallMm-wall)>.1) {
    return {error:'The PipeSpec elbow needs verified OD and wall matching both pipes.'};
  }
  const tangent=readIsoCatalogMeasure(row,['centerToEndMm','c2eMm','c2e_mm']);
  if (!tangent) return {error:'The selected PipeSpec elbow has no verified center-to-end dimension.'};
  const radius=tangent/Math.tan(angle/2), given=readIsoCatalogMeasure(row,['bendRadiusMm','radiusMm']);
  if (given && Math.abs(given-radius)>.5) return {error:'The catalogued bend radius and tangent takeout disagree.'};
  return {radius,tangent,catalogRowId:row.id,subtype,massKg:isoCatalogComponentMass(row)};
}
