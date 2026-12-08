export const DXF_FIXTURE_CASES = [
  {
    code: 'Pipe1', family: 'PIPE', label: 'Pipe by Schedule (NPS 4 SCH 40)',
    populated: { id: 'PIPE|NPS4|SCH40', componentType: 'PIPE', subtype: 'PIPE', nps: '4', dn: 100, schedule: '40', odMm: 114.3, idMm: 102.26, wallMm: 6.02, weightKgPerM: 16.07 },
    missing: { id: 'PIPE|NPS0+1/8|SCH5|MISSING', componentType: 'PIPE', subtype: 'PIPE', nps: '0+1/8', dn: 6, schedule: '5', odMm: 10.3, idMm: null, wallMm: null, weightKgPerM: null },
  },
  {
    code: 'Vlfl1', family: 'VALVE', label: 'Gate Valve (Flanged RF vs NPS22 Missing RF)',
    populated: { id: 'VALVE|GATE|FLANGED|NPS4|CL150|RF', componentType: 'VALVE', valveType: 'GATE', endType: 'FLANGED', facing: 'RF', classRating: '150', nps: '4', dimensions: { faceToFaceRfMm: { value: 229 }, heightMm: { value: 520 }, handwheelDiaMm: { value: 250 } } },
    missing: { id: 'VALVE|GATE|FLANGED|NPS22|CL150|RF', componentType: 'VALVE', valveType: 'GATE', endType: 'FLANGED', facing: 'RF', classRating: '150', nps: '22', dimensions: { faceToFaceRfMm: { value: null }, buttWeldLengthMm: { value: 762 }, heightMm: { value: 2400 } } },
  },
  {
    code: 'Vlfl2', family: 'VALVE', label: 'Globe Valve (Flanged RF vs Null F2F)',
    populated: { id: 'VALVE|GLOBE|FLANGED|NPS4|CL150|RF', componentType: 'VALVE', valveType: 'GLOBE', endType: 'FLANGED', facing: 'RF', classRating: '150', nps: '4', dimensions: { faceToFaceRfMm: { value: 292 }, heightMm: { value: 440 }, handwheelDiaMm: { value: 250 } } },
    missing: { id: 'VALVE|GLOBE|FLANGED|NPS4|CL150|RF|MISSING', componentType: 'VALVE', valveType: 'GLOBE', endType: 'FLANGED', facing: 'RF', classRating: '150', nps: '4', dimensions: { faceToFaceRfMm: { value: null } } },
  },
  {
    code: 'Vlfl3', family: 'VALVE', label: 'Ball Valve (Flanged RF vs Null F2F)',
    populated: { id: 'VALVE|BALL|FLANGED|NPS4|CL150|RF', componentType: 'VALVE', valveType: 'BALL', endType: 'FLANGED', facing: 'RF', classRating: '150', nps: '4', dimensions: { faceToFaceRfMm: { value: 229 }, heightMm: { value: 210 } } },
    missing: { id: 'VALVE|BALL|FLANGED|NPS4|CL150|RF|MISSING', componentType: 'VALVE', valveType: 'BALL', endType: 'FLANGED', facing: 'RF', classRating: '150', nps: '4', dimensions: { faceToFaceRfMm: { value: null } } },
  },
  {
    code: 'Vlfl4', family: 'VALVE', label: 'Control Valve (CL150 F2F vs All-Null Small NPS)',
    populated: { id: 'VALVE|CONTROL|FLANGED|NPS2|CL150|RF', componentType: 'VALVE', valveType: 'CONTROL', endType: 'FLANGED', facing: 'RF', classRating: '150', nps: '2', dimensions: { faceToFaceRfMm: { value: 254 }, heightMm: { value: 410 }, diaphragmDiaMm: { value: 280 } } },
    missing: { id: 'VALVE|CONTROL|FLANGED|NPS0+1/4|CL150|RF', componentType: 'VALVE', valveType: 'CONTROL', endType: 'FLANGED', facing: 'RF', classRating: '150', nps: '0+1/4', dimensions: {} },
  },
  {
    code: 'Vlfl5', family: 'VALVE', label: 'Swing Check Valve (Flanged RF vs Null F2F)',
    populated: { id: 'VALVE|SWING_CHECK|FLANGED|NPS4|CL150|RF', componentType: 'VALVE', valveType: 'SWING_CHECK', endType: 'FLANGED', facing: 'RF', classRating: '150', nps: '4', dimensions: { faceToFaceRfMm: { value: 292 }, heightMm: { value: 210 } } },
    missing: { id: 'VALVE|SWING_CHECK|FLANGED|NPS4|CL150|RF|MISSING', componentType: 'VALVE', valveType: 'SWING_CHECK', endType: 'FLANGED', facing: 'RF', classRating: '150', nps: '4', dimensions: { faceToFaceRfMm: { value: null } } },
  },
  {
    code: 'Vlfl6', family: 'VALVE', label: 'Wafer Check Valve (WAFER vs Null F2F)',
    populated: { id: 'VALVE|WAFER_CHECK|WAFER|NPS2|CL150|NA', componentType: 'VALVE', valveType: 'WAFER_CHECK', endType: 'WAFER', facing: 'NA', classRating: '150', nps: '2', dimensions: { faceToFaceMm: { value: 60 }, outerDiaMm: { value: 104.8 } } },
    missing: { id: 'VALVE|WAFER_CHECK|WAFER|NPS2|CL150|NA|MISSING', componentType: 'VALVE', valveType: 'WAFER_CHECK', endType: 'WAFER', facing: 'NA', classRating: '150', nps: '2', dimensions: { faceToFaceMm: { value: null } } },
  },
  {
    code: 'Vlfl7', family: 'VALVE', label: 'Butterfly Wafer Valve (WAFER vs Null F2F)',
    populated: { id: 'VALVE|BUTTERFLY_WAFER|WAFER|NPS3|CL150|NA', componentType: 'VALVE', valveType: 'BUTTERFLY_WAFER', endType: 'WAFER', facing: 'NA', classRating: '150', nps: '3', dimensions: { faceToFaceMm: { value: 48 }, overallHeightMm: { value: 254 } } },
    missing: { id: 'VALVE|BUTTERFLY_WAFER|WAFER|NPS3|CL150|NA|MISSING', componentType: 'VALVE', valveType: 'BUTTERFLY_WAFER', endType: 'WAFER', facing: 'NA', classRating: '150', nps: '3', dimensions: { faceToFaceMm: { value: null } } },
  },
  {
    code: 'Flan1', family: 'FLANGE', label: 'Weld Neck Flange B16.5 (NPS 4 vs NPS 0+1/4 Partial)',
    populated: { id: 'FLANGE|WN|NPS4|CL150|METRIC', componentType: 'FLANGE', subtype: 'WN', standard: 'ASME B16.5', classRating: '150', nps: '4', flangeOdMm: 230, flangeThicknessMm: 22.3, rfDiaMm: 157.2, rfHeightMm: 2, pcdMm: 190.5, boltCount: 8, isoBoltSizeMm: 16, weldDiaMm: 114.3, hubXMm: 135, wnLengthMm: 75, weightKg: 6.8 },
    missing: { id: 'FLANGE|WN|NPS0+1/4|CL150|METRIC', componentType: 'FLANGE', subtype: 'WN', standard: 'ASME B16.5', classRating: '150', nps: '0+1/4', weldDiaMm: 13.7 },
  },
  {
    code: 'Flan2', family: 'FLANGE', label: 'Slip-On Flange B16.5',
    populated: { id: 'FLANGE|SO|NPS4|CL150|METRIC', componentType: 'FLANGE', subtype: 'SO', standard: 'ASME B16.5', classRating: '150', nps: '4', flangeOdMm: 230, flangeThicknessMm: 22.3, rfDiaMm: 157.2, rfHeightMm: 2, pcdMm: 190.5, soBoreMm: 116.1, hubXMm: 135, wnLengthMm: 33 },
    missing: { id: 'FLANGE|SO|MISSING', componentType: 'FLANGE', subtype: 'SO', standard: 'ASME B16.5', nps: '4' },
  },
  {
    code: 'Flan3', family: 'FLANGE', label: 'Blind Flange B16.5',
    populated: { id: 'FLANGE|BLIND|NPS4|CL150|METRIC', componentType: 'FLANGE', subtype: 'BLIND', standard: 'ASME B16.5', classRating: '150', nps: '4', flangeOdMm: 230, blindThicknessMm: 22.3, rfDiaMm: 157.2, rfHeightMm: 2, pcdMm: 190.5, boltCount: 8, weightKg: 7.7 },
    missing: { id: 'FLANGE|BLIND|MISSING', componentType: 'FLANGE', subtype: 'BLIND', standard: 'ASME B16.5', nps: '4' },
  },
  {
    code: 'FLAP1', family: 'FLANGE', label: 'Series B Weld Neck Flange (ASME B16.47 Series B)',
    populated: { id: 'FLANGE|WN|NPS30|SERIESB|TEST', componentType: 'FLANGE', subtype: 'WN', standard: 'ASME B16.47 Series B', classRating: '150', nps: '30', flangeOdMm: 930, flangeThicknessMm: 75, rfDiaMm: 857, rfHeightMm: 2, pcdMm: 889, boltCount: 28, weldDiaMm: 762, hubXMm: 800 },
    missing: { id: 'FLANGE|WN|SERIESB|MISSING', componentType: 'FLANGE', subtype: 'WN', standard: 'ASME B16.47 Series B', nps: '30' },
  },
  {
    code: 'Ftbw1', family: 'FITTING', label: 'BW 45 deg Elbow',
    populated: { id: 'FITTING|ELBOW_45|NPS4|SCH40|METRIC', componentType: 'FITTING', subtype: 'ELBOW_45', nps: '4', schedule: '40', dimensions: { odMm: { value: 114.3 }, centerToEndMm: { value: 64 } } },
    missing: { id: 'FITTING|ELBOW_45|MISSING', componentType: 'FITTING', subtype: 'ELBOW_45', nps: '4', dimensions: {} },
  },
  {
    code: 'Ftbw2', family: 'FITTING', label: 'BW 90 deg Elbow',
    populated: { id: 'FITTING|ELBOW_90|NPS4|SCH80|METRIC', componentType: 'FITTING', subtype: 'ELBOW_90', nps: '4', schedule: '80', dimensions: { odMm: { value: 114.3 }, centerToEndMm: { value: 152 } } },
    missing: { id: 'FITTING|ELBOW_90|MISSING', componentType: 'FITTING', subtype: 'ELBOW_90', nps: '4', dimensions: {} },
  },
  {
    code: 'Ftbw6', family: 'FITTING', label: 'BW Equal Tee',
    populated: { id: 'FITTING|TEE_STRAIGHT|NPS4|SCH40|METRIC', componentType: 'FITTING', subtype: 'TEE_STRAIGHT', nps: '4', schedule: '40', dimensions: { odMm: { value: 114.3 }, centerToEndMm: { value: 105 }, branchCenterToEndMm: { value: 105 } } },
    missing: { id: 'FITTING|TEE_STRAIGHT|MISSING', componentType: 'FITTING', subtype: 'TEE_STRAIGHT', nps: '4', dimensions: {} },
  },
  {
    code: 'Ftbw7', family: 'FITTING', label: 'BW Reducing Tee (6x4)',
    populated: { id: 'FITTING|TEE_REDUCING|NPS6x4|SCH40|METRIC', componentType: 'FITTING', subtype: 'TEE_REDUCING', nps: '6x4', schedule: '40', dimensions: { odMm: { value: 168.3 }, centerToEndMm: { value: 143 }, branchCenterToEndMm: { value: 130 } } },
    missing: { id: 'FITTING|TEE_REDUCING|MISSING', componentType: 'FITTING', subtype: 'TEE_REDUCING', nps: '6x4', dimensions: {} },
  },
  {
    code: 'Ftbw8', family: 'FITTING', label: 'BW Cap',
    populated: { id: 'FITTING|CAP|NPS4|SCH40|METRIC', componentType: 'FITTING', subtype: 'CAP', nps: '4', schedule: '40', dimensions: { odMm: { value: 114.3 }, overCapMm: { value: 64 } } },
    missing: { id: 'FITTING|CAP|MISSING', componentType: 'FITTING', subtype: 'CAP', nps: '4', dimensions: {} },
  },
  {
    code: 'Ftsc3', family: 'FITTING', label: 'SW Cross',
    populated: { id: 'FITTING|CROSS|NPS2|3000|TEST', componentType: 'FITTING', subtype: 'CROSS', nps: '2', dimensions: { odMm: { value: 60.3 }, centerToEndMm: { value: 44 } } },
    missing: { id: 'FITTING|CROSS|MISSING', componentType: 'FITTING', subtype: 'CROSS', nps: '2', dimensions: {} },
  },
  {
    code: 'Ftbw9', family: 'REDUCER', label: 'BW Concentric Reducer (6x4)',
    populated: { id: 'REDUCER|CONCENTRIC|NPS6|NPS4|SCH40', componentType: 'REDUCER', reducerType: 'CONCENTRIC', largeNps: '6', smallNps: '4', largeSchedule: '40', dimensions: { largeEndOdMm: { value: 168.3 }, overallLengthMm: { value: 140 } } },
    missing: { id: 'REDUCER|CONCENTRIC|MISSING', componentType: 'REDUCER', reducerType: 'CONCENTRIC', dimensions: {} },
  },
  {
    code: 'Ftbw10', family: 'REDUCER', label: 'BW Eccentric Reducer (6x4)',
    populated: { id: 'REDUCER|ECCENTRIC|NPS6|NPS4|SCH40', componentType: 'REDUCER', reducerType: 'ECCENTRIC', largeNps: '6', smallNps: '4', largeSchedule: '40', dimensions: { largeEndOdMm: { value: 168.3 }, overallLengthMm: { value: 140 } } },
    missing: { id: 'REDUCER|ECCENTRIC|MISSING', componentType: 'REDUCER', reducerType: 'ECCENTRIC', dimensions: {} },
  },
  {
    code: 'Wbol1', family: 'OLET', label: 'Weldolet',
    populated: { id: 'OLET|WELDOLET|NPS4|SCHSTD', componentType: 'OLET', oletType: 'WELDOLET', nps: '4', scheduleOrRating: 'SCHSTD', dimensions: { odMm: { value: 152.4 }, heightAMm: { value: 50.8 }, holeMm: { value: 120.65 } } },
    missing: { id: 'OLET|WELDOLET|MISSING', componentType: 'OLET', oletType: 'WELDOLET', dimensions: {} },
  },
  {
    code: 'Wbol2', family: 'OLET', label: 'Elbolet',
    populated: { id: 'OLET|ELBOLET|NPS2|SCHXS', componentType: 'OLET', oletType: 'ELBOLET', nps: '2', dimensions: { heightAMm: { value: 44.5 }, odMm: { value: 88.9 } } },
    missing: { id: 'OLET|ELBOLET|MISSING', componentType: 'OLET', oletType: 'ELBOLET', dimensions: {} },
  },
  {
    code: 'Wbol4', family: 'OLET', label: 'Thredolet',
    populated: { id: 'OLET|THREDOLET|NPS2|3000', componentType: 'OLET', oletType: 'THREDOLET', nps: '2', dimensions: { odMm: { value: 76.2 }, heightAMm: { value: 49.2 }, holeMm: { value: 65.1 } } },
    missing: { id: 'OLET|THREDOLET|MISSING', componentType: 'OLET', oletType: 'THREDOLET', dimensions: {} },
  },
  {
    code: 'Wbol7', family: 'OLET', label: 'Sockolet',
    populated: { id: 'OLET|SOCKOLET|NPS2|3000', componentType: 'OLET', oletType: 'SOCKOLET', nps: '2', dimensions: { socketOdMm: { value: 73.0 }, heightAMm: { value: 44.5 }, holeMm: { value: 65.1 } } },
    missing: { id: 'OLET|SOCKOLET|MISSING', componentType: 'OLET', oletType: 'SOCKOLET', dimensions: {} },
  },
  {
    code: 'Gflt1', family: 'GASKET', label: 'Flat Ring Gasket (Non-Fabricated Inventory)',
    populated: { id: 'GASKET|FLAT_RING|FIXTURE', componentType: 'GASKET', subtype: 'FLAT_RING', dimensions: { outerDiaMm: { value: 174 } } },
    missing: { id: 'GASKET|FLAT_RING|UNKNOWN|UNKNOWN|UNKNOWN', componentType: 'GASKET', subtype: 'FLAT_RING', dimensions: { outerDiaMm: { value: null } } },
  },
  {
    code: 'Gspr1', family: 'GASKET', label: 'Spiral Wound Gasket (Non-Fabricated Inventory)',
    populated: { id: 'GASKET|SPIRAL_WOUND|FIXTURE', componentType: 'GASKET', subtype: 'SPIRAL_WOUND', dimensions: { innerDiaMm: { value: 120.7 }, outerDiaMm: { value: 174.6 }, thicknessMm: { value: 4.5 } } },
    missing: { id: 'GASKET|SPIRAL_WOUND|UNKNOWN|UNKNOWN|UNKNOWN', componentType: 'GASKET', subtype: 'SPIRAL_WOUND', dimensions: { innerDiaMm: { value: null }, outerDiaMm: { value: null }, thicknessMm: { value: null } } },
  },
  {
    code: 'Grtj1', family: 'GASKET', label: 'RTJ Ring Gasket (Non-Fabricated Inventory)',
    populated: { id: 'GASKET|RTJ|FIXTURE', componentType: 'GASKET', subtype: 'RTJ', dimensions: { pitchDiaMm: { value: 149.2 }, thicknessMm: { value: 11.1 } } },
    missing: { id: 'GASKET|RTJ|UNKNOWN|UNKNOWN|RTJ', componentType: 'GASKET', subtype: 'RTJ', dimensions: { pitchDiaMm: { value: null }, thicknessMm: { value: null } } },
  },
  {
    code: 'Blnu1', family: 'LINE_BLANK', label: 'Figure-8 Spectacle Blind',
    populated: { id: 'LINE_BLANK|FIG8|NPS4|TEST', componentType: 'LINE_BLANK', subtype: 'FIGURE_8_BLANK', dimensions: { centerToCenterMm: { value: 190.5 }, outerDiaMm: { value: 174.6 }, innerDiaMm: { value: 102.3 }, thicknessMm: { value: 19 } } },
    missing: { id: 'LINE_BLANK|FIG8|MISSING', componentType: 'LINE_BLANK', subtype: 'FIGURE_8_BLANK', dimensions: {} },
  },
];
