import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { renderPlanMiniMapSvg } from '../pipetools/js/sectionDesigner/planMiniMapSvg.js';
import { cutRackRoute, sectionStationMm } from '../pipetools/js/sectionDesigner/rackRouteSection.js';
import { renderSectionSvg } from '../pipetools/js/sectionDesigner/sectionSvg.js';
import { tierElevationMm } from '../src/engine/rack/tierElevation.js';

const bad = JSON.parse(readFileSync(new URL('../fixtures/negative/pipetools-rack-component-inputs.json', import.meta.url), 'utf8'));
const line = { id: 'L1', tier: 1, sizeNps: 8, color: '#38bdf8' };
const geometry = {
  nodes: [
    { id: 'A', x: 0, y: 0, z: 4600 },
    { id: 'B', x: 6000, y: 0, z: 4600 },
    { id: 'C', x: 6000, y: 1000, z: 5600 },
  ],
  segments: [
    { startNodeId: 'A', endNodeId: 'B' },
    { startNodeId: 'B', endNodeId: 'C' },
  ],
};
const preview = { bayResults: [{ endMm: 12000 }], geometries: { L1: geometry }, selectedLineId: 'L1' };

test('Tier previews use the same XY direction and scale for the rack station and loop offset', () => {
  for (const width of [210, 340]) {
    const svg = renderPlanMiniMapSvg([line], 2000, [line], null, width, preview);
    const [station, offset] = [...svg.matchAll(/<polyline points="([^"]+)"[^>]*data-minimap-route="L1"/g)]
      .map(match => match[1].split(' ').map(point => point.split(',').map(Number)));
    assert.deepEqual(station[1], offset[0]);
    assert.equal(station[1][1], station[0][1]);
    assert.ok(station[1][0] > station[0][0]);
    assert.equal(offset[1][0], offset[0][0]);
    assert.ok(offset[1][1] < offset[0][1]);
    const stationScale = (station[1][0] - station[0][0]) / 6000;
    const offsetScale = (offset[0][1] - offset[1][1]) / 1000;
    assert.ok(Math.abs(stationScale - offsetScale) < 1e-6);
    assert.match(svg, /aria-label="Show L1 in plan · 3D" aria-pressed="true"/);
    assert.match(svg, /data-minimap-chip="L1"/);
  }
});

test('A reserved tier shows its width while missing geometry has a label without a placeholder route', () => {
  const reserve = { id: 'FUTURE_2', isFutureSlot: true, tier: 2, gapWidth_mm: 2200, x_mm: 0 };
  const reserved = renderPlanMiniMapSvg([reserve], 2400, [], null, 210, preview);
  assert.match(reserved, /data-minimap-reserve-area="2"/);
  assert.match(reserved, /data-minimap-reserve="2">2,200 mm future space/);
  assert.doesNotMatch(reserved, /data-minimap-route=/);

  const { id } = bad.loopDimensionsUnavailable;
  const unavailable = renderPlanMiniMapSvg([{ id, tier: 1 }], 2400, [], { lines: [bad.loopDimensionsUnavailable] }, 210, preview);
  assert.match(unavailable, /Route geometry unavailable/);
  assert.match(unavailable, /H unavailable · Route unavailable/);
  assert.match(unavailable, /data-minimap-chip="L8"/);
  assert.doesNotMatch(unavailable, /data-minimap-route=|NaN/);
  assert.match(renderPlanMiniMapSvg(), /No lines on this tier/);
});

test('The rack section cuts finite straight and circular centerlines at the declared X station', () => {
  assert.deepEqual(cutRackRoute(geometry, 6000), { points: [[0, 4600]], spans: [[[0, 4600], [1000, 5600]]] });
  assert.deepEqual(cutRackRoute(geometry, 7000), { points: [], spans: [] });
  const bend = {
    nodes: [{ id: 'A', x: 1000, y: 0, z: 0 }, { id: 'B', x: 0, y: 0, z: 1000 }],
    segments: [{ startNodeId: 'A', endNodeId: 'B', meta: { arc: { centerMm: [0, 0, 0], normal: [0, 1, 0], sweepRad: -Math.PI / 2 } } }],
  };
  const { points } = cutRackRoute(bend, 600);
  assert.equal(points.length, 1);
  assert.ok(Math.abs(points[0][1] - 800) < 1e-9);
  assert.equal(sectionStationMm({ ui: { sectionStationMm: 0 } }, preview), 0);
  assert.equal(sectionStationMm({ ui: { sectionStationMm: null } }, preview), 6000);
});

test('Layout envelopes and route sections use distinct canvas marks while sharing tier datums', () => {
  const settings = { numTiers: 2, tierElevations_mm: { 1: 0, 2: null }, tierDiff_mm: 3500 };
  assert.equal(tierElevationMm(settings, 1), 0);
  assert.equal(tierElevationMm(settings, 2), 8100);
  const layout = { width_mm: 2100, layout: [{ ...line, x_mm: 0, y_mm: 0, is3DLoop: true }] };
  const placement = renderSectionSvg(layout, settings);
  assert.match(placement, /data-pipe-drag-id="L1"/);
  assert.doesNotMatch(placement, /<polyline/);
  assert.match(placement, /T1 \+0\.000 m/);
  const route = renderSectionSvg(layout, settings, { routeCuts: [{ line, ...cutRackRoute(geometry, 3000) }] });
  assert.match(route, /data-section-route-line="L1"/);
  assert.match(route, /data-cut-z-mm="4600"/);
  assert.doesNotMatch(route, /data-pipe-drag-id/);
});
