import { PIPE_RACK_STATE_SCHEMA_VERSION } from './defaults.js';
import { formatUnit, getUnitLabel, numeric } from './units.js';

export function buildRackJsonSnapshot(state, layoutResult) {
  return {
    schemaVersion: PIPE_RACK_STATE_SCHEMA_VERSION,
    globalSettings: state.globalSettings,
    structuralSettings: state.structuralSettings,
    lines: state.lines,
    results: state.loopResults,
    sectionLayout: layoutResult,
  };
}

export function buildRackMarkdownReport(state, layoutResult) {
  const unit = state.globalSettings.unitSystem || 'metric';
  const lenU = getUnitLabel(unit, 'length');
  const shortU = getUnitLabel(unit, 'shortLength');
  const linesOut = [
    '# Pipe Rack Section Designer Report',
    '',
    `- **Schema**: ${PIPE_RACK_STATE_SCHEMA_VERSION}`,
    `- **Methodology**: ${state.globalSettings.methodology}`,
    `- **Layout Status**: ${layoutResult?.status ?? 'NOT_RUN'}`,
    `- **Rack Width (C/C)**: ${Math.round(numeric(layoutResult?.width_mm, 0))} mm`,
    `- **Cantilever Width**: ${Math.round(numeric(layoutResult?.cantilever_mm, 0))} mm`,
    `- **Clearance Margin**: ${numeric(state.structuralSettings.rackSpacingMargin, 75)} mm`,
    '',
    '## Section Line Positions',
    '| Line | NPS | Sch | Tier | X (mm) | Elev (mm) | Ins (mm) | Flg OD (mm) | Source |',
    '|---|---|---|---|---|---|---|---|---|',
  ];
  for (const item of (layoutResult?.layout || []).filter((l) => !l.isFutureSlot)) {
    linesOut.push(`| ${item.id} | ${item.sizeNps} | ${item.schedule} | T${item.tier} | ${Math.round(item.x_mm)} | ${Math.round(item.y_mm)} | ${item.insulationThk || 0} | ${item.flangeOdMmResolved ?? '—'} | ${item.pipeDataSource || '—'} |`);
  }
  if (state.loopResults?.lines?.length) {
    linesOut.push('', '## Nested Expansion Loop Dimensions', `| Line | ΔL (${shortU}) | Loop Order | Pos | W (${lenU}) | H (${lenU}) | L_req (${lenU}) |`, '|---|---|---|---|---|---|---|');
    for (const l of state.loopResults.lines) {
      linesOut.push(`| ${l.id} | ${formatUnit(unit, 'shortLength', l.deltaIn, 2)} | ${numeric(l.loopOrder, 0).toFixed(1)} | #${l.nestingPosition} | ${formatUnit(unit, 'length', l.dimensions.W_ft, 2)} | ${formatUnit(unit, 'length', l.dimensions.H_ft, 2)} | ${formatUnit(unit, 'length', l.dimensions.L_req_ft, 2)} |`);
    }
  }
  const physical=state.loopResults?.lines?.filter(l=>l.physical)??[];
  if(physical.length){linesOut.push('', '## Nominal frame loop sizing','| Line | Stress (psi) | Ratio | Sizing |','|---|---:|---:|---|');for(const l of physical)linesOut.push(`| ${l.id} | ${l.physical.stressPsi?.toFixed(3)??'—'} | ${l.physical.ratio?.toFixed(4)??'—'} | ${l.physical.sizingMode??l.physical.status} |`);}
  if(state.loopResults?.diagnostics?.length)linesOut.push('', '## Loop calculation diagnostics',...state.loopResults.diagnostics.map(d=>`- [${d.severity}] ${d.code}: ${d.message}`));
  if (layoutResult?.diagnostics?.length) {
    linesOut.push('', '## Diagnostics', ...layoutResult.diagnostics.map((d) => `- **[${d.severity}] ${d.code}**: ${d.message}`));
  }
  return linesOut.join('\n');
}

export function triggerFileDownload(filename, content, mime = 'text/plain;charset=utf-8') {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') return false;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
