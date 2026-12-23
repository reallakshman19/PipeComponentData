// CII element ends are source nodes. A bend's CP belongs to the incoming
// element's TO node. Its tangent points are not the element's endpoints.
export function ciiNodeId(component, role) {
  const raw = component?.rawAttributes;
  const field = role === 'SUPPORT_POINT' ? 'CII-NODE'
    : role === 'CP' && raw?.['CII-ELEMENT-TYPE'] === 'BEND' ? 'CII-TO-NODE'
    : role === 'EP1' ? 'CII-FROM-NODE' : role === 'EP2' ? 'CII-TO-NODE' : null;
  const value = raw?.[field];
  return /^\d+$/.test(String(value)) && Number(value) > 0 ? String(value) : null;
}

export function ciiKey(id, pointKey) {
  // Some exports reuse a number at a remote position. Keep both locations.
  return 'cii:' + id + ':' + pointKey;
}
