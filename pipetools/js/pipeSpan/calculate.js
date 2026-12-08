import {
  DEFAULT_PIPE_SPAN_INPUT, FEED_REFERENCE_SPAN_M, PIPE_SPAN_CONSTANT_FIELDS,
  PIPE_SPAN_CONSTANTS, PIPE_SPAN_ROWS, QMS_REFERENCE,
} from './catalog.js';
import { activeWeightBreakdown, momentOfInertiaCm4 } from './weights.js';
import {
  bearingWidthMm, governingSpanM, indentationSpanM, leastAllowableSpanM,
  selectedMethodSpanM, spanCases,
} from './spans.js';
import { createPipeSpanTrace } from './trace.js';

const round = (value, digits = 3) => Number.isFinite(value) ? Number(value.toFixed(digits)) : value;
const pct = (num, den) => Number.isFinite(num) && Number.isFinite(den) && den ? round(num / den * 100, 0) : null;

export function listPipeSpanRows() {
  return PIPE_SPAN_ROWS;
}

export function getPipeSpanSchedules(nps) {
  return PIPE_SPAN_ROWS.filter((row) => Number(row.nps) === Number(nps)).map((row) => row.schedule);
}

export function pipeSpanConstantsFromInput(input = {}, base = PIPE_SPAN_CONSTANTS) {
  const merged = { ...base };
  PIPE_SPAN_CONSTANT_FIELDS.forEach(({ key }) => {
    const value = input[key];
    const numeric = value === '' || value == null ? NaN : Number(value);
    merged[key] = Number.isFinite(numeric) ? numeric : base[key];
  });
  return merged;
}

export function normalizePipeSpanInput(userInput = {}) {
  const input = { ...DEFAULT_PIPE_SPAN_INPUT, ...userInput };
  const constants = pipeSpanConstantsFromInput(input);
  if (isValidCustomRow(input.customRow)) {
    return {
      ...input, ...constants, nps: Number(input.customRow.nps ?? input.nps),
      schedule: String(input.customRow.schedule ?? input.schedule),
      showDetailed: Boolean(input.showDetailed),
    };
  }
  const schedules = getPipeSpanSchedules(input.nps);
  if (!schedules.length) throw new Error(`Pipe span row not available for NPS ${input.nps}`);
  const schedule = schedules.includes(input.schedule) ? input.schedule : schedules[0];
  return { ...input, ...constants, nps: Number(input.nps), schedule, customRow: null, showDetailed: Boolean(input.showDetailed) };
}

export function getPipeSpanRow(nps, schedule = null) {
  const sizeMatches = PIPE_SPAN_ROWS.filter((row) => Number(row.nps) === Number(nps));
  if (!sizeMatches.length) throw new Error(`Pipe span row not available for NPS ${nps}`);
  if (!schedule) return sizeMatches[0];
  const match = sizeMatches.find((row) => row.schedule === schedule);
  if (!match) throw new Error(`Schedule ${schedule} not available for NPS ${nps}`);
  return match;
}

function qmsKey(input, rack = false) {
  const service = input.service === 'WATER' ? 'water' : 'vapour';
  const insulation = input.insulation === 'INSULATED' ? 'Insulated' : 'Bare';
  return `${rack ? 'rack' : ''}${rack ? service[0].toUpperCase() + service.slice(1) : service}${insulation}Mm`;
}

export function qmsReference(input) {
  const materialRows = QMS_REFERENCE[input.material] ?? [];
  const ref = materialRows.find((item) => Number(item.nps) === Number(input.nps));
  if (!ref) return { supportStandardMm: null, rackSpanMm: null, selectedMm: null };
  const supportStandardMm = ref[qmsKey(input, false)] ?? null;
  const rackSpanMm = ref[qmsKey(input, true)] ?? null;
  return { supportStandardMm, rackSpanMm, selectedMm: rackSpanMm ?? supportStandardMm };
}

export function calculatePipeSpan(userInput = {}, baseConstants = PIPE_SPAN_CONSTANTS) {
  const input = normalizePipeSpanInput(userInput);
  const constants = pipeSpanConstantsFromInput(input, baseConstants);
  const row = isValidCustomRow(input.customRow) ? input.customRow : getPipeSpanRow(input.nps, input.schedule);
  const weights = activeWeightBreakdown(row, input, constants);
  const mi = momentOfInertiaCm4(row);
  const indentation = indentationSpanM(row, weights.totalWeightNPerM, constants);
  const cases = spanCases(row, weights.totalWeightNPerM, constants, mi);
  const selectedSpan = selectedMethodSpanM(cases, input.beamMethod);
  const leastSpan = leastAllowableSpanM(cases, indentation);
  const governingSpan = governingSpanM(cases, indentation, input.beamMethod);
  const qms = qmsReference(input);
  const raw = { row, constants, ...weights, bearingWidthMm: bearingWidthMm(row, constants), momentOfInertiaCm4: mi,
    indentationSpanM: indentation, ...cases, selectedMethodSpanM: selectedSpan,
    leastAllowableSpanM: leastSpan, governingSpanM: governingSpan,
    qmsReferenceM: qms.selectedMm ? qms.selectedMm / 1000 : null,
    qmsSupportStandardM: qms.supportStandardMm ? qms.supportStandardMm / 1000 : null,
    qmsRackSpanM: qms.rackSpanMm ? qms.rackSpanMm / 1000 : null };
  const rounded = Object.fromEntries(Object.entries(raw).map(([key, value]) =>
    [key, typeof value === 'number' ? round(value) : value]));
  rounded.input = input;
  rounded.formulaTrace = createRoundedTrace(row, constants, rounded, input.beamMethod);
  return rounded;
}

export function calculatePipeSpanDetailRows(userInput = {}) {
  const input = normalizePipeSpanInput(userInput);
  const constants = pipeSpanConstantsFromInput(input);
  const matching = PIPE_SPAN_ROWS.filter((row) => row.schedule === input.schedule);
  const scheduleRows = matching.length ? matching : PIPE_SPAN_ROWS.filter((row) => row.schedule === 'Sch 40' || row.schedule === 'STD');
  return scheduleRows.map((row) => {
    const r = calculatePipeSpan({ ...input, customRow: null, nps: row.nps, schedule: row.schedule }, constants);
    const feedM = FEED_REFERENCE_SPAN_M[row.nps] ?? null;
    const bsContinuous = Math.min(r.continuousDeflectionM, r.continuousStressM);
    return { pipeSize: row.nps, pipeOdMm: row.odMm, schedule: row.schedule, thicknessMm: row.thicknessMm,
      insulationMm: row.insulationMm, pipeWeightNPerM: r.pipeWeightNPerM,
      insulationWeightNPerM: r.insulationWeightNPerM, waterWeightNPerM: r.waterWeightNPerM,
      bearingWidthMm: r.bearingWidthMm, momentOfInertiaCm4: r.momentOfInertiaCm4,
      indentationSpanM: r.indentationSpanM, simplyDeflectionM: r.simplyDeflectionM, simplyStressM: r.simplyStressM,
      bsContinuousDeflectionM: r.continuousDeflectionM, bsContinuousStressM: r.continuousStressM,
      civilContinuousDeflectionM: r.civilContinuousDeflectionM, civilContinuousStressM: r.civilContinuousStressM,
      civilFixedDeflectionM: r.fixedDeflectionM, civilFixedStressM: r.fixedStressM,
      kellogDeflectionM: r.kellogDeflectionM, kellogStressM: r.kellogStressM,
      lcPengDeflectionM: r.averageDeflectionM, lcPengStressM: r.averageStressM,
      leastOfAllM: r.leastAllowableSpanM, feedSpanM: feedM,
      qmsSpanM: r.qmsSupportStandardM, qmsRackSpanM: r.qmsRackSpanM,
      qmsVsLeastPct: pct(r.qmsSupportStandardM, r.leastAllowableSpanM),
      feedVsLeastPct: pct(feedM, r.leastAllowableSpanM),
      feedVsBsContBeamPct: pct(feedM, bsContinuous) };
  });
}

function isValidCustomRow(row) {
  return Boolean(row && Number.isFinite(Number(row.odMm)) && Number(row.odMm) > 0
    && Number.isFinite(Number(row.thicknessMm)) && Number(row.thicknessMm) > 0 && Number(row.thicknessMm)*2<Number(row.odMm));
}

function createRoundedTrace(row, constants, result, beamMethod) {
  const weights = { pipeWeightNPerM: result.pipeWeightNPerM, insulationWeightNPerM: result.insulationWeightNPerM,
    waterWeightNPerM: result.waterWeightNPerM, totalWeightNPerM: result.totalWeightNPerM,pipeWeightBasis:result.pipeWeightBasis,pipeWeightRateKgPerM:result.pipeWeightRateKgPerM,pipeWeightSource:result.pipeWeightSource };
  const spans = Object.fromEntries(Object.entries(result).filter(([key]) => key.endsWith('M')));
  return createPipeSpanTrace({ row, constants, weights, mi: result.momentOfInertiaCm4,
    spans, indentation: result.indentationSpanM, selectedMethodSpanM: result.selectedMethodSpanM,
    leastAllowableSpanM: result.leastAllowableSpanM, governingSpanM: result.governingSpanM, beamMethod });
}
