import {materialAuditFor} from './materialSnapshot.js';
import {catalogSpanRows,resolveSpanCatalogRow,resolveSpanEngineeringBasis} from './engineeringBasis.js';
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

// Missing input uses a displayed, configurable default; explicitly blank or
// invalid inputs retain their identity and are not silently replaced.
const finiteInput = value => value === null || value === undefined || value === '' || typeof value === 'boolean' ? null : Number.isFinite(Number(value)) ? Number(value) : null;
const scheduleKey = value => String(value ?? '').trim().toUpperCase().replace(/^SCH(?:EDULE)?[\s.-]*/, '');
export function pipeSpanConstantsFromInput(input = {}, base = PIPE_SPAN_CONSTANTS) {
  const merged = { ...PIPE_SPAN_CONSTANTS, ...base };
  for (const {key} of PIPE_SPAN_CONSTANT_FIELDS) if (Object.hasOwn(input,key)) merged[key] = finiteInput(input[key]);
  return merged;
}

export function normalizePipeSpanInput(userInput = {}, base = PIPE_SPAN_CONSTANTS) {
  const input = { ...DEFAULT_PIPE_SPAN_INPUT, ...userInput, ...pipeSpanConstantsFromInput(userInput,base) };
  const custom = input.customRow;
  const nps = finiteInput(custom?.nps ?? input.nps);
  const schedule = String(custom?.schedule ?? input.schedule ?? '');
  const exact = PIPE_SPAN_ROWS.find(row => row.nps === nps && scheduleKey(row.schedule) === scheduleKey(schedule));
  return { ...input, nps, schedule: custom ? schedule : input.geometrySource==='DB'?scheduleKey(schedule):exact?.schedule ?? schedule,
    customRow: custom ? { ...custom, nps, schedule } : null, showDetailed: Boolean(input.showDetailed) };
}

export function getPipeSpanRow(nps, schedule = null) {
  const sizeMatches = PIPE_SPAN_ROWS.filter(row => Number(row.nps) === Number(nps));
  if (!sizeMatches.length) throw new Error(`Pipe span row not available for NPS ${nps}`);
  if (!schedule) return sizeMatches[0];
  const match = sizeMatches.find(row => scheduleKey(row.schedule) === scheduleKey(schedule));
  if (!match) throw new Error(`Schedule ${schedule} not available for NPS ${nps}`);
  return match;
}

export function resolveSpanRow(input,assets={}) {
  const legacy=PIPE_SPAN_ROWS.find(row=>row.nps===input.nps&&scheduleKey(row.schedule)===scheduleKey(input.schedule));
  const source=input.customRow??(input.geometrySource==='DB'?resolveSpanCatalogRow(input,assets.pipeRows??[],legacy):legacy);
  const row = source ? { ...source, odMm:finiteInput(source.odMm), thicknessMm:finiteInput(source.thicknessMm),
    insulationMm:finiteInput(input.insulationThicknessMm ?? source.insulationMm) }
    : { nps:input.nps, schedule:input.schedule, odMm:null, thicknessMm:null, insulationMm:finiteInput(input.insulationThicknessMm) };
  const errors=[];
  if (!source || source.catalogMissing) errors.push('No exact Pipe Span catalog row for this NPS and schedule. Enter OD and wall explicitly or transfer an exact PipeSpec record.');
  if (!(row.odMm>0 && row.thicknessMm>0 && 2*row.thicknessMm<row.odMm)) errors.push('OD and wall must define a positive pipe bore.');
  if (input.insulation==='INSULATED' && !(row.insulationMm>0)) errors.push('Enter a positive insulation thickness for insulated service.');
  if (row.insulationMm!==null && row.insulationMm<0) errors.push('Insulation thickness cannot be negative.');
  return {row,errors};
}
function checkSpanBasis(input,constants) {
  const errors=[];
  const nonnegative=new Set(['insulationDensityKgM3','waterDensityKgM3','vapourDensityKgM3']);
  for(const {key,label} of PIPE_SPAN_CONSTANT_FIELDS){
    const v=constants[key];
    if(!Number.isFinite(v) || (nonnegative.has(key)?v<0:v<=0)) errors.push(label+' must be '+(nonnegative.has(key)?'nonnegative':'positive')+'.');
  }
  if((input.gravityCase??'OPERATING')==='OPERATING'&&input.service==='WATER'&&!(constants.waterDensityKgM3>0))errors.push('Water service requires a positive fluid density.');
  if(input.insulation==='INSULATED'&&!(constants.insulationDensityKgM3>0))errors.push('Insulated service requires a positive insulation density.');
  if(!['WATER','VAPOUR','CUSTOM'].includes(input.service)||!['BARE','INSULATED'].includes(input.insulation)||!['SIMPLY','CONTINUOUS','FIXED','AVERAGE'].includes(input.beamMethod))errors.push('Unknown service, insulation or beam method.');
  return errors;
}

function qmsKey(input, rack = false) {
  const service = input.service === 'WATER' ? 'water' : 'vapour';
  const insulation = input.insulation === 'INSULATED' ? 'Insulated' : 'Bare';
  return `${rack ? 'rack' : ''}${rack ? service[0].toUpperCase() + service.slice(1) : service}${insulation}Mm`;
}

export function qmsReference(input) {
  if(input.service==='CUSTOM'||input.materialFamilyApproximate||input.fitCases?.OPERATING?.structuralDensityBasis==='HOMOGENEOUS')return {supportStandardMm:null,rackSpanMm:null,selectedMm:null};
  const materialRows = QMS_REFERENCE[input.material] ?? [];
  const ref = materialRows.find((item) => Number(item.nps) === Number(input.nps));
  if (!ref) return { supportStandardMm: null, rackSpanMm: null, selectedMm: null };
  const supportStandardMm = ref[qmsKey(input, false)] ?? null;
  const rackSpanMm = ref[qmsKey(input, true)] ?? null;
  return { supportStandardMm, rackSpanMm, selectedMm: rackSpanMm ?? supportStandardMm };
}

export function calculatePipeSpan(userInput = {}, baseConstants = PIPE_SPAN_CONSTANTS, assets={}) {
  const input = normalizePipeSpanInput({...userInput,materialCurveSnapshot:assets.materialCurves??null,materialSnapshotAudit:materialAuditFor(assets)},baseConstants);
  const constants = pipeSpanConstantsFromInput(input, baseConstants);
  const {row,errors}=resolveSpanRow(input,assets);
  const basis=resolveSpanEngineeringBasis(input,constants,row);
  constants.youngsModulusNmm2=basis.E;
  constants.allowableStressNmm2=basis.allowableStressNmm2;
  errors.push(...basis.errors);
  errors.push(...checkSpanBasis(input,constants));
  if(errors.length)return {status:'UNDEFINED',input,row,constants,warnings:errors,formulaTrace:[],engineering:null};
  // Bare service needs no insulation geometry for the active load.
  if(row.insulationMm===null)row.insulationMm=0;
  const weights = activeWeightBreakdown(row, input, constants,basis.fluidDensityKgM3);
  weights.totalWeightNPerM+=basis.addedWeight;
  const structuralRow={...row,thicknessMm:basis.effectiveWallMm};
  const mi=momentOfInertiaCm4(structuralRow);
  const indentation=indentationSpanM(structuralRow,weights.totalWeightNPerM,constants);
  const cases=spanCases(structuralRow,weights.totalWeightNPerM,constants,mi);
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
  const numericResults=Object.entries(raw).filter(([,v])=>typeof v==='number');
  if(numericResults.some(([,v])=>!Number.isFinite(v)||v<0))return {status:'UNDEFINED',input,row,constants,warnings:['Calculation produced a nonfinite or negative engineering quantity. Review inputs.'],formulaTrace:[],engineering:null};
  const rounded = Object.fromEntries(Object.entries(raw).map(([key, value]) =>
    [key, typeof value === 'number' ? round(value) : value]));
  rounded.input = input;
  rounded.status = 'CALCULATED';
  rounded.warnings = [...basis.warnings,...(weights.pipeWeightWarning?[weights.pipeWeightWarning]:[]),'Legacy span coefficients and reference tables have not been independently verified against the original workbook or current standard. Density, modulus and stress limits are editable assumptions.'];
  rounded.engineering = { ...basis, geometryBasis:input.customRow?'EXPLICIT_OR_TRANSFERRED':input.geometrySource==='DB'?row.geometryBasis:'LEGACY_REFERENCE', totalWeightNPerM:weights.totalWeightNPerM,weightOwnersNPerM:{PIPE_METAL:weights.pipeWeightNPerM,CONTENTS:weights.fluidWeightNPerM,INSULATION:weights.activeInsulationWeightNPerM,ADDITIONAL_WEIGHT:basis.addedWeight},momentOfInertiaMm4:mi*10000,sectionModulusMm3:mi*10000/(row.odMm/2),governingSpanM:governingSpan };
  rounded.formulaTrace = createRoundedTrace(row, constants, raw, input.beamMethod,basis.effectiveWallMm);
  const fluidTrace=rounded.formulaTrace.find(x=>x.id==='fluid-weight');
  if(fluidTrace)fluidTrace.inputs={...fluidTrace.inputs,gravityCase:basis.loadCase,densityKgM3:basis.fluidDensityKgM3};
  rounded.formulaTrace.push({id:'case-modulus',label:'Active case elastic modulus',formula:basis.modulusSource,inputs:{temperatureC:basis.temperatureC,gravityCase:basis.loadCase},result:basis.E,unit:'MPa'},{id:'case-allowable',label:'Active case allowable bending stress',formula:basis.allowableSource,inputs:{temperatureC:basis.temperatureC,gravityCase:basis.loadCase},result:basis.allowableStressNmm2,unit:'MPa'});
  rounded.formulaTrace.push({id:'gravity-total',label:'Active distributed gravity load',formula:'Metal + active insulation + active fluid + additional load',inputs:{pipeWeightNPerM:weights.pipeWeightNPerM,activeInsulationWeightNPerM:weights.activeInsulationWeightNPerM,activeFluidWeightNPerM:weights.fluidWeightNPerM,additionalWeightNPerM:basis.addedWeight},result:weights.totalWeightNPerM,unit:'N/m'});
  const it=rounded.formulaTrace.find(x=>x.id==='moment-inertia');
  if(it){it.inputs={odMm:row.odMm,effectiveWallMm:basis.effectiveWallMm,idMm:row.odMm-2*basis.effectiveWallMm};it.label='Effective structural inertia';}
  return rounded;
}

export function calculatePipeSpanDetailRows(userInput = {},assets={}) {
  const input = normalizePipeSpanInput(userInput);
  const constants = pipeSpanConstantsFromInput(input);
  const catalog=input.geometrySource==='DB'?catalogSpanRows(assets.pipeRows??[]):PIPE_SPAN_ROWS;
  const scheduleRows=catalog.filter(row=>scheduleKey(row.schedule)===scheduleKey(input.schedule));
  if(calculatePipeSpan(input,undefined,assets).status!=='CALCULATED')return [];
  return scheduleRows.map((row) => {
    const r = calculatePipeSpan({ ...input, customRow: null, nps: row.nps, schedule: row.schedule, insulationThicknessMm:input.insulationThicknessMm }, constants,assets);
    const feedM = FEED_REFERENCE_SPAN_M[row.nps] ?? null;
    const bsContinuous = Math.min(r.continuousDeflectionM, r.continuousStressM);
    return { pipeSize: row.nps, pipeOdMm: r.row.odMm, schedule: row.schedule, thicknessMm: r.row.thicknessMm,
      status:r.status, source:r.row.source??r.engineering?.geometryBasis??null, insulationMm: r.row.insulationMm, pipeWeightNPerM: r.pipeWeightNPerM,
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

function createRoundedTrace(row, constants, result, beamMethod,effectiveWallMm) {
  const weights = { pipeWeightNPerM: result.pipeWeightNPerM, insulationWeightNPerM: result.insulationWeightNPerM,
    waterWeightNPerM: result.waterWeightNPerM, fluidWeightNPerM:result.fluidWeightNPerM, totalWeightNPerM: result.totalWeightNPerM,pipeWeightBasis:result.pipeWeightBasis,pipeWeightSourceId:result.pipeWeightSourceId };
  const spans = Object.fromEntries(Object.entries(result).filter(([key]) => key.endsWith('M')));
  return createPipeSpanTrace({ row, constants, weights, effectiveWallMm,mi: result.momentOfInertiaCm4,
    spans, indentation: result.indentationSpanM, selectedMethodSpanM: result.selectedMethodSpanM,
    leastAllowableSpanM: result.leastAllowableSpanM, governingSpanM: result.governingSpanM, beamMethod });
}
