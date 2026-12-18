/** Dedicated isolated Web Worker for 3D Iso Draw solvers (zero link to network3d). */

import { runIsoSolver } from '../../../src/iso3d/isoSolverCompiler.js';
import { projectIsoSolveResult } from '../../../src/iso3d/isoResultProjection.js';

globalThis.addEventListener('message', (event) => {
  const { id, inputFingerprint, kind = 'solve', doc, solverMode, solverConfig, componentRows } = event.data ?? {};
  const start = performance.now();
  try {
    const mode = kind === 'preview' ? 'gc3d-cantilever' : solverMode;
    const out = runIsoSolver(doc, mode, solverConfig, { componentRows: componentRows ?? [] });
    const projected = projectIsoSolveResult(out);
    globalThis.postMessage({
      id,
      inputFingerprint,
      kind,
      ok: true,
      out,
      projected,
      elapsedMs: performance.now() - start,
    });
  } catch (err) {
    globalThis.postMessage({ id, inputFingerprint, kind, ok: false, error: err?.message || String(err) });
  }
});
