import { hasCoupledFriction, resolveContactSpecs } from './contactSpecs.js';

const COUPLED_LIMIT = 16;

// Both trials use the same original displacement references and factor cache.
// Only linear work counters and the iteration budget carry over between trials.
export function withFrictionRecovery(solveTrial) {
  return function solveGeneralContactStep(problem, factorCache = new Map()) {
    const { nodes, settings } = problem;
    const specs = resolveContactSpecs(nodes, settings);
    const max = settings.contactMaxIterations ?? 80;
    const stats = { factorizations: 0, reusedFactorizations: 0, linearSolves: 0 };
    const run = (coupled, limit, probe = false) =>
      solveTrial(problem, { factorCache, specs: [...specs], coupled, max: limit, stats, probe });

    const coupled = !settings.frozenContactStates && !settings.modalAnalysis && hasCoupledFriction(specs);
    if (!coupled || specs.filter(c => c.frictionCoefficient > 0).length !== 2) {
      return run(coupled, max);
    }
    // Preserve single-iteration semantics and let the kernel reject invalid limits.
    if (!Number.isInteger(max) || max < 2) return run(false, max);

    const first = run(true, Math.min(COUPLED_LIMIT, Math.floor(max / 2)), true);
    if (first.contact.converged) return first;

    const used = first.contact.iterations;
    const result = run(false, max - used);
    result.contact.iterations += used;
    result.contact.warnings.unshift(
      'Coupled friction did not settle in ' + used + ' iterations. Retried with sequential contact recovery.'
    );
    return result;
  };
}
