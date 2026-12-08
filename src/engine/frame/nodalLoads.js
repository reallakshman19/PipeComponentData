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


// Ordered terms preserve source loads and explicit zero.
export function applyNodeLoadTerms(loads,nodeId,terms=[]){
 const out={...loads};for(const t of terms){if(t.nodeId!==nodeId)continue;const k=({mx:'rx',my:'ry',mz:'rz'})[t.dof]??t.dof;if(!['x','y','z','rx','ry','rz'].includes(k)||!Number.isFinite(t.value)||!['ADD','REPLACE'].includes(t.mode))throw Error('Invalid nodal load term on '+nodeId);out[k]=t.mode==='ADD'?(out[k]??0)+t.value:t.value;}return out;
}
