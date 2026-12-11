export const esc = value => String(value ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
export const num = (value, digits = 2) => value != null && value !== '' && Number.isFinite(Number(value)) ? Number(value).toFixed(digits) : '—';
export const intFmt = value => value != null && value !== '' && Number.isFinite(Number(value)) ? Math.round(Number(value)).toLocaleString() : '—';
export const opts = (list, selected, label = value => value) => [...new Set([...list, ...(selected != null && selected !== '' ? [selected] : [])])]
  .map(value => `<option value="${esc(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${esc(label(value))}</option>`).join('');
export const kv = (label, value, id = '') => `<div class="bundle-kv-row"><span>${esc(label)}</span><strong${id ? ` id="${esc(id)}"` : ''}>${esc(value)}</strong></div>`;

export function metrics(entries) {
  return `<dl class="solver-metrics">${entries.map(([label, value, id]) => `<div><dt>${esc(label)}</dt><dd${id ? ` id="${esc(id)}"` : ''}>${esc(value)}</dd></div>`).join('')}</dl>`;
}

export function fieldset(title, body) {
  return `<fieldset class="solver-fieldset"><legend>${esc(title)}</legend><div class="bundle-form-grid">${body}</div></fieldset>`;
}
