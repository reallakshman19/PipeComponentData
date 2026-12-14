const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const COPY_ICON = '<svg class="copy-icon-svg" viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 2.5h7A1.5 1.5 0 0 1 14 4v7.5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 4 11.5V4a1.5 1.5 0 0 1 1.5-1.5Z" fill="none" stroke="currentColor" stroke-width="1.35"/><path d="M2.5 5.5v6A2.5 2.5 0 0 0 5 14h5.5" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/></svg>';

export async function writeClipboardText(text) {
  const payload = String(text ?? '');
  const syncCopied = copySyncExecCommand(payload);
  if (globalThis.navigator?.clipboard?.writeText) {
    try {
      await globalThis.navigator.clipboard.writeText(payload);
      return;
    } catch (error) {
      if (syncCopied) return;
      throw error;
    }
  }
  if (!syncCopied) throw new Error('clipboard unavailable');
}

function copySyncExecCommand(payload) {
  const doc = globalThis.document;
  if (!doc?.body || typeof doc.execCommand !== 'function') return false;
  const active = doc.activeElement;
  const ta = Object.assign(doc.createElement('textarea'), { value: payload, readOnly: true });
  ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;pointer-events:none';
  doc.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = Boolean(doc.execCommand('copy'));
  } catch {
    ok = false;
  }
  ta.remove();
  if (active && typeof active.focus === 'function' && doc.contains?.(active)) {
    active.focus({ preventScroll: true });
  }
  return ok;
}

export function extractRawNumericValue(formatted) {
  const text = String(formatted ?? '').trim();
  const match = text.match(/[-+]?\d+(?:\.\d+)?/);
  return match ? match[0] : text;
}

export function copyIconButtonHtml({ value, rawValue, label = 'value', compact = false, className = '' } = {}) {
  const formatted = String(value ?? '').trim();
  if (!formatted || formatted === '—' || formatted === '-') return '';
  const raw = String(rawValue ?? extractRawNumericValue(formatted));
  const cls = ['copy-spec-btn', compact ? 'compact' : '', className].filter(Boolean).join(' ');
  const aria = `Copy ${label}: ${formatted} (Shift+click for ${raw})`;
  return `<button type="button" class="${esc(cls)}" data-copy-value="${esc(formatted)}" data-copy-raw="${esc(raw)}" aria-label="${esc(aria)}" title="${esc(aria)}">${COPY_ICON}</button>`;
}

export function bindDelegatedCopyButtons(root = globalThis.document) {
  if (!root || typeof root.addEventListener !== 'function') return;
  const markerHost = root.documentElement || root;
  if (markerHost.dataset?.copyDelegated === 'true') return;
  if (markerHost.dataset) markerHost.dataset.copyDelegated = 'true';

  root.addEventListener('click', (event) => {
    const btn = event.target?.closest?.('[data-copy-value]');
    if (!btn) return;
    event.preventDefault();
    event.stopPropagation();
    const text = event.shiftKey && btn.dataset.copyRaw ? btn.dataset.copyRaw : btn.dataset.copyValue;
    if (!text) return;
    void performCopyFeedback(btn, text, event.shiftKey);
  });
}

async function performCopyFeedback(btn, text, isRaw) {
  try {
    await writeClipboardText(text);
    btn.dataset.copied = 'true';
    const status = globalThis.document?.querySelector?.('[data-detail-status]');
    if (status) status.textContent = isRaw ? `Copied raw value: ${text}` : `Copied ${text}`;
    clearTimeout(Number(btn.dataset.copyTimer || 0));
    const timer = setTimeout(() => {
      delete btn.dataset.copied;
    }, 1200);
    btn.dataset.copyTimer = String(timer);
  } catch {
    clearTimeout(Number(btn.dataset.copyTimer || 0));
    btn.dataset.copied = 'error';
    const status = globalThis.document?.querySelector?.('[data-detail-status]');
    if (status) status.textContent = 'Copy failed: clipboard unavailable';
    btn.dataset.copyTimer = String(setTimeout(()=>{delete btn.dataset.copied;},1800));
  }
}
