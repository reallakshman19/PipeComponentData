import { describeIsoPressureInputs } from '../../../src/iso3d/isoPressureInputLabels.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function pressurePillHtml(pd) {
  if (!pd) return '';
  const segTag = pd.segmentId ? ` (${esc(pd.segmentId)})` : '';
  if (pd.missing?.length) {
    return `<div class="iso-warn-box">Wall check${segTag} needs ${esc(describeIsoPressureInputs(pd.missing))}.
      <button type="button" class="iso-mini-btn" data-iso-fix="process" data-iso-fix-seg="${esc(pd.segmentId)}">Open pressure design inputs</button></div>`;
  }
  const cls = pd.status === 'FAILED' ? 'is-err' : pd.status === 'PASSED' ? 'is-ok' : 'is-miss';
  const reqTxt = pd.requiredNominalMm != null ? `Req ${pd.requiredNominalMm.toFixed(2)} mm` : '—';
  const utilTxt = pd.utilization != null ? ` (${(pd.utilization * 100).toFixed(1)}%)` : '';
  return `<span class="iso-req-pill ${cls}">Wall check${segTag} · ${pd.status==='PARTIAL' ? 'Incomplete basis' : esc(pd.status ?? 'DONE')} · ${reqTxt}${utilTxt}</span>`;
}
