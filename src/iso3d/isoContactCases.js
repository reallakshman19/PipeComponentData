function contactStage(definition) {
  const cold = definition.category === 'SUSTAINED';
  return { ...definition, settings: { ...definition.settings, caseThermalFactor: cold ? 0 : 1, caseMechanicalFactor: 1 } };
}

export function runIsoContactHistory(engine, geometry, baseSettings, componentRows, definitions) {
  return engine.runSolver('contact-history', {
    geometry, baseSettings, steps: definitions.map(contactStage),
  }, { assets: { componentRows } });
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
      warnings: history.warnings, stages: steps.map(({ id, status, transitions, warnings }) => ({ id, status, transitions, warnings })) });
    for (const id of [from, to]) {
      if (Object.hasOwn(frames, id)) continue;
      const step = steps.find(s => s.id === id);
      frames[id] = step?.frame?.results?.contactConverged
        ? { frame: step.frame }
        : { reason: step?.warnings?.join(' ') || `Contact history did not reach a converged ${id} state.` };
    }
  }
  return { frames, histories };
}
