import { describeContactFailure } from './solvers/engine/frame/contactFailure.js';
import { isoSustainedContactSettings } from './isoContactControls.js';
import { settingsFor } from './solvers/engine/frame/caseExecution.js';

const AUTO_RETRY_INCREMENTS = 4;

function contactStage(definition, factor = definition.category === 'SUSTAINED' ? 0 : 1) {
  return { ...definition, settings: { ...definition.settings, caseThermalFactor: factor, caseMechanicalFactor: 1 } };
}

function operatingHistory(engine, geometry, baseSettings, componentRows, [cold, hot], increments) {
  const hotSteps = Array.from({length:increments},(_,i)=>{
    const end = i+1 === increments;
    return contactStage(end ? hot : {...hot,id:hot.id+'@'+(i+1)+'/'+increments}, (i+1)/increments);
  });
  const initial = contactStage({...cold,settings:{...cold.settings,...isoSustainedContactSettings(baseSettings)}});
  const steps = [initial, ...hotSteps];
  const run = engine.runSolver('contact-history', { geometry, baseSettings, steps }, { assets: { componentRows } });
  const rows = run.results?.steps ?? [];
  const accepted = rows.findIndex(step=>step.id===run.results?.lastConvergedStep);
  const failed = rows[accepted+1];
  const failedStep = steps[accepted+1];
  const failure = failed && describeContactFailure(failed.frame, settingsFor(baseSettings, failedStep), {
    loadStep:failed.id,
    thermalFactor:failedStep.settings.caseThermalFactor,
    lastConvergedStep:run.results?.lastConvergedStep,
    previousModes:Object.fromEntries((rows[accepted]?.transitions??[]).map(r=>[r.id,r.to])),
    reason:failed.warnings?.join(' '),
  });
  const stages = rows.map(({id,status,referenceStep,transitions,warnings,frame}, i) => ({
    id,status,referenceStep,transitions,warnings,thermalFactor:steps[i].settings.caseThermalFactor,
    mechanicalFactor:steps[i].settings.caseMechanicalFactor,
    friction:settingsFor(baseSettings,steps[i]).contactFriction!==false,
    iterations:frame?.results?.contact?.iterations??null, contactConverged:frame?.results?.contactConverged??null,
  }));
  return { ...run, increments, stages, lastThermalFactor:Math.max(0,accepted)/increments, failure };
}

export function runIsoContactHistory(engine, geometry, baseSettings, componentRows, definitions) {
  const increments = baseSettings.contactThermalSteps ?? 1;
  const initial = operatingHistory(engine, geometry, baseSettings, componentRows, definitions, increments);
  const attempts = [initial];
  const [cold] = definitions;
  const retry = baseSettings.contactThermalSteps == null && initial.results?.lastConvergedStep === cold.id &&
    initial.results.steps.at(-1)?.frame?.results?.contactConverged === false;
  if (retry) attempts.push(operatingHistory(engine, geometry, baseSettings, componentRows, definitions, AUTO_RETRY_INCREMENTS));
  const retained = attempts.reduce((best,result)=>result.lastThermalFactor>best.lastThermalFactor ? result : best);
  return {...retained, attempts:attempts.map(result=>({increments:result.increments,
    lastThermalFactor:result.lastThermalFactor,lastConvergedStep:result.results?.lastConvergedStep??null}))};
}

// Each operating profile starts from its own sustained basis. HYD is a separate static case.
export function isoHistoryCaseFrames(engine, geometry, baseSettings, componentRows, cases, sustainedForOpe2) {
  const byId = new Map(cases.map(c => [c.id, c]));
  const frames = {}, histories = [];
  for (const [from, to] of [['SUS', 'OPE1'], [sustainedForOpe2, 'OPE2']]) {
    const cold = byId.get(from), hot = byId.get(to);
    if (!cold || !hot) continue;
    const history = runIsoContactHistory(engine, geometry, baseSettings, componentRows, [cold, hot]);
    const { steps = [], lastConvergedStep } = history.results ?? {};
    histories.push({ from, to, status: history.status, methodId: history.methodId, lastConvergedStep,
      attempts:history.attempts, failure:history.failure??null,
      warnings: history.warnings, stages: history.stages });
    for (const id of [from, to]) {
      if (Object.hasOwn(frames, id)) continue;
      const step = steps.find(s => s.id === id);
      frames[id] = step?.frame?.results?.contactConverged
        ? { frame: step.frame }
        : { reason: step?.warnings?.join(' ') || `Contact history did not reach a converged ${id} state.`, contactFailure:history.failure??null };
    }
  }
  return { frames, histories };
}
