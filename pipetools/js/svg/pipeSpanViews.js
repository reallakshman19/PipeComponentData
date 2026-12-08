import { escapeSvgText, formatDimension, svgEl } from './safe.js';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const R = (v) => Math.round(v * 10) / 10;

export function renderSheetFrame(model, labels, c) {
  const outer = svgEl('rect', { x: 6, y: 6, width: 688, height: 418, rx: 4, fill: c.bg, stroke: c.stroke, 'stroke-width': 1.4 });
  const inner = svgEl('rect', { x: 12, y: 12, width: 676, height: 406, fill: 'none', stroke: c.stroke, 'stroke-width': 0.75 });
  const vSplit = svgEl('line', { x1: 496, y1: 12, x2: 496, y2: 418, stroke: c.stroke, 'stroke-width': 0.9 });
  const hSplit = svgEl('line', { x1: 496, y1: 276, x2: 688, y2: 276, stroke: c.stroke, 'stroke-width': 0.9 });
  const title = svgEl('text', { x: 22, y: 31, fill: c.title, 'font-size': 13.5, 'font-weight': 700 }, labels.titleText);
  const npsLabel = model.nps == null ? '---' : escapeSvgText(model.nps);
  const subText = `NPS ${npsLabel} · ${escapeSvgText(model.schedule)} · ${model.material} · ${model.service} · ${model.insulation} · ${escapeSvgText(model.spec.title)}`;
  const sub = svgEl('text', { x: 22, y: 46, fill: c.sub, 'font-size': 9.2 }, subText);
  const zones = [132, 374, 592].map((zx, i) => svgEl('text', { x: zx, y: 10.5, fill: c.center, 'font-size': 6.5, 'text-anchor': 'middle' }, String(i + 1))).join('');
  return outer + inner + vSplit + hSplit + zones + title + sub;
}

export function renderPipeElevation(model, c) {
  const { spec, service, insulation } = model;
  const isCont = spec.spanCount === 2;
  const xStart = spec.endStyle === 'clamp' ? 94 : isCont ? 48 : 70;
  const xEnd = spec.endStyle === 'clamp' ? 414 : isCont ? 460 : 438;
  const wallRatio = model.odMm && model.wallMm ? model.wallMm / model.odMm * 36 : 6;
  const yTop = 132;
  const yBot = 168;
  const out = [];

  if (insulation === 'INSULATED') {
    out.push(svgEl('rect', { x: xStart, y: yTop - 10, width: xEnd - xStart, height: 10, fill: 'url(#psInsulHatch)', stroke: c.insul, 'stroke-width': 0.9, 'stroke-dasharray': '4 2' }));
    out.push(svgEl('rect', { x: xStart, y: yBot, width: xEnd - xStart, height: 10, fill: 'url(#psInsulHatch)', stroke: c.insul, 'stroke-width': 0.9, 'stroke-dasharray': '4 2' }));
  }
  out.push(svgEl('rect', { x: xStart, y: yTop, width: xEnd - xStart, height: 36, fill: c.pipeFill, stroke: c.pipeStroke, 'stroke-width': 1.7 }));
  if (service === 'WATER' || service === 'HYDROTEST') {
    out.push(svgEl('rect', { x: xStart + 1, y: yTop + wallRatio, width: xEnd - xStart - 2, height: 36 - wallRatio * 2, fill: c.waterFill }));
  }
  out.push(svgEl('line', { x1: xStart + 2, y1: yTop + wallRatio, x2: xEnd - 2, y2: yTop + wallRatio, stroke: c.bore, 'stroke-width': 1, 'stroke-dasharray': '5 3' }));
  out.push(svgEl('line', { x1: xStart + 2, y1: yBot - wallRatio, x2: xEnd - 2, y2: yBot - wallRatio, stroke: c.bore, 'stroke-width': 1, 'stroke-dasharray': '5 3' }));
  out.push(svgEl('line', { x1: xStart - 10, y1: 150, x2: xEnd + 10, y2: 150, stroke: c.center, 'stroke-width': 0.9, 'stroke-dasharray': '10 3 2 3' }));

  if (spec.endStyle === 'break') {
    out.push(pipeBreakEnd(xStart, yTop, yBot, true, c) + pipeBreakEnd(xEnd, yTop, yBot, false, c));
  } else if (spec.endStyle === 'square') {
    out.push(svgEl('rect', { x: xStart, y: yTop, width: 7, height: wallRatio, fill: 'url(#psSteelHatch)' }));
    out.push(svgEl('rect', { x: xStart, y: yBot - wallRatio, width: 7, height: wallRatio, fill: 'url(#psSteelHatch)' }));
    out.push(svgEl('rect', { x: xEnd - 7, y: yTop, width: 7, height: wallRatio, fill: 'url(#psSteelHatch)' }));
    out.push(svgEl('rect', { x: xEnd - 7, y: yBot - wallRatio, width: 7, height: wallRatio, fill: 'url(#psSteelHatch)' }));
  }
  const cutX = isCont ? 162 : 137;
  out.push(sectionCutPlane(cutX, yTop - 22, yBot + 22, c));
  return out.join('');
}

export function renderUdlAndCurve(model, loadLabel, c) {
  const { spec } = model;
  const isCont = spec.spanCount === 2;
  const xBar1 = isCont ? 64 : 104;
  const xBar2 = isCont ? 444 : 404;
  const arrowXs = isCont ? [70, 131, 192, 254, 316, 377, 438] : [108, 166, 224, 282, 340, 398];
  const bar = svgEl('line', { x1: xBar1, y1: 84, x2: xBar2, y2: 84, stroke: c.load, 'stroke-width': 1.4 });
  const arrows = arrowXs.map((ax) => svgEl('line', { x1: ax, y1: 84, x2: ax, y2: 112, stroke: c.load, 'stroke-width': 1.25, 'marker-end': 'url(#psLoadArrow)' })).join('');
  const label = svgEl('text', { x: 254, y: 74, 'text-anchor': 'middle', fill: c.load, 'font-size': 9.8, 'font-weight': 700 }, loadLabel);
  const curve = elasticDeflectionCurve(spec.curveKind, c);
  return bar + arrows + label + curve + svgEl('text', {x:254,y:233,'text-anchor':'middle','font-size':8,fill:c.sub}, 'Schematic deflection · not a solved response');
}

export function renderSupportsAndDims(model, spanLabel, refLabel, c) {
  const { spec, insulation, governingSpanM, referenceSpanM } = model;
  const topY = insulation === 'INSULATED' ? 178 : 168;
  const shoeNeck = insulation === 'INSULATED';
  const out = [];
  if (spec.spanCount === 2) {
    const xs = [92, 254, 416];
    out.push(svgEl('line', { x1: 60, y1: 214, x2: 448, y2: 214, stroke: c.supBase, 'stroke-width': 3 }));
    out.push(rackShoeSupport(xs[0], topY, shoeNeck, 'S1', c));
    out.push(rackShoeSupport(xs[1], topY, shoeNeck, 'S2 (INT)', c));
    out.push(rackShoeSupport(xs[2], topY, shoeNeck, 'S3', c));
    out.push(witnessLine(xs[0], 244, 342, c) + witnessLine(xs[1], 244, 292, c) + witnessLine(xs[2], 244, 292, c));
    out.push(dimChain(xs[0], 282, xs[1], spanLabel, c));
    out.push(dimChain(xs[1], 282, xs[2], `Typ. ${formatDimension(governingSpanM, 'm')}`, c));
    out.push(alignedRefDim(xs[0], 326, 162, governingSpanM, referenceSpanM, refLabel, c));
  } else {
    const [x1, x2] = [96, 412];
    if (spec.supportKind === 'pin-roller') {
      out.push(pinSupport(x1, topY, shoeNeck, 'S1 (PIN)', c));
      out.push(rollerSupport(x2, topY, shoeNeck, 'S2 (ROLLER)', c));
    } else if (spec.supportKind === 'fixed') {
      out.push(fixedAnchorSupport(x1, true, 'S1 (FIXED)', c));
      out.push(fixedAnchorSupport(x2, false, 'S2 (FIXED)', c));
    } else {
      out.push(semiFixedSupport(x1, topY, shoeNeck, 'S1 (SEMI)', c));
      out.push(semiFixedSupport(x2, topY, shoeNeck, 'S2 (SEMI)', c));
    }
    out.push(witnessLine(x1, 244, 342, c) + witnessLine(x2, 244, 292, c));
    out.push(dimChain(x1, 282, x2, spanLabel, c));
    out.push(alignedRefDim(x1, 326, x2 - x1, governingSpanM, referenceSpanM, refLabel, c));
  }
  const notes = [
    svgEl('rect', { x: 20, y: 360, width: 464, height: 48, rx: 4, fill: c.noteBg, stroke: c.stroke, 'stroke-width': 0.8 }),
    svgEl('text', { x: 30, y: 379, fill: c.sub, 'font-size': 8.8, 'font-weight': 600 }, `BOUNDARY: ${escapeSvgText(spec.title)} · ${escapeSvgText(spec.endMomentLabel)}`),
    svgEl('text', { x: 30, y: 396, fill: c.sub, 'font-size': 8.6 }, `METHOD CODE: ${spec.code} · GOVERNS: ${model.criterion.kind} · REF. = QMS STANDARD SPAN`),
  ].join('');
  return out.join('') + notes;
}

export function renderSectionAndTitleBlock(model, spanText, wallLabel, c) {
  const cx = 592;
  const cy = 128;
  const insulationRatio=model.insulation==='INSULATED'&&model.odMm>0?2*(model.insulationMm??0)/model.odMm:0;
  const rOd=Math.min(36,50/(1+insulationRatio));
  const ring = model.odMm && model.wallMm ? model.wallMm / model.odMm * rOd * 2 : 7;
  const rId = rOd - ring;
  const out = [];
  out.push(svgEl('text', { x: 508, y: 30, fill: c.title, 'font-size': 10.5, 'font-weight': 700 }, 'SECTION A-A'));
  out.push(svgEl('text', { x: 508, y: 42, fill: c.sub, 'font-size': 8 }, 'PIPE SECTION · WALL TO SCALE'));
  if (model.insulation === 'INSULATED') {
    out.push(svgEl('circle', { cx, cy, r: rOd*(1+insulationRatio), fill: 'url(#psInsulHatch)', stroke: c.insul, 'stroke-width': 1, 'stroke-dasharray': '4 2' }));
  }
  out.push(svgEl('circle', { cx, cy, r: rOd, fill: c.pipeFill, stroke: c.pipeStroke, 'stroke-width': 1.6 }));
  out.push(svgEl('circle', { cx, cy, r: rOd, fill: 'url(#psSteelHatch)', opacity: 0.75 }));
  out.push(svgEl('circle', { cx, cy, r: rId, fill: ['WATER','HYDROTEST'].includes(model.service) ? c.waterFill : c.bg, stroke: c.pipeStroke, 'stroke-width': 1.1 }));
  if(model.effectiveWallMm!=null&&model.wallMm!=null&&model.effectiveWallMm<model.wallMm&&model.odMm>0)out.push(svgEl('circle',{cx,cy,r:rOd*(1-2*model.effectiveWallMm/model.odMm),fill:'none',stroke:c.cut,'stroke-dasharray':'3 2','stroke-width':1}));
  out.push(svgEl('line', { x1: cx - 50, y1: cy, x2: cx + 50, y2: cy, stroke: c.center, 'stroke-width': 0.8, 'stroke-dasharray': '8 3 2 3' }));
  out.push(svgEl('line', { x1: cx, y1: cy - 48, x2: cx, y2: cy + 68, stroke: c.center, 'stroke-width': 0.8, 'stroke-dasharray': '8 3 2 3' }));
  out.push(dimChain(cx - rOd, 68, cx + rOd, `OD ${formatDimension(model.odMm, 'mm')}`, c));
  const shoeY = cy + rOd;
  if (model.insulation === 'INSULATED') out.push(svgEl('rect', { x: cx - 7, y: shoeY, width: 14, height: 9, fill: c.supFill, stroke: c.supStroke, 'stroke-width': 1 }));
  const plateY = model.insulation === 'INSULATED' ? shoeY + 9 : shoeY;
  out.push(svgEl('rect', { x: cx - 22, y: plateY, width: 44, height: 6, fill: c.supFill, stroke: c.supStroke, 'stroke-width': 1 }));
  out.push(svgEl('rect', { x: cx - 28, y: plateY + 6, width: 56, height: 5, fill: c.supBase, stroke: c.supStroke, 'stroke-width': 0.9 }));

  const idText = formatDimension(model.idMm, 'mm');
  const dText = formatDimension(model.bearingLengthMm, 'mm');
  const bText = formatDimension(model.bearingWidthMm, 'mm');
  const insText = model.insulation === 'INSULATED' ? formatDimension(model.insulationMm, 'mm') : 'BARE';
  out.push(svgEl('text', { x: 508, y: 215, fill: c.dimText, 'font-size': 9.2, 'font-weight': 700 }, `${wallLabel} · ID ${idText}`));
  out.push(svgEl('text', { x: 508, y: 233, fill: c.sub, 'font-size': 8.7 }, `Bearing (d×b): ${dText} × ${bText}`));
  out.push(svgEl('text', { x: 508, y: 251, fill: c.sub, 'font-size': 8.7 }, `Insulation: ${insText} · Svc: ${model.service}`));

  return out.join('') + titleBlock(model, spanText, c);
}

function titleBlock(model, spanText, c) {
  const rows = [
    { y: 276, h: 28, k: 'METHOD', v: `${model.spec.method} (${model.spec.code})`, hi: true },
    { y: 304, h: 28, k: 'MECHANICS', v: model.spec.mechanics },
    { y: 332, h: 30, k: 'CONTROLS', v: `${model.criterion.kind} · ${spanText}`, hi: true },
    { y: 362, h: 28, k: 'PIPE SPEC', v: `NPS ${model.nps ?? '---'} · ${model.schedule} · ${model.material}` },
    { y: 390, h: 28, k: 'DWG NO.', v: 'PS-ELV-01 · UNITS: m / mm / N' },
  ];
  return rows.map((row) => `${svgEl('rect', { x: 496, y: row.y, width: 192, height: row.h, fill: c.noteBg, stroke: c.stroke, 'stroke-width': 0.7 })}
    ${svgEl('text', { x: 504, y: row.y + 10.5, fill: c.center, 'font-size': 7, 'font-weight': 700 }, row.k)}
    ${svgEl('text', { x: 504, y: row.y + 22.5, fill: row.hi ? c.dimText : c.title, 'font-size': 8.8, 'font-weight': row.hi ? 700 : 600 }, escapeSvgText(row.v))}`).join('');
}

function pipeBreakEnd(x, yTop, yBot, isLeft, c) {
  const s = isLeft ? -1 : 1;
  const ym = (yTop + yBot) / 2;
  const d = `M${x},${yTop} C${x + 6 * s},${yTop + 4} ${x + 6 * s},${ym - 4} ${x},${ym} C${x - 6 * s},${ym + 4} ${x - 6 * s},${yBot - 4} ${x},${yBot} C${x + 6 * s},${yBot - 4} ${x + 6 * s},${ym + 4} ${x},${ym}`;
  return svgEl('path', { d, fill: c.pipeFill, stroke: c.pipeStroke, 'stroke-width': 1.4 });
}

function sectionCutPlane(x, y1, y2, c) {
  return `${svgEl('line', { x1: x, y1: y1 + 8, x2: x, y2: y2 - 8, stroke: c.cut, 'stroke-width': 1.1, 'stroke-dasharray': '7 3 2 3' })}
    ${svgEl('path', { d: `M${x - 10},${y1 + 8} H${x}`, fill: 'none', stroke: c.cut, 'stroke-width': 1.5, 'marker-end': 'url(#psCutArrow)' })}
    ${svgEl('path', { d: `M${x - 10},${y2 - 8} H${x}`, fill: 'none', stroke: c.cut, 'stroke-width': 1.5, 'marker-end': 'url(#psCutArrow)' })}
    ${svgEl('text', { x: x - 14, y: y1 + 11, fill: c.cut, 'font-size': 9, 'font-weight': 700, 'text-anchor': 'end' }, 'A')}
    ${svgEl('text', { x: x - 14, y: y2 - 5, fill: c.cut, 'font-size': 9, 'font-weight': 700, 'text-anchor': 'end' }, 'A')}`;
}

function elasticDeflectionCurve(kind, c) {
  const y0 = 191;
  let d = `M96,${y0} Q254,${y0 + 30} 412,${y0}`;
  let extras = '';
  if (kind === 'fixed') {
    d = `M96,${y0} C148,${y0} 180,${y0 + 18} 254,${y0 + 18} C328,${y0 + 18} 360,${y0} 412,${y0}`;
    extras = svgEl('circle', { cx: 163, cy: y0 + 9, r: 2.2, fill: c.elastic }) + svgEl('circle', { cx: 345, cy: y0 + 9, r: 2.2, fill: c.elastic });
  } else if (kind === 'continuous') {
    d = `M56,${y0 + 4} Q74,${y0 - 3} 92,${y0} C140,${y0 + 17} 204,${y0 + 16} 254,${y0} C304,${y0 + 16} 368,${y0 + 17} 416,${y0} Q436,${y0 - 3} 454,${y0 + 4}`;
  } else if (kind === 'average') {
    d = `M96,${y0} C138,${y0 + 8} 190,${y0 + 21} 254,${y0 + 21} C318,${y0 + 21} 370,${y0 + 8} 412,${y0}`;
  }
  const refChord = svgEl('line', { x1: kind === 'continuous' ? 56 : 96, y1: y0, x2: kind === 'continuous' ? 454 : 412, y2: y0, stroke: c.center, 'stroke-width': 0.7, 'stroke-dasharray': '2 3' });
  return refChord + svgEl('path', { d, fill: 'none', stroke: c.elastic, 'stroke-width': 1.4, 'stroke-dasharray': '5 3' }) + extras;
}

function pinSupport(x, topY, shoeNeck, label, c) {
  const neck = shoeNeck ? svgEl('rect', { x: x - 6, y: 168, width: 12, height: topY - 168, fill: c.supFill, stroke: c.supStroke, 'stroke-width': 1 }) : '';
  return `${neck}${svgEl('circle', { cx: x, cy: topY + 4, r: 3.8, fill: c.bg, stroke: c.supStroke, 'stroke-width': 1.4 })}
    ${svgEl('path', { d: `M${x - 14},${214} L${x},${topY + 8} L${x + 14},${214} Z`, fill: c.supFill, stroke: c.supStroke, 'stroke-width': 1.3 })}
    ${svgEl('rect', { x: x - 20, y: 214, width: 40, height: 6, fill: 'url(#psGroundHatch)', stroke: c.supStroke, 'stroke-width': 0.9 })}
    ${svgEl('text', { x, y: 236, 'text-anchor': 'middle', fill: c.supText, 'font-size': 9.2, 'font-weight': 700 }, label)}`;
}

function rollerSupport(x, topY, shoeNeck, label, c) {
  const neck = shoeNeck ? svgEl('rect', { x: x - 6, y: 168, width: 12, height: topY - 168, fill: c.supFill, stroke: c.supStroke, 'stroke-width': 1 }) : '';
  return `${neck}${svgEl('circle', { cx: x, cy: topY + 4, r: 3.8, fill: c.bg, stroke: c.supStroke, 'stroke-width': 1.4 })}
    ${svgEl('path', { d: `M${x - 14},${208} L${x},${topY + 8} L${x + 14},${208} Z`, fill: c.supFill, stroke: c.supStroke, 'stroke-width': 1.3 })}
    ${svgEl('circle', { cx: x - 8, cy: 212.5, r: 3.8, fill: c.supFill, stroke: c.supStroke, 'stroke-width': 1.2 })}
    ${svgEl('circle', { cx: x + 8, cy: 212.5, r: 3.8, fill: c.supFill, stroke: c.supStroke, 'stroke-width': 1.2 })}
    ${svgEl('rect', { x: x - 20, y: 217, width: 40, height: 4.5, fill: 'url(#psGroundHatch)', stroke: c.supStroke, 'stroke-width': 0.9 })}
    ${svgEl('text', { x, y: 236, 'text-anchor': 'middle', fill: c.supText, 'font-size': 9.2, 'font-weight': 700 }, label)}`;
}

function fixedAnchorSupport(x, isLeft, label, c) {
  const wx = isLeft ? x - 30 : x;
  const collarX = isLeft ? x - 5 : x;
  return `${svgEl('rect', { x: wx, y: 108, width: 30, height: 112, fill: 'url(#psGroundHatch)', stroke: c.supStroke, 'stroke-width': 1.2 })}
    ${svgEl('line', { x1: x, y1: 108, x2: x, y2: 220, stroke: c.supStroke, 'stroke-width': 2 })}
    ${svgEl('rect', { x: collarX, y: 124, width: 5, height: 52, fill: c.supFill, stroke: c.supStroke, 'stroke-width': 1 })}
    ${svgEl('text', { x, y: 236, 'text-anchor': 'middle', fill: c.supText, 'font-size': 9.2, 'font-weight': 700 }, label)}`;
}

function rackShoeSupport(x, topY, shoeNeck, label, c) {
  const neck = shoeNeck ? svgEl('rect', { x: x - 6, y: 168, width: 12, height: topY - 168, fill: c.supFill, stroke: c.supStroke, 'stroke-width': 1 }) : '';
  return `${neck}${svgEl('path', { d: `M${x - 13},${topY} H${x + 13} M${x},${topY} V213 M${x - 10},213 H${x + 10}`, fill: 'none', stroke: c.supStroke, 'stroke-width': 2 })}
    ${svgEl('rect', { x: x - 14, y: 213, width: 28, height: 6, fill: c.supFill, stroke: c.supStroke, 'stroke-width': 0.9 })}
    ${svgEl('text', { x, y: 236, 'text-anchor': 'middle', fill: c.supText, 'font-size': 9.2, 'font-weight': 700 }, label)}`;
}

function semiFixedSupport(x, topY, shoeNeck, label, c) {
  const base = rackShoeSupport(x, topY, shoeNeck, label, c);
  const clip = svgEl('path', { d: `M${x - 15},${topY + 10} C${x - 18},${topY + 18} ${x - 8},${topY + 22} ${x - 12},${topY + 26} M${x + 15},${topY + 10} C${x + 18},${topY + 18} ${x + 8},${topY + 22} ${x + 12},${topY + 26}`, fill: 'none', stroke: c.dim, 'stroke-width': 1.2 });
  return base + clip;
}

function witnessLine(x, y1, y2, c) {
  return svgEl('line', { x1: x, y1, x2: x, y2, stroke: c.dim, 'stroke-width': 0.85, opacity: 0.75 });
}

function dimChain(x1, y, x2, text, c) {
  const left = R(Math.min(x1, x2));
  const right = R(Math.max(x1, x2));
  if (right - left < 16) return '';
  return `${svgEl('line', { x1: left, y1: y - 5, x2: left, y2: y + 5, stroke: c.dim, 'stroke-width': 1 })}
    ${svgEl('line', { x1: right, y1: y - 5, x2: right, y2: y + 5, stroke: c.dim, 'stroke-width': 1 })}
    ${svgEl('line', { x1: left + 6, y1: y, x2: right - 6, y2: y, stroke: c.dim, 'stroke-width': 1.35, 'marker-start': 'url(#psArrowStart)', 'marker-end': 'url(#psArrow)' })}
    ${svgEl('text', { x: R((left + right) / 2), y: y - 6, 'text-anchor': 'middle', fill: c.dimText, 'font-size': 9.6, 'font-weight': 700 }, text)}`;
}

function alignedRefDim(x1, y, basePx, govSpanM, refSpanM, refLabel, c) {
  const ratio = refSpanM != null && govSpanM > 0 ? clamp(refSpanM / govSpanM, 0.48, 1.16) : 1;
  const x2 = R(Math.min(468, x1 + basePx * ratio));
  const drop = svgEl('line', { x1: x2, y1: 298, x2: x2, y2: y + 10, stroke: c.dim, 'stroke-width': 0.85, 'stroke-dasharray': refSpanM == null ? '3 3' : '4 2', opacity: 0.8 });
  const tx = R(Math.max(x1 + 52, (x1 + x2) / 2));
  return `${drop}${svgEl('line', { x1: x1 + 6, y1: y, x2: x2 - 6, y2: y, stroke: c.dim, 'stroke-width': 1.2, 'stroke-dasharray': refSpanM == null ? '4 3' : 'none', 'marker-start': 'url(#psArrowStart)', 'marker-end': 'url(#psArrow)' })}
    ${svgEl('text', { x: tx, y: y - 6, 'text-anchor': 'middle', fill: c.dimText, 'font-size': 9.4, 'font-weight': 700 }, refLabel)}`;
}
