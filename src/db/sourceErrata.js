export const SOURCE_ERRATA_OVERRIDES = Object.freeze([
  {
    id: 'ERR-VALVE-CONTROL-UNIT-SCALE',
    target: 'valves-control-expanded.json / valves.json',
    sources: ['VLV4600.csv', 'VLV4900.csv', 'VLV41500.csv', 'VLV42500.csv'],
    rule: 'Only VLV4300.csv stores Control Valve dimensions in inches; CL 600/900/1500/2500 are already millimeters and must use unitScale=1.',
  },
  {
    id: 'ERR-OLET-TOL3000-NPS3',
    target: 'olets-thredolet.json',
    sources: ['docs/Pipedata/Database/Wbol/TOL3000.csv'],
    rowKey: 'OLET|THREDOLET|NPS3|3000',
    field: 'dimensions.socketOdMm',
    rawValue: 10478,
    correctedValue: 104.78,
    rule: 'Missing decimal point in raw TOL3000.csv row 12 (OD 2 = 4.125 in = 104.78 mm).',
  },
  {
    id: 'ERR-PIPE-1-8-STD',
    target: 'pipes.json / pipes-expanded.json',
    sources: ['Database/Pipe/pipestd.csv', 'docs/Pipedata/Database/Piwt/B36-10 2004.csv'],
    rowKey: 'PIPE|NPS0+1/8|SCHSTD',
    field: 'wallMm,idMm',
    rawValue: { wallMm: 1.24, idMm: 8.5873 },
    correctedValue: { wallMm: 1.73, idMm: 6.84 },
    rule: 'ASME B36.10M 1/8" STD wall is 1.73 mm -> ID = 10.3 - 2*1.73 = 6.84 mm (matches B36-10 2004.csv).',
  },
  {
    id: 'ERR-PIPE-1-8-XS',
    target: 'pipes.json / pipes-expanded.json',
    sources: ['Database/Pipe/PIPEXS.csv'],
    rowKey: 'PIPE|NPS0+1/8|SCHXS',
    field: 'wallMm',
    rawValue: 1.24,
    correctedValue: 2.41,
    rule: 'PIPEXS.csv already has ID=5.48 mm matching wall 2.41 mm (10.3 - 2*2.41); wall cell had 1.24 typo.',
  },
  {
    id: 'ERR-PIPE-5S',
    target: 'pipes.json / pipes-expanded.json',
    sources: ['Database/Pipe/pipe5s.csv'],
    rowKeys: ['PIPE|NPS0+1/4|SCH5S', 'PIPE|NPS0+3/8|SCH5S'],
    rule: 'Fix 1x wall subtraction typo on 1/4" & 3/8" 5S IDs (11.30 / 14.70) and negative MofI (-0.01 -> 0). PIPE|NPS22|SCH80S keeps raw idMm=559 so projectPipeEngineeringRow flags it PARTIAL.',
  },
  {
    id: 'ERR-FITTING-45ELBOW5-NPS14',
    target: 'fittings.json',
    sources: ['docs/Pipedata/Database/Ftbw/45Elbow5.csv'],
    rowKey: 'FITTING|ELBOW_45|NPS14|SCH5|METRIC',
    field: 'dimensions.odMm',
    rawValue: 356.39375,
    correctedValue: 356,
    rule: 'ASME B16.9 NPS 14 OD matches 356 mm across all sibling fitting schedules; round arc length to 2 decimals.',
  },
  {
    id: 'ERR-VALVE-VLV2600-RTJ-ADD',
    target: 'valves-globe-expanded.json / valves.json',
    sources: ['docs/Pipedata/Database/Vlfl/VLV2600.csv'],
    rowKey: 'VALVE|GLOBE|FLANGED|NPS0+1/2|CL600|RF',
    field: 'dimensions.rtjAddLengthMm',
    rawValue: -2,
    correctedValue: null,
    rule: 'Raw sheet artifact RTJ(163)-RF(165)=-2 cannot be a negative physical length; mark UNAVAILABLE.',
  },
]);

export function roundDim(value, decimals = 3) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return value;
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON * Math.sign(value)) * factor) / factor;
}

export function sanitizeOletNumericValue(oletType, nps, scheduleOrRating, field, val) {
  if (val == null || !Number.isFinite(val)) return val;
  if (oletType === 'THREDOLET' && String(nps) === '3' && String(scheduleOrRating) === '3000' && field === 'OD 2' && val === 10478) {
    return 104.78;
  }
  return roundDim(val, 3);
}

export function sanitizeFittingField(subtype, nps, source, field, val) {
  if (val == null || !Number.isFinite(val)) return val;
  if (subtype === 'ELBOW_45' && String(nps) === '14' && String(source).includes('45Elbow5.csv') && field === 'odMm' && Math.abs(val - 356.39375) < 0.001) {
    return 356;
  }
  return roundDim(val, 3);
}

export function sanitizePipeRow(row) {
  const next = { ...row };
  if (next.id === 'PIPE|NPS0+1/8|SCHSTD' && next.wallMm === 1.24) {
    next.wallMm = 1.73;
    next.idMm = 6.84;
  } else if (next.id === 'PIPE|NPS0+1/8|SCHXS' && next.wallMm === 1.24 && next.idMm === 5.48) {
    next.wallMm = 2.41;
  } else if (next.id === 'PIPE|NPS0+1/4|SCH5S') {
    if (next.idMm === 12.5) next.idMm = 11.3;
    if (next.momentOfInertiaSource < 0) next.momentOfInertiaSource = 0;
  } else if (next.id === 'PIPE|NPS0+3/8|SCH5S' && next.idMm === 15.9) {
    next.idMm = 14.7;
  }
  for (const k of ['odMm', 'wallMm', 'halfOdMm', 'idMm', 'weightKgPerM', 'weightWithWaterKgPerM', 'momentOfInertiaSource']) {
    if (typeof next[k] === 'number') next[k] = roundDim(next[k], 3);
  }
  return next;
}
