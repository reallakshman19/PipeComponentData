// The index and runtime must resolve identical ordered packs identically.
// Later packs supersede earlier rows; original source packs remain intact.
export function canonicalCatalogRows(rows = []) {
  const byId = new Map();
  for (const row of rows) {
    if (row && typeof row === 'object') byId.set(row.id || Symbol(), row);
  }
  return [...byId.values()];
}
