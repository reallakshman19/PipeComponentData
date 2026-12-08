import { formatDimension, svgCard, svgEl } from './safe.js';
import { extractSpanDrawingModel } from './pipeSpanDraftingSpecs.js';
import {
  renderPipeElevation,
  renderSectionAndTitleBlock,
  renderSheetFrame,
  renderSupportsAndDims,
  renderUdlAndCurve,
} from './pipeSpanViews.js';

function palette(theme = 'dark') {
  if (theme === 'light') {
    return {
      bg: '#f8fafc', stroke: '#94a3b8', title: '#0f172a', sub: '#334155', noteBg: '#f1f5f9',
      center: '#64748b', pipeFill: '#e2e8f0', pipeStroke: '#0f172a', bore: '#334155',
      waterFill: 'rgba(14, 165, 233, 0.22)', insul: '#d97706', insulHatch: 'rgba(217, 119, 6, 0.28)',
      steelHatch: '#64748b', groundHatch: '#475569',
      supFill: '#dbeafe', supStroke: '#0f172a', supBase: '#cbd5e1', supText: '#0f172a',
      dim: '#0284c7', dimText: '#0369a1', load: '#dc2626', elastic: '#0891b2', cut: '#b45309',
    };
  }
  return {
    bg: '#091322', stroke: '#2c415e', title: '#e5f0ff', sub: '#9fb3ca', noteBg: '#0d1b2e',
    center: '#64748b', pipeFill: '#122b49', pipeStroke: '#7dd3fc', bore: '#93c5fd',
    waterFill: 'rgba(56, 189, 248, 0.20)', insul: '#fbbf24', insulHatch: 'rgba(251, 191, 36, 0.26)',
    steelHatch: '#38bdf8', groundHatch: '#64748b',
    supFill: '#132a47', supStroke: '#7dd3fc', supBase: '#1e3a5f', supText: '#e2e8f0',
    dim: '#38bdf8', dimText: '#bae6fd', load: '#fb7185', elastic: '#22d3ee', cut: '#f59e0b',
  };
}

function buildDefs(c) {
  return `<defs>
    <marker id="psArrow" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6 Z" fill="${c.dim}"/></marker>
    <marker id="psArrowStart" markerWidth="8" markerHeight="6" refX="1" refY="3" orient="auto-start-reverse"><path d="M0,0 L8,3 L0,6 Z" fill="${c.dim}"/></marker>
    <marker id="psLoadArrow" markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto"><path d="M0,0 L7,3 L0,6 Z" fill="${c.load}"/></marker>
    <marker id="psCutArrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="${c.cut}"/></marker>
    <pattern id="psSteelHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="${c.steelHatch}" stroke-width="1"/></pattern>
    <pattern id="psGroundHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="6" stroke="${c.groundHatch}" stroke-width="1"/></pattern>
    <pattern id="psInsulHatch" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0,7 L7,0 M-1,1 L1,-1 M6,8 L8,6" stroke="${c.insulHatch}" stroke-width="1"/></pattern>
  </defs>`;
}

export function pipeSpanSvg(result = {}, options = {}) {
  const c = palette(options.theme);
  const model = extractSpanDrawingModel(result);
  const spanText = formatDimension(model.governingSpanM, 'm');
  const refText = formatDimension(model.referenceSpanM, 'm');
  const loadText = formatDimension(model.totalLoadNPerM, 'N/m');
  const wallText = formatDimension(model.wallMm, 'mm');

  const labels = {
    titleText: 'Pipe Span Engineering Sketch (spacing reference)',
    spanLabel: `Governing span ${spanText}`,
    refLabel: `Ref. ${refText}`,
    wallLabel: `Wall ${wallText}`,
    loadLabel: `Load ${loadText}`,
  };

  const innerBody = [
    renderSheetFrame(model, labels, c),
    renderPipeElevation(model, c),
    renderUdlAndCurve(model, labels.loadLabel, c),
    renderSupportsAndDims(model, labels.spanLabel, labels.refLabel, c),
    renderSectionAndTitleBlock(model, spanText, labels.wallLabel, c),
  ].join('');

  const tagged = svgEl('g', {
    'data-span-method': model.spec.method,
    'data-span-code': model.spec.code,
    'data-span-limit': model.criterion.kind,
  }, innerBody);

  return svgCard(buildDefs(c) + tagged, 'Pipe span engineering sketch', '0 0 700 430');
}
