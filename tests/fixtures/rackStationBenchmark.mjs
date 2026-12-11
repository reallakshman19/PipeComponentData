import { createInitialSectionDesignerState } from '../../pipetools/js/sectionDesigner/state.js';

export function rackStationBenchmark({ aligned = false, movement = false } = {}) {
  const rack = createInitialSectionDesignerState('mixed3TierSupported','auto');
  rack.lines = rack.lines.map((line,index) => index > 1 ? line : { ...line, clearanceHardware: { items: [
    { id: 'F1', kind: 'flange', stationMm: 5000 + index * (aligned ? 0 : 120), lengthMm: 100 },
    { id: 'G1', kind: 'guide', stationMm: 7500 + index * (aligned ? 0 : 600), lengthMm: 100, widthMm: 600, heightMm: 150 },
  ] } });
  if (movement) {
    // Equal +Y anchor translations with zero gravity and thermal load produce rigid translation.
    rack.structuralSettings.spacingRules = { version: 1, pairs: [{ lineIds: ['L1','L2'], rules: { clearanceMm: 450 } }] };
    rack.globalSettings.rackCases = [{ id: 'OFFSET', category: 'OPERATING',
      settings: { accelerationMmS2: [0,0,0], thermalEnabled: false },
      lineOverrides: { L1: { settings: { nodeOverrides: {
        'L1-B1-N0': { movement: { y: 100 } }, 'L1-B1-N11': { movement: { y: 100 } },
      } } } } }];
  }
  return rack;
}

const flangeTransverse = y => Math.hypot(y, (273 - 219.1) / 2) - (406.4 + 342.9) / 2;
export const stationReference = Object.freeze({
  flangeAlignedMm: flangeTransverse(900),
  flangeStaggeredMm: Math.hypot(20, flangeTransverse(900)),
  flangeMovedMm: Math.hypot(20, flangeTransverse(800)),
  guideAlignedMm: 900 - 600,
  guideStaggeredMm: Math.hypot(500, 900 - 600),
  coldGoverningMm: 900 - 300 - 273 / 2,
  movedGoverningMm: 800 - 300 - 273 / 2,
  movedMarginMm: 800 - 300 - 273 / 2 - 450,
  centeredRackWidthMm: 2 * (5700 + 650 / 2 + 100),
});
