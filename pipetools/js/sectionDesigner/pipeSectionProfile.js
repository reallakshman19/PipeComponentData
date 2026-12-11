import { svgEl } from '../svg/safe.js';
import { rackPipeBearing, rackShoeWidthMm } from '../../../src/engine/rack/pipeBearing.js';

export function renderPipeSectionProfile({ y, centerMm, beamTopMm, odMm, wallMm, insulationMm, color, selected }) {
  const bearing = rackPipeBearing(beamTopMm, odMm, insulationMm);
  const radius = odMm / 2, cy = -centerMm;
  const stroke = { 'vector-effect': 'non-scaling-stroke' };
  const shoe = Number.isFinite(beamTopMm) ? bearing.shoeHeightMm : 0;
  const pieces = [];
  if (shoe) {
    const plateWidth = rackShoeWidthMm(odMm);
    pieces.push(svgEl('rect', { x: y - 14, y: -beamTopMm - shoe, width: 28, height: shoe, fill: '#94a3b8' }));
    pieces.push(svgEl('rect', { x: y - plateWidth / 2, y: -beamTopMm - 12, width: plateWidth, height: 12, fill: '#cbd5e1' }));
  }
  if (bearing.insulationMm > 0) pieces.push(svgEl('circle', { cx: y, cy, r: bearing.outsideRadiusMm, fill: '#334155', stroke: '#94a3b8', 'stroke-width': 1.15, 'data-section-insulation': '', ...stroke }, svgEl('title', {}, `${bearing.insulationMm} mm insulation`)));
  pieces.push(svgEl('circle', { cx: y, cy, r: radius, fill: color, stroke: selected ? '#facc15' : color, 'stroke-width': selected ? 2 : 1.1, ...stroke }));
  const bore = Math.max(0, radius - wallMm);
  if (bore) pieces.push(svgEl('circle', { cx: y, cy, r: bore, fill: '#07111f' }));
  return svgEl('g', { 'data-pipe-beam-top-mm': beamTopMm, 'data-pipe-shoe-height-mm': shoe, 'data-pipe-insulation-mm': bearing.insulationMm, 'data-pipe-bottom-mm': centerMm - bearing.outsideRadiusMm }, pieces.join(''));
}
