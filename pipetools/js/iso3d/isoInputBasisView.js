import { describeIsoMemberInputs, summarizeIsoInputBasis } from '../../../src/iso3d/isoInputBasis.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const list = inputs => `<ul>${inputs.map(({label,value,unit,source}) =>
  `<li>${esc(label)} · ${value == null || value === '' ? 'Missing' : esc([value,unit,source].filter(Boolean).join(' '))}</li>`).join('')}</ul>`;
const detail = (...items) => esc(items.filter(Boolean).join(' · '));

export function renderIsoMemberInputBasis(segment) {
  const m = segment.meta ?? {};
  return `<details class="iso-warns-details"><summary>Member input sources</summary>
    <div>${detail(m.sourceRackLineId, m.rackGeometryBasis, m.catalogRowId)}</div>${list(describeIsoMemberInputs(segment))}</details>`;
}

export function renderIsoSolveInputBasis(job) {
  const ready = job.raw?.readiness;
  const groups = summarizeIsoInputBasis(ready?.geometry, ready?.baseSettings);
  if (!groups.length) return '';
  return `<details class="iso-warns-details"><summary>Calculation input sources</summary>
    ${groups.map(g=>`<div>${detail(g.rackLine, g.rackGeometry, g.sourceRow, g.members.join(', '))}${list(g.inputs)}</div>`).join('')}</details>`;
}
