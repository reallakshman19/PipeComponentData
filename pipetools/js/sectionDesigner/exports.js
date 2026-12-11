import { PIPE_RACK_STATE_SCHEMA_VERSION } from './defaults.js';
import { formatUnit, getUnitLabel, numeric } from './units.js';
import { hardwareMarkdown, spacingCalculation, spacingMarkdown } from '../common/spacingReport.js';

export function buildRackJsonSnapshot(state, layoutResult, hardware, cantilevers) {
  return {
    schemaVersion: PIPE_RACK_STATE_SCHEMA_VERSION,
    inputSchema: 'rack-project-input/v1',
    globalSettings: state.globalSettings,
    structuralSettings: state.structuralSettings,
    lines: state.lines,
    results: state.loopResults,
    sectionLayout: layoutResult,
    spacingCalculation: spacingCalculation(layoutResult),
    stationHardware: hardware ?? null,
    ...(cantilevers?.brackets.length || cantilevers?.diagnostics.length ? { cantileverSupports: cantilevers } : {}),
  };
}

export function buildRackMarkdownReport(state, layoutResult, hardware, cantilevers) {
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
    ...(cantilevers?.brackets.length ? [`- **Maximum steel span including cantilevers** ${Math.round(cantilevers.overallSteelWidthMm)} mm`] : []),
    `- **Clearance Margin**: ${numeric(state.structuralSettings.rackSpacingMargin, 75)} mm`,
    '',
    '## Section Line Positions',
    '| Line | NPS | Sch | Tier | Y (mm) | Elev (mm) | Ins (mm) | Flg OD (mm) | Source |',
    '|---|---|---|---|---|---|---|---|---|',
  ];
  for (const item of (layoutResult?.layout || []).filter((l) => !l.isFutureSlot)) {
    linesOut.push(`| ${item.id} | ${item.sizeNps} | ${item.schedule} | T${item.tier} | ${Math.round(item.x_mm)} | ${Math.round(item.y_mm)} | ${item.insulationThk ?? '—'} | ${item.flangeOdMmResolved ?? '—'} | ${item.pipeDataSource || '—'} |`);
  }
  linesOut.push(...spacingMarkdown(spacingCalculation(layoutResult)), ...hardwareMarkdown(hardware));
  if (cantilevers?.brackets.length || cantilevers?.diagnostics.length) {
    const cell = value => String(value).replaceAll('|', '\\|').replaceAll('\n', ' ');
    linesOut.push('', '## Cantilever supports', '', 'Steel capacity **Unassessed**.', '',
      '| Support | Tier | X (mm) | Column Y (mm) | Tip Y (mm) | Top of steel Z (mm) | Restraint | Lines |', '|---|---:|---:|---:|---:|---:|---|---|',
      ...cantilevers.brackets.map(row => `| ${[row.id, row.tier, row.stationMm, row.rootYmm, row.tipYmm, row.beamTopMm, row.restraint, row.lineIds.join(', ') || '—'].map(cell).join(' | ')} |`),
      ...cantilevers.diagnostics.map(d => `- ${d.message}`));
  }
  if (state.loopResults?.lines?.length) {
    linesOut.push('', '## Nested Expansion Loop Dimensions', `| Line | ΔL (${shortU}) | Loop Order | Pos | Loop width (X), ${lenU} | Loop leg (Y), ${lenU} | L_req (${lenU}) |`, '|---|---|---|---|---|---|---|');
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
