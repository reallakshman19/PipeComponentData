/** Isolated background solver coordinator owned exclusively by 3D Iso Draw. */

let worker = null;
let activeRequestId = 0;
let previewRequestId = 0;
let lazyCompilerPromise = null;

function loadIsoCompiler() {
  if (!lazyCompilerPromise) {
    lazyCompilerPromise = Promise.all([
      import('../../../src/iso3d/isoSolverCompiler.js'),
      import('../../../src/iso3d/isoResultProjection.js'),
    ]).then(([compiler, projection]) => ({
      runIsoSolver: compiler.runIsoSolver,
      projectIsoSolveResult: projection.projectIsoSolveResult,
    }));
  }
  return lazyCompilerPromise;
}

function getWorker() {
  if (worker) return worker;
  if (typeof Worker !== 'function') return null;
  try {
    worker = new Worker(new URL('./isoSolveWorker.js', import.meta.url), { type: 'module' });
    return worker;
  } catch {
    return null;
  }
}

export function cancelIsoSolveJob(state) {
  activeRequestId += 1;
  previewRequestId += 1;
  if (worker) {
    worker.terminate();
    worker = null;
  }
  if (state?.iso3d?.job?.status === 'RUNNING') {
    state.iso3d = {
      ...state.iso3d,
      job: { ...state.iso3d.job, status: 'CANCELLED', error: 'Cancelled by user.' },
    };
  }
}

export function disposeIso3dWorker(state) {
  cancelIsoSolveJob(state);
}

/** Run isolated solver in Web Worker (falling back to lazy dynamic import only when Workers unavailable). */
export function startIsoSolveJob(state, rerender) {
  const iso = state.iso3d;
  const reqId = ++activeRequestId;
  const rows = [...(iso.catalog?.pipeRows ?? []), ...(iso.catalog?.rows ?? [])];
  const payload = { id: reqId, kind: 'solve', doc: iso.doc, solverMode: iso.solverMode, solverConfig: iso.solverConfig, componentRows: rows };

  state.iso3d = {
    ...iso,
    activeDrawer: 'solver',
    errorBanner: null,
    job: { status: 'RUNNING', requestId: reqId, solverId: iso.solverMode, result: iso.job?.result ?? null, error: null },
  };
  rerender();

  const w = getWorker();
  if (!w) {
    void loadIsoCompiler().then(({ runIsoSolver, projectIsoSolveResult }) => {
      if (reqId !== activeRequestId) return;
      const out = runIsoSolver(payload.doc, payload.solverMode, payload.solverConfig, { componentRows: rows });
      const projected = projectIsoSolveResult(out);
      state.iso3d = { ...state.iso3d, job: { status: out.ok ? 'DONE' : 'ERROR', requestId: reqId, solverId: projected.solverId, result: projected, error: out.ok ? null : (out.warnings?.[0] ?? 'Solve failed'), raw: out } };
      rerender();
    }).catch((err) => {
      if (reqId !== activeRequestId) return;
      state.iso3d = { ...state.iso3d, job: { status: 'ERROR', requestId: reqId, solverId: iso.solverMode, result: null, error: err.message } };
      rerender();
    });
    return;
  }

  const onMessage = (event) => {
    const msg = event.data ?? {};
    if (msg.id !== reqId || msg.kind !== 'solve') return;
    w.removeEventListener('message', onMessage);
    if (reqId !== activeRequestId) return;
    state.iso3d = {
      ...state.iso3d,
      job: !msg.ok
        ? { status: 'ERROR', requestId: reqId, solverId: state.iso3d.solverMode, result: null, error: msg.error }
        : { status: msg.out?.ok ? 'DONE' : 'ERROR', requestId: reqId, solverId: msg.projected?.solverId, result: msg.projected, error: msg.out?.ok ? null : (msg.out?.warnings?.[0] ?? 'Check missing inputs'), raw: msg.out, elapsedMs: msg.elapsedMs },
    };
    rerender();
  };
  w.addEventListener('message', onMessage);
  w.postMessage(payload);
}

/** Non-blocking live while-drawing thermal screen routed through the single Web Worker. */
export function scheduleIsoLivePreview(state, nextDoc, rerender) {
  if (!nextDoc?.segments?.length || !nextDoc.segments.every((s) => s.diameter > 0 && s.thickness > 0)) return;
  const w = getWorker();
  if (!w) return;
  const pId = ++previewRequestId;
  const onMsg = (event) => {
    const msg = event.data ?? {};
    if (msg.kind !== 'preview' || msg.id !== pId) return;
    w.removeEventListener('message', onMsg);
    if (pId !== previewRequestId || state.iso3d?.doc !== nextDoc || !msg.ok) return;
    state.iso3d = { ...state.iso3d, livePreview: msg.projected };
    rerender();
  };
  w.addEventListener('message', onMsg);
  w.postMessage({ id: pId, kind: 'preview', doc: nextDoc, solverConfig: state.iso3d.solverConfig });
}
