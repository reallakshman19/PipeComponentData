import { spacingRuleFields } from '../../../src/engine/rack/spacingRules.js';

const cell = value => String(value ?? 'Unavailable').replaceAll('|', '\\|').replace(/[\r\n]+/g,' ');
const row = values => '| ' + values.map(cell).join(' | ') + ' |';
const table = (columns, values) => [row(columns), row(columns.map(() => '---')), ...values.map(row)];

export function spacingCalculation(layout) {
  return layout ? { units: 'mm', revisions: layout.revisions ?? null, status: layout.status,
    preset: layout.spacingMethod, widthMm: layout.width_mm, ruleSet: layout.spacingRules,
    pairs: layout.spacingBreakdowns, diagnostics: layout.diagnostics } : null;
}

export function spacingMarkdown(calculation) {
  if (!calculation) return [];
  const { revisions, pairs, widthMm, preset, status } = calculation;
  const lines = ['', '## Layout spacing calculation', '',
    `Project revision ${cell(revisions?.project)} · Catalog revision ${cell(revisions?.catalog)} · Rule version ${cell(revisions?.rules)}`,
    `Layout preset ${cell(preset)} · ${cell(status)} · Column width ${cell(widthMm)} mm`, '',
    ...table(['Pair','Tier','Actual C/C (mm)','Required C/C (mm)','Margin (mm)'],
      (pairs ?? []).map(p => [p.leftId + ' / ' + p.rightId, p.tier, p.distanceMm, p.spacing, p.marginMm]))];
  for (const p of pairs ?? []) {
    const a = p.audit;
    if (!a) continue;
    const t = a.terms;
    lines.push('', `### ${cell(p.leftId)} / ${cell(p.rightId)}`, '', a.formula, '',
      `Unit mm · ${t.pipeRadiiMm} + ${t.insulationMm} + ${t.flangeMm} + ${t.baseMm} + ${t.guideIncreaseMm} + ${t.bracketMm} + ${t.movementMm} = ${p.spacing}`,
      `Flange basis ${a.flangeBasis} · Combined guide ${a.combinedGuideMm} mm · Largest axial growth used ${a.largestAxialGrowthMm} mm`, '',
      ...table(['Input','Value','Source'], Object.entries(a.rules.values).map(([key, value]) =>
        [spacingRuleFields[key].label, spacingRuleFields[key].options?.[value] ?? value, a.rules.sources[key]])),
      '', ...table(['Line','Pipe OD / source','Insulation entered / used','Flange OD / source','Guide entered / used / source','Axial growth / basis'],
        a.operands.map(l => [l.lineId, `${l.pipeOd.mm} / ${l.pipeOd.catalogRowId ?? l.pipeOd.source}`,
          `${l.insulation.enteredMm ?? 'Blank'} / ${l.insulation.mm}`,
          `${l.flange.mm ?? 'Unavailable'} / ${l.flange.catalogRowId ?? l.flange.source}`,
          `${l.guide.enteredMm ?? 'Blank'} / ${l.guide.mm} / ${l.guide.source}`,
          `${l.growth.mm ?? 'Unavailable'} / ${JSON.stringify(l.growth.source)}`])));
    if (a.missing.length) lines.push('', 'Incomplete inputs · ' + a.missing.map(x => cell(x.lineId + ' ' + x.field)).join(', '));
  }
  return lines;
}

export function hardwareMarkdown(hardware) {
  if (!hardware?.some(line => line.footprints.length || line.issues.length)) return [];
  return ['', '## Resolved flange and guide footprints', '',
    ...table(['Line','ID','Kind','Station X (mm)','Axial length (mm)','Cross-section (mm)','Tolerance (mm)','Source'],
      hardware.flatMap(line => line.footprints.map(shape => [line.lineId, shape.id, shape.kind, shape.stationMm, shape.lengthMm,
        shape.kind === 'flange' ? shape.diameterMm : shape.widthMm + ' × ' + shape.heightMm, shape.toleranceMm,
        shape.source + ' / ' + (typeof shape.dimensionSource === 'string' ? shape.dimensionSource : JSON.stringify(shape.dimensionSource))]))),
    ...hardware.flatMap(line => line.issues.map(issue => '- ' + cell(line.lineId + ' ' + (issue.id ?? 'Hardware') + ' · ' + issue.message)))];
}

export function stationClearanceMarkdown(result) {
  if (!result) return [];
  const lines = ['', '## Flange and guide clearance by station', '', result.basis, '', ...hardwareMarkdown(result.hardware)];
  for (const state of result.states) {
    lines.push('', '### ' + cell(state.label), '',
      ...table(['Pair','Known gap (mm)','Limit (mm)','Margin (mm)','Flange stagger','Guide stagger','Governing footprints'],
        state.pairs.map(p => [p.a + ' / ' + p.b, p.minimumClearanceMm, p.requestedClearanceMm, p.marginMm,
          p.stagger.flange.status, p.stagger.guide.status, p.governing ? p.governing.left.id + ' / ' + p.governing.right.id : null])));
    for (const pair of state.pairs) {
      lines.push('', '**' + cell(pair.a + ' / ' + pair.b) + '**', '',
        ...table(['Left member','Right member','Axial gap (mm)','Transverse gap (mm)','Surface gap (mm)','Margin (mm)'],
          pair.comparisons.map(c => [c.left.kind + ' ' + c.left.id, c.right.kind + ' ' + c.right.id, c.axialGapMm, c.transverseGapMm, c.gapMm, c.marginMm])),
        ...pair.movement.map(m => `- ${cell(m.lineId)} ${cell(m.id)} · ${cell(m.attachment)} · X/Y/Z movement ${m.displacementMm.map(cell).join(' / ')} mm`),
        ...pair.issues.map(issue => '- ' + cell(issue.lineId + ' · ' + issue.message)));
    }
  }
  return lines;
}

export function pipeClearanceMarkdown(results) {
  if (!results.length) return [];
  return ['', '## Modeled pipe surface clearance', '',
    ...table(['Case','Pair','Undeformed (mm)','Displaced (mm)','Cold loaded (mm)','Minimum (mm)','Limit (mm)','Coverage'],
      results.map(p => [p.caseId, p.a + ' / ' + p.b, p.states?.static?.clearanceMm, p.states?.operating?.clearanceMm ?? (p.caseId !== 'BASE' ? p.minimumClearanceMm : null),
        p.states?.cold?.clearanceMm, p.minimumClearanceMm, p.requestedClearanceMm, p.coverage?.state]))];
}
