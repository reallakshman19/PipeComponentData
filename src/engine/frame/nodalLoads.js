export function normalizeMomentKeys(nodeLoads = {}, caseLoads = {}) {
  const norm = (src) => {
    const out = { ...(src || {}) };
    for (const [m, r] of [['mx', 'rx'], ['my', 'ry'], ['mz', 'rz']]) {
      if (Object.hasOwn(out, m)) { out[r] = out[r] ?? out[m]; delete out[m]; }
    }
    return out;
  };
  return { ...norm(nodeLoads), ...norm(caseLoads) };
}

