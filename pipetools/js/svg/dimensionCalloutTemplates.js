const BASE_SLOTS = {
  lengthBottom: { kind: 'dimension-x', x1: 180, y1: 855, x2: 820, y2: 855, lx: 500, ly: 812, anchor: 'middle' },
  lengthMid: { kind: 'dimension-x', x1: 245, y1: 725, x2: 755, y2: 725, lx: 500, ly: 682, anchor: 'middle' },
  heightRight: { kind: 'dimension-y', x1: 862, y1: 220, x2: 862, y2: 760, lx: 822, ly: 214, anchor: 'start' },
  diameterTop: { kind: 'diameter', x1: 315, y1: 142, x2: 685, y2: 142, lx: 500, ly: 100, anchor: 'middle' },
  diameterLeft: { kind: 'diameter', x1: 142, y1: 280, x2: 142, y2: 720, lx: 178, ly: 254, anchor: 'start' },
  thicknessMid: { kind: 'leader', x1: 670, y1: 640, x2: 520, y2: 610, lx: 642, ly: 600, anchor: 'start' },
  branchHeight: { kind: 'dimension-y', x1: 500, y1: 170, x2: 500, y2: 525, lx: 526, ly: 158, anchor: 'start' },
  runLength: { kind: 'dimension-x', x1: 185, y1: 820, x2: 815, y2: 820, lx: 500, ly: 778, anchor: 'middle' },
  smallEnd: { kind: 'diameter', x1: 610, y1: 235, x2: 610, y2: 705, lx: 642, ly: 226, anchor: 'start' },
  largeEnd: { kind: 'diameter', x1: 196, y1: 225, x2: 196, y2: 735, lx: 232, ly: 218, anchor: 'start' },
  badge1: { kind: 'badge', lx: 735, ly: 106, anchor: 'start' },
  badge2: { kind: 'badge', lx: 735, ly: 154, anchor: 'start' },
  badge3: { kind: 'badge', lx: 735, ly: 202, anchor: 'start' },
  badge4: { kind: 'badge', lx: 735, ly: 250, anchor: 'start' },
};

const VALVE_FACE_TO_FACE_FIELDS = [
  ['lengthBottom', ['F2F RF', 'F2F RTJ', 'BW length', 'C-E']],
];

const TEMPLATE_FIELDS = {
  VALVE: VALVE_FACE_TO_FACE_FIELDS,
  FLANGE: [
    ['diameterLeft', ['OD']],
    ['thicknessMid', ['Wall / Thk', 'RF height']],
    ['diameterTop', ['RF dia', 'PCD']],
  ],
  GASKET: [
    ['diameterLeft', ['OD']],
    ['diameterTop', ['ID']],
    ['thicknessMid', ['Wall / Thk']],
  ],
  FITTING: [
    ['lengthBottom', ['C-E', 'Dev. len', 'Over cap']],
    ['branchHeight', ['OD']],
  ],
  REDUCER: [
    ['lengthBottom', ['Overall length', 'C-E', 'BW length']],
    ['largeEnd', ['Large OD', 'OD']],
  ],
  OLET: [
    ['runLength', ['OD', 'Socket OD']],
    ['branchHeight', ['Height A', 'C-E']],
    ['diameterTop', ['Hole', 'Socket bore', 'Inner bore', 'ID']],
  ],
  PIPE: [
    ['diameterLeft', ['OD']],
    ['thicknessMid', ['Wall / Thk']],
  ],
  LINE_BLANK: [
    ['diameterLeft', ['OD']],
    ['diameterTop', ['ID']],
    ['thicknessMid', ['Wall / Thk']],
  ],
};

const SOURCE_OVERRIDES = {
  Vlfl6: { fields: VALVE_FACE_TO_FACE_FIELDS },
  Vlfl7: { fields: [
    ['lengthMid', ['F2F RF', 'F2F RTJ', 'BW length', 'C-E']],
  ] },
  Ftbw6: { fields: teeFields() },
  Ftbw7: { fields: teeFields() },
  Ftbw8: { fields: [
    ['lengthBottom', ['Over cap', 'Over cap E1']],
    ['branchHeight', ['OD']],
  ] },
  Ftbw9: { fields: [
    ['lengthBottom', ['Overall length']],
    ['largeEnd', ['Large OD', 'OD']],
  ] },
  Ftbw10: { fields: [
    ['lengthBottom', ['Overall length']],
    ['largeEnd', ['Large OD', 'OD']],
  ] },
  Ftsc3: { fields: teeFields() },
  Wbol1: { fields: oletFields() },
  Wbol2: { fields: oletFields() },
  Wbol4: { fields: oletFields() },
  Wbol7: { fields: oletFields() },
};

export const MAJOR_CALLOUT_RE = /f2f|face|height|h\/w|hw|od|o\.d|id|i\.d|wall|thk|thick|c-e|center|centre|pcd|bolt|overall|over cap|hole|branch|wn length|hub|weld|diaphragm/i;

function teeFields() {
  return [
    ['runLength', ['C-E', 'Dev. len']],
    ['branchHeight', ['OD']],
  ];
}

function oletFields() {
  return [
    ['runLength', ['OD', 'Socket OD']],
    ['branchHeight', ['Height A', 'C-E']],
    ['diameterTop', ['Hole', 'Socket bore', 'Inner bore', 'ID']],
  ];
}

export function calloutTemplateFor(symbol = {}) {
  return {
    slots: BASE_SLOTS,
    fields: calloutTemplateFields(symbol),
  };
}

export function calloutTemplateFields(symbol = {}) {
  const source = String(symbol.sourceCode || '');
  const family = String(symbol.family || '').toUpperCase();
  return SOURCE_OVERRIDES[source]?.fields || TEMPLATE_FIELDS[family] || TEMPLATE_FIELDS.FITTING;
}

export function requiredCalloutLabels(symbol = {}, { majorOnly = true } = {}) {
  const seen = new Set();
  const labels = [];
  for (const [, fieldLabels = []] of calloutTemplateFields(symbol)) {
    const label = fieldLabels.find((item) => !majorOnly || MAJOR_CALLOUT_RE.test(item));
    if (label && !seen.has(label)) {
      seen.add(label);
      labels.push(label);
    }
  }
  return labels;
}
