const stable = value => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().filter(key => value[key] !== undefined).map(key => [key, stable(value[key])])) : value;

function revision(value) {
  const source = JSON.stringify(stable(value));
  let a = 2166136261, b = 5381;
  for (let i = 0; i < source.length; i++) {
    a = Math.imul(a ^ source.charCodeAt(i), 16777619);
    b = Math.imul(b, 33) ^ source.charCodeAt(i);
  }
  return (a >>> 0).toString(16) + '-' + (b >>> 0).toString(16) + '-' + source.length;
}

export function designRevision(kind, state) {
  const globals = Object.fromEntries(Object.entries(state?.globalSettings ?? {}).filter(([key]) => !['executionMode', 'executionPolicy', 'unitSystem'].includes(key)));
  return revision(kind === 'rack' ? { lines: state?.lines, globalSettings: globals, structuralSettings: state?.structuralSettings }
    : { units: state?.units, loop: state?.loop, globals: state?.globals });
}

export function rackCatalogRevision({ pipeRows, flangeRows, componentRows } = {}) {
  return revision([pipeRows ?? null, flangeRows ?? null, componentRows ?? null]);
}
