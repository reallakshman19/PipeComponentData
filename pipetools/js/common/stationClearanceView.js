const esc = value => String(value ?? '').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const mm = value => Number.isFinite(value) ? value.toFixed(2) : 'Unavailable';
const status = { STAGGERED: 'Staggered', COINCIDENT: 'Axial overlap', BELOW_LIMIT: 'Below limit', UNASSESSED: 'Unassessed', NO_MATCHING_HARDWARE: 'No opposing hardware' };

export function renderStationClearance(result) {
  if (!result) return '';
  if (!result.states.length) return '<p class="muted">Flange and guide clearance · Unassessed. Enter the footprints in Section Designer.</p>';
  const rows = result.states.flatMap(state => state.pairs.map(p => {
    const witness = p.governing ? [p.governing.left,p.governing.right].map(s => s.kind + ' ' + s.id + ' at X ' + mm(s.stationMm) + ' mm').join(' / ') : 'Unavailable';
    return `<tr data-rack-station-state="${esc(state.id)}" data-rack-station-pair="${esc(p.a + ' ' + p.b)}">
      <th scope="row">${esc(p.a)} / ${esc(p.b)}</th><td>${esc(state.label)}</td><td>${mm(p.minimumClearanceMm)}</td><td>${mm(p.requestedClearanceMm)}</td>
      <td>${mm(p.marginMm)}</td><td>${esc(status[p.stagger.flange.status])}</td><td>${esc(status[p.stagger.guide.status])}</td><td>${esc(witness)}</td></tr>`;
  })).join('');
  const governing = result.governing?.map(p => `<li>${esc(p.a)} / ${esc(p.b)} · Flange ${esc(status[p.stagger.flange])} · Guide ${esc(status[p.stagger.guide])} · Margin ${mm(p.marginMm)} mm</li>`).join('') ?? '';
  const moved = result.states.flatMap(state => state.pairs.flatMap(p => p.movement.map(m => ({ ...m, state: state.label }))));
  const unique = [...new Map(moved.map(m => [JSON.stringify([m.state,m.lineId,m.id]),m])).values()];
  const inputIssues = [...new Set(result.states.flatMap(state => state.pairs.flatMap(p => [
    ...p.coverage.filter(c => c.status === 'UNSPECIFIED').map(c => c.lineId + ' · ' + c.kind + ' locations unspecified'),
    ...p.issues.map(i => i.lineId + ' · ' + (i.id ? i.id + ' · ' : '') + i.message),
  ])))];
  return `<details open data-rack-station-clearance><summary>Flange and guide clearance</summary><p>${esc(result.basis)}</p>
    <ul>${governing}</ul><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Pair</th><th>State</th><th>Gap (mm)</th><th>Limit (mm)</th><th>Margin (mm)</th><th>Flanges</th><th>Guides</th><th>Governing footprints</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${inputIssues.length ? `<details><summary>Incomplete inputs</summary><ul>${inputIssues.map(issue => `<li>${esc(issue)}</li>`).join('')}</ul></details>` : ''}
    <details><summary>Hardware movement by state</summary><ul>${unique.map(m => `<li>${esc(m.state)} · ${esc(m.lineId)} ${esc(m.id)} · X/Y/Z ${m.displacementMm.map(mm).join(' / ')} mm</li>`).join('')}</ul></details></details>`;
}
