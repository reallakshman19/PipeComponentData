// Only ISO case histories opt in. Ordinary explicit history arrays are unchanged.
// Integer ticks keep the final checkpoint exactly at full load.
const FULL = 1_000_000, START = 100_000, MIN = 1_000, MAX = 250_000;
const MAX_TRIALS = 64, MAX_CUTS = 8;

export function adaptiveContactSteps(targets, options) {
  const queue = [...targets], attempts = [];
  let phase = null;
  function start(index) {
    if (phase) return;
    const target = queue[index];
    const cold = target.category === 'SUSTAINED';
    if (!(cold ? options.sustained : options.thermal)) return;
    phase = { target, key:cold ? 'caseMechanicalFactor' : 'caseThermalFactor',
      accepted:0, end:cold ? START : FULL, cuts:0, trials:0, warmMisses:0 };
    queue[index] = trial();
  }
  function trial() {
    const { target, end, key } = phase;
    if (end === FULL) return target;
    return { ...target, id:target.id+'@'+end/FULL,
      settings:{...target.settings,[key]:end/FULL} };
  }
  function finish(index, contact, referenceStep) {
    if (!phase) return false;
    const { end, accepted, key } = phase;
    const width = end - accepted;
    const step = queue[index];
    const entry = { id:step.id, referenceStep, mechanicalFactor:step.settings.caseMechanicalFactor,
      thermalFactor:step.settings.caseThermalFactor, iterations:contact.iterations, converged:contact.converged };
    attempts.push(entry);
    phase.trials++;
    if (contact.converged && end === FULL) {
      phase = null;
      return false;
    }
    // Leave room for the target. Never commit an intermediate state as full load.
    if (!contact.converged && phase.trials + 1 + Math.ceil((FULL-accepted)/MAX) > MAX_TRIALS) {
      entry.stop = 'trial limit';
      return false;
    }
    if (!contact.converged) {
      const next = key === 'caseThermalFactor' && width === FULL ? START : Math.floor(width / 2);
      if (next < MIN || phase.cuts >= MAX_CUTS) {
        entry.stop = next < MIN ? 'minimum increment' : 'cutback limit';
        return false;
      }
      phase.cuts++;
      phase.end = accepted + next;
      queue[index] = trial();
      return true;
    }
    // Count only accepted increments recovered by a cold retry. Rejections
    // do not train the next seed. Each new target gets a fresh probe budget.
    const trials = contact.trials ?? [];
    if (trials[0]?.warm) {
      phase.warmMisses = trials[0].converged ? 0 : phase.warmMisses + 1;
    }
    phase.cuts = 0;
    phase.accepted = end;
    const next = Math.min(MAX, contact.iterations <= 8 ? Math.floor(width * 1.5) : width);
    phase.end = phase.trials + Math.ceil((FULL-end)/MAX) >= MAX_TRIALS ? Math.min(FULL,end+MAX) : Math.min(FULL,end+next);
    if (phase.end < FULL && FULL-phase.end < MIN) phase.end = FULL-MIN;
    queue.splice(index+1,0,trial());
    return false;
  }
  return {queue, attempts, start, finish,
    allowWarm: () => !phase || phase.warmMisses < 2,
  };
}
