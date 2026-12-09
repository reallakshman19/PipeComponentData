export const ALIASES = {
  component: {
    VALVE: ['VALVE', 'VALVES', 'VLV', 'VL'],
    PIPE: ['PIPE', 'PIPES'],
    FLANGE: ['FLANGE', 'FLANGES', 'FLG', 'FL'],
    FITTING: ['FITTING', 'FITTINGS', 'FIT'],
    GASKET: ['GASKET', 'GASKETS', 'GSK'],
    LINE_BLANK: ['LINE BLANK', 'SPECTACLE BLIND', 'FIGURE 8', 'FIGURE-8', 'BLNU'],
    SUPPORT: ['SUPPORT', 'SUPPORTS', 'SUP'],
    REDUCER: ['REDUCER', 'REDUCERS', 'RED'],
    OLET: ['OLET', 'OLETS', 'BRANCH FITTING'],
  },
  valveType: {
    SWING_CHECK: ['SWING CHECK', 'SWING_CHECK', 'SWING'],
    WAFER_CHECK: ['WAFER CHECK', 'WAFER_CHECK', 'DUAL PLATE'],
    BUTTERFLY_LUG: ['BUTTERFLY LUG', 'BUTTERFLY_LUG', 'LUG VALVE'],
    BUTTERFLY_WAFER: ['BUTTERFLY WAFER', 'BUTTERFLY_WAFER'],
    BUTTERFLY: ['BUTTERFLY', 'BFV'],
    CONTROL: ['CONTROL VALVE', 'CONTROL', 'CTRL', 'CV'],
    GATE: ['GATE VALVE', 'GATE', 'GTV', 'GV'],
    GLOBE: ['GLOBE VALVE', 'GLOBE', 'GLV'],
    CHECK: ['CHECK VALVE', 'CHECK', 'NRV', 'NON RETURN', 'NONRETURN'],
    BALL: ['BALL VALVE', 'BALL', 'BV'],
    PLUG: ['PLUG VALVE', 'PLUG'],
  },
  flangeType: {
    WN: ['WELD NECK', 'WELDING NECK', 'WELDNECK', 'WNRF', 'WN'],
    SO: ['SLIP ON', 'SLIPON', 'SORF', 'SO'],
    BLIND: ['BLIND FLANGE', 'BLIND', 'BLRF', 'BL'],
    LJ: ['LAP JOINT', 'LJ'],
  },
  fittingType: {
    ELBOW_90_LR: ['ELBOW 90 LR', '90 LR', '90ELBOW', '90 ELBOW LR', 'EL90LR'],
    ELBOW_90: ['ELBOW 90', '90E', '90 ELBOW', '90 DEG ELBOW', 'LR ELBOW', '90DEG'],
    ELBOW_45: ['ELBOW 45', '45E', '45 ELBOW', '45 DEG ELBOW', '45DEG'],
    TEE_REDUCING: ['REDUCING TEE', 'TEE REDUCING', 'RED TEE'],
    TEE_STRAIGHT: ['EQUAL TEE', 'STRAIGHT TEE', 'TEE STRAIGHT'],
    TEE: ['TEE'],
    CROSS: ['PIPE CROSS', 'SW CROSS', 'THREADED CROSS', 'CROSS'],
    HALF_COUPLING: ['HALF COUPLING', 'HALF_COUPLING'],
    COUPLING: ['FULL COUPLING', 'COUPLING'],
    STREET_ELBOW_90: ['STREET ELBOW 90', '90 STREET ELBOW', 'STREET ELBOW'],
    REDUCER: ['REDUCER'],
    CAP: ['END CAP', 'PIPE CAP', 'CAP'],
    SWAGE_NIPPLE: ['SWAGE NIPPLE','SWAGE_NIPPLE','SWAGE'],
    NIPPLE: ['PIPE NIPPLE','NIPPLE'],
    STUB_END_SHORT: ['SHORT PATTERN STUB END','SHORT STUB END','STUB END SHORT','STUB_END_SHORT'],
    STUB_END_LONG: ['LONG PATTERN STUB END','LONG STUB END','STUB END LONG','STUB_END_LONG'],
    STUB_END: ['STUB END','STUB_END','STUB ENDS'],
    ELBOW_90_SR: ['SHORT RADIUS 90 ELBOW','90 SHORT RADIUS ELBOW','90 ELBOW SR','90 SR ELBOW','SHORT RADIUS ELBOW','ELBOW 90 SR','ELBOW_90_SR'],
    RETURN_180_SR: ['SHORT RADIUS RETURN','180 SHORT RADIUS RETURN','180 RETURN SR','RETURN 180 SR','RETURN_180_SR'],
    RETURN_180_LR: ['LONG RADIUS RETURN','180 LONG RADIUS RETURN','180 RETURN LR','RETURN 180 LR','RETURN_180_LR'],
    RETURN_180: ['180 RETURN','RETURN 180','RETURN','RETURN_180'],
  },
  reducerType: {
    CONCENTRIC: ['CONCENTRIC REDUCER', 'CONCENTRIC', 'CONC', 'CON'],
    ECCENTRIC: ['ECCENTRIC REDUCER', 'ECCENTRIC', 'ECC'],
  },
  oletType: {
    WELDOLET: ['WELDOLET', 'WOL'],
    SOCKOLET: ['SOCKOLET', 'SOL'],
    THREDOLET: ['THREDOLET', 'TOL', 'THREADOLET'],
    ELBOLET: ['ELBOLET', 'EOL'],
    LATROLET: ['LATROLET','LOL'],
  },
  gasketType: {
    RTJ: ['RING TYPE JOINT GASKET', 'RTJ GASKET'],
    SPIRAL_WOUND: ['SPIRAL WOUND', 'SPIRAL', 'SWG'],
    FLAT_RING: ['FLAT RING', 'RING GASKET', 'FLAT'],
  },
  supportKind: {
    SHOE: ['PIPE SHOE', 'SHOE'],
    GUIDE: ['PIPE GUIDE', 'GUIDE'],
  },
  lineBlankType: { FIGURE_8_BLANK: ['FIGURE 8 BLANK', 'FIGURE_8_BLANK', 'SPECTACLE BLIND', 'FIGURE 8'], PADDLE_BLANK:['PADDLE BLANK','PADDLE_BLANK'], PADDLE_SPACER:['PADDLE SPACER','PADDLE_SPACER'] },
  endType: {
    FLANGED: ['FLANGED', 'FLG', 'FL'],
    WAFER: ['WAFER'],
    LUG: ['LUG'],
    'BUTT-WELD': ['BUTT WELD', 'BUTTWELD', 'BW', 'B W', 'B/W'],
    'SOCKET-WELD': ['SOCKET WELD', 'SOCKETWELD', 'SW', 'S W', 'S/W'],
    THREADED: ['THREADED', 'THREAD', 'THD', 'NPT', 'SCRD'],
  },
  facing: {
    NA: ['NA', 'N/A'],
    RF: ['RAISED FACE', 'RF'],
    RTJ: ['RING TYPE JOINT', 'RING JOINT', 'RTJ'],
    FF: ['FLAT FACE', 'FF'],
  },
  classRating: {
    150: ['CLASS 150', 'CLASS150', 'CL 150', 'CL150', '150#', '150LB', '150'],
    300: ['CLASS 300', 'CLASS300', 'CL 300', 'CL300', '300#', '300LB', '300'],
    400: ['CLASS 400', 'CLASS400', 'CL 400', 'CL400', '400#', '400LB', '400'],
    600: ['CLASS 600', 'CLASS600', 'CL 600', 'CL600', '600#', '600LB', '600'],
    900: ['CLASS 900', 'CLASS900', 'CL 900', 'CL900', '900#', '900LB', '900'],
    1500: ['CLASS 1500', 'CLASS1500', 'CL 1500', 'CL1500', '1500#', '1500LB', '1500'],
    2500: ['CLASS 2500', 'CLASS2500', 'CL 2500', 'CL2500', '2500#', '2500LB', '2500'],
  },
  schedule: {
    '5S': ['SCH 5S', 'SCH5S', '5S'],
    '10S': ['SCH 10S', 'SCH10S', '10S'],
    '40S': ['SCH 40S', 'SCH40S', '40S'],
    '80S': ['SCH 80S', 'SCH80S', '80S'],
    SCH5: ['SCHEDULE 5', 'SCH 5', 'SCH5'],
    SCH10: ['SCHEDULE 10', 'SCH 10', 'SCH10'],
    SCH20: ['SCHEDULE 20', 'SCH 20', 'SCH20'],
    SCH30: ['SCHEDULE 30', 'SCH 30', 'SCH30'],
    SCH40: ['SCHEDULE 40', 'SCH 40', 'SCH40'],
    SCH60: ['SCHEDULE 60', 'SCH 60', 'SCH60'],
    SCH80: ['SCHEDULE 80', 'SCH 80', 'SCH80'],
    SCH100: ['SCHEDULE 100', 'SCH 100', 'SCH100'],
    SCH120: ['SCHEDULE 120', 'SCH 120', 'SCH120'],
    SCH140: ['SCHEDULE 140', 'SCH 140', 'SCH140'],
    SCH160: ['SCHEDULE 160', 'SCH 160', 'SCH160'],
    STD: ['STANDARD', 'SCHSTD', 'SCH STD', 'STD'],
    XS: ['EXTRA STRONG', 'SCHXS', 'SCH XS', 'XS'],
    XXS: ['DOUBLE EXTRA STRONG', 'SCHXXS', 'SCH XXS', 'XXS'],
    3000: ['CLASS 3000', 'CL 3000', '3000#', '3000LB', '3000'],
    6000: ['CLASS 6000', 'CL 6000', '6000#', '6000LB', '6000'],
  },
};

export function findCanonicalMatch(groupName, query) {
  const group = ALIASES[groupName] ?? {};
  const padded = ` ${query} `;
  let best = null;
  for (const [canonical, aliases] of Object.entries(group)) {
    for (const alias of aliases) {
      if (padded.includes(` ${alias} `) && (!best || alias.length > best.len)) {
        best = { canonical, alias, len: alias.length };
      }
    }
  }
  return best;
}

export function findCanonical(groupName, query) { return findCanonicalMatch(groupName, query)?.canonical; }
