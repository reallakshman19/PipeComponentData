export function valueFromPaths(row = {}, ...paths) {
  const match = firstPathValue(row, paths);
  return match ? match.value : null;
}

export function dimensionFacts(row = {}) {
  const specs = [
    ['F2F RF', 'faceToFaceRfMm', 'faceToFaceMm', 'dimensions.faceToFaceRfMm', 'dimensions.faceToFaceMm'],
    ['F2F RTJ', 'faceToFaceRtjMm', 'dimensions.faceToFaceRtjMm'],
    ['BW length', 'buttWeldLengthMm', 'dimensions.buttWeldLengthMm'],
    ['Height', 'heightMm', 'dimensions.heightMm'],
    ['HW dia', 'handwheelDiaMm', 'dimensions.handwheelDiaMm'],
    ['RTJ add', 'rtjAddLengthMm', 'dimensions.rtjAddLengthMm'],
    ['Gap', 'gapMm', 'dimensions.gapMm'],
    ['OD', 'odMm', 'flangeOdMm', 'outerDiaMm', 'outerDiameterMm', 'flangeOuterDiameterMm', 'dimensions.odMm', 'dimensions.flangeOdMm', 'dimensions.outerDiaMm', 'dimensions.outerDiameterMm', 'dimensions.flangeOuterDiameterMm'],
    ['ID', 'idMm', 'innerDiaMm', 'innerDiameterMm', 'dimensions.idMm', 'dimensions.innerDiaMm', 'dimensions.innerDiameterMm'],
    ['Bore', 'boreMm', 'soBoreMm', 'dimensions.boreMm', 'dimensions.soBoreMm'],
    ['Wall / Thk', 'wallMm', 'wallThicknessMm', 'thicknessMm', 'thkMm', 'flangeThicknessMm', 'blindThicknessMm', 'lineBlankThicknessMm', 'dimensions.wallMm', 'dimensions.wallThicknessMm', 'dimensions.thicknessMm', 'dimensions.thkMm', 'dimensions.flangeThicknessMm', 'dimensions.blindThicknessMm', 'dimensions.lineBlankThicknessMm'],
    ['Pitch dia', 'pitchDiaMm', 'dimensions.pitchDiaMm'],
    ['Landing ID', 'landingIdMm', 'dimensions.landingIdMm'],
    ['Landing OD', 'landingOdMm', 'dimensions.landingOdMm'],
    ['Web width', 'webWidthMm', 'dimensions.webWidthMm'],
    ['Web thickness', 'webThicknessMm', 'dimensions.webThicknessMm'],
    ['Width', 'widthMm', 'dimensions.widthMm'],
    ['RF dia', 'rfDiaMm', 'raisedFaceDiaMm', 'raisedFaceDiameterMm', 'dimensions.rfDiaMm', 'dimensions.raisedFaceDiaMm', 'dimensions.raisedFaceDiameterMm'],
    ['RF height', 'rfHeightMm', 'dimensions.rfHeightMm'],
    ['Raised Face', 'raisedFaceMm', 'raisedFaceHeightMm', 'dimensions.raisedFaceMm', 'dimensions.raisedFaceHeightMm'],
    ['PCD', 'pcdMm', 'boltCircleMm', 'dimensions.pcdMm', 'dimensions.boltCircleMm'],
    ['Bolt count', 'boltCount', 'dimensions.boltCount', 'bolting.boltCount'],
    ['Bolt size', 'boltSizeMm', 'boltSize', 'isoBoltSizeMm', 'dimensions.boltSizeMm', 'dimensions.boltSize', 'bolting.boltSizeMm'],
    ['Paddle Length', 'paddleLengthMm', 'handleLengthMm', 'dimensions.paddleLengthMm', 'dimensions.handleLengthMm'],
    ['C-E', 'centerToEndMm', 'ctrToEndMm', 'dimensions.centerToEndMm'],
    ['Female C-E', 'dimensions.femaleCenterToEndMm'],
    ['Male C-E', 'dimensions.maleCenterToEndMm'],
    ['Dev. len', 'developedLengthMm', 'devLenMm', 'dimensions.developedLengthMm'],
    ['Over cap', 'overCapMm', 'overallCapMm', 'dimensions.overCapMm', 'dimensions.overallCapMm'],
    ['Over cap E1', 'overCapE1Mm', 'dimensions.overCapE1Mm'],
    ['Branch C to E', 'branchCenterToEndMm', 'dimensions.branchCenterToEndMm'],
    ['Angle', 'angleDeg', 'dimensions.angleDeg'],
    ['Radius', 'radiusMm', 'dimensions.radiusMm'],
    ['Large OD', 'largeEndOdMm', 'dimensions.largeEndOdMm'],
    ['Small OD', 'smallEndOdMm', 'dimensions.smallEndOdMm'],
    ['Overall length', 'overallLengthMm', 'dimensions.overallLengthMm'],
    ['Height A', 'heightAMm', 'dimensions.heightAMm'],
    ['Hole', 'holeMm', 'dimensions.holeMm'],
    ['Socket OD', 'socketOdMm', 'dimensions.socketOdMm'],
    ['Socket bore', 'socketBoreMm', 'dimensions.socketBoreMm'],
    ['Socket depth', 'socketDepthMm', 'dimensions.socketDepthMm'],
    ['Inner bore', 'innerBoreMm', 'dimensions.innerBoreMm'],
    ['Thread length', 'threadLengthMm', 'dimensions.threadLengthMm'],
    ['Thread pitch', 'threadPitchMm', 'dimensions.threadPitchMm'],
    ['Hub dia', 'hubXMm', 'dimensions.hubXMm'],
    ['Weld dia', 'weldDiaMm', 'dimensions.weldDiaMm'],
    ['WN length', 'wnLengthMm', 'dimensions.wnLengthMm'],
    ['RTJ RF dia', 'rtjRfDiaMm', 'dimensions.rtjRfDiaMm'],
    ['RTJ RF height', 'rtjRfHeightMm', 'dimensions.rtjRfHeightMm'],
    ['Diaphragm dia', 'diaphragmDiaMm', 'dimensions.diaphragmDiaMm'],
    ['Side HW standout', 'sideHandwheelStandoutMm', 'dimensions.sideHandwheelStandoutMm'],
    ['Side HW dia', 'sideHandwheelDiaMm', 'dimensions.sideHandwheelDiaMm'],
    ['BW short', 'buttWeldShortMm', 'dimensions.buttWeldShortMm'],
    ['Overall height', 'overallHeightMm', 'dimensions.overallHeightMm'],
    ['Bolt PCD', 'boltPcdMm', 'dimensions.boltPcdMm'],
    ['Mating bore', 'matingFlangeBoreMm', 'dimensions.matingFlangeBoreMm'],
    ['Center to Center', 'centerToCenterMm', 'dimensions.centerToCenterMm'],
  ];
  return specs.map(([label, ...paths]) => {
    const match = firstPathValue(row, paths);
    // Existing normalized socket-weld packs use odMm for the original SocketDia column.
    // Preserve the stored path for compatibility; never present a socket bore as body OD.
    const sourceColumn = match && readPath(row, match.path)?.sourceColumn;
    const display = label === 'OD' && row.endType === 'SOCKET_WELD' && sourceColumn === 'SocketDia' ? 'Socket dia' : label;
    return makeFact(display, match, unitFor(display));
  }).filter(Boolean);
}

export function weightFacts(row = {}) {
  const specs = [
    ['Weight', 'weightKg', 'kg', 'weights.weightKg', 'weights.kg'],
    ['RF/RTJ weight', 'rfRtjKg', 'weights.rfRtjKg'],
    ['BW weight', 'buttWeldKg', 'weights.buttWeldKg'],
    ['Wafer wt', 'waferKg', 'weights.waferKg'],
    ['Weight / m', 'weightKgPerM', 'weights.weightKgPerM', 'weights.kgPerM', 'weights.emptyPipeKgPerM', 'weights.pipeKgPerM'],
  ];
  return specs.map(([label, ...paths]) => makeFact(label, firstPathValue(row, paths), label === 'Weight / m' ? 'kg/m' : 'kg')).filter(Boolean);
}

export function firstDimensionText(row = {}) {
  const fact = dimensionFacts(row)[0];
  return fact ? `${fact.label} ${formatFact(fact)}` : '—';
}

export function firstWeightText(row = {}) {
  const fact = weightFacts(row)[0];
  return fact ? formatFact(fact) : '—';
}

export function formatDimensionValue(value) {
  return formatValue(unwrap(value), 'mm');
}

export function formatWeightValue(value) {
  return formatValue(unwrap(value), 'kg');
}

export function formatFact(fact) {
  if (!fact || fact.value == null || fact.value === '') return '—';
  const val = cleanNumber(fact.value);
  return fact.unit ? `${val} ${fact.unit}` : String(val);
}

function makeFact(label, match, unit) {
  if (!match || match.value == null || match.value === '') return null;
  return { label, value: cleanNumber(match.value), unit, path: match.path };
}

function unitFor(label) {
  if (label === 'Bolt count') return 'bolts';
  if (label === 'Angle') return 'deg';
  return 'mm';
}

function firstPathValue(row, paths = []) {
  for (const path of paths) {
    const value = unwrap(readPath(row, path));
    if (value !== '' && value != null) return { value, path };
  }
  return null;
}

function readPath(row, path) {
  let value = row;
  for (const part of String(path).split('.')) value = value?.[part];
  return value;
}

function unwrap(value) {
  if (value && typeof value === 'object' && 'value' in value) return value.value;
  return value;
}

function cleanNumber(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round((value + Number.EPSILON * Math.sign(value)) * 1000) / 1000;
  }
  return value;
}

function formatValue(value, unit) {
  return value == null || value === '' ? '—' : `${cleanNumber(value)} ${unit}`;
}
