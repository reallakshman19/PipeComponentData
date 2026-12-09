// The legacy export follows the legacy exact-search catalog, not the broader
// PipeSpec runtime catalog. Non-catalog artifacts are explicit contract entries.
const auxiliary = [
  { path: 'data/indexes/component-search.index.json', kind: 'SEARCH_INDEX', family: 'ALL' },
  { path: 'data/indexes/override.index.json', kind: 'OVERRIDE_INDEX', family: 'ALL' },
  { path: 'data/overrides/project-overrides.sample.json', kind: 'OVERRIDE_PACK', family: 'ALL' },
];

export function legacyExportArtifacts(index) {
  if (!Array.isArray(index?.entries) || !index.entries.length) {
    throw new Error('Legacy search index contains no entries');
  }
  const packs = new Map();
  for (const { source, family } of index.entries) {
    if (typeof source !== 'string' || !/^data\/normalized\/[\w.-]+\.json$/.test(source) || !family) {
      throw new Error('Invalid legacy catalog source or family: ' + source);
    }
    if (packs.has(source) && packs.get(source) !== family) {
      throw new Error('Conflicting legacy catalog families: ' + source);
    }
    packs.set(source, family);
  }
  const normalized = [...packs].map(([path, family]) => ({ path, kind: 'NORMALIZED_DATA', family }));
  return [...normalized, ...auxiliary.map(row => ({ ...row }))].sort(comparePaths);
}

function comparePaths(a, b) {
  return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
}

export function sortedExportArtifacts(artifacts) {
  return artifacts.map(({ path, kind, family }) => ({ path, kind, family })).sort(comparePaths);
}

// Preserve existing valid manifest order and metadata. Newly indexed packs are
// appended in deterministic order; stale entries are removed only on --write.
export function reconcileLegacyExportManifest(manifest, index) {
  const expected = new Map(legacyExportArtifacts(index).map(row => [row.path, row]));
  const artifacts = [];
  for (const old of manifest.artifacts ?? []) {
    const row = expected.get(old.path);
    if (!row) continue;
    artifacts.push({ ...old, ...row });
    expected.delete(old.path);
  }
  artifacts.push(...expected.values());
  return { ...manifest, artifacts };
}
