const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const COPY_ICON = '<svg class="copy-icon-svg" viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 2.5h7A1.5 1.5 0 0 1 14 4v7.5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 4 11.5V4a1.5 1.5 0 0 1 1.5-1.5Z" fill="none" stroke="currentColor" stroke-width="1.35"/><path d="M2.5 5.5v6A2.5 2.5 0 0 0 5 14h5.5" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/></svg>';

export async function writeClipboardText(text) {
  const payload = String(text ?? '');
  // A successful synchronous copy is final. Do not issue a second asynchronous
  // write that could replace a newer selection's clipboard value.
  if(copySyncExecCommand(payload))return;
  if (globalThis.navigator?.clipboard?.writeText) {
    try {
      await globalThis.navigator.clipboard.writeText(payload);
      return;
    } catch (error) {
      throw error;
    }
  }
  throw new Error('clipboard unavailable');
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

const feedbackGeneration=new WeakMap();
async function performCopyFeedback(btn,text,isRaw){
 const generation=(feedbackGeneration.get(btn)??0)+1;
 feedbackGeneration.set(btn,generation);
 clearTimeout(Number(btn.dataset.copyTimer||0));
 let failed=false;
 try{await writeClipboardText(text);}catch{failed=true;}
 if(!btn.isConnected||feedbackGeneration.get(btn)!==generation)return;
 const message=failed?'Copy failed: clipboard unavailable':isRaw?'Copied raw value: '+text:'Copied '+text;
 btn.dataset.copied=failed?'error':'true';
 const original=btn.getAttribute('aria-label');
 btn.setAttribute('aria-label',message);
 const owner=btn.closest('#callout-panel,#inspector-panel,.panel')??btn.parentElement;
 if(owner){
  let output=owner.querySelector('[data-copy-announcement]');
  if(!output){output=btn.ownerDocument.createElement('span');output.dataset.copyAnnouncement='true';output.setAttribute('role','status');output.style.cssText='position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';owner.append(output);}
  output.textContent=message;
 }
 btn.dataset.copyTimer=String(setTimeout(()=>{
  if(feedbackGeneration.get(btn)!==generation)return;
  delete btn.dataset.copied;
  // Return to the action label, not an earlier transient result.
  btn.setAttribute('aria-label',btn.title||original||'Copy value');
 },failed?1800:1200));
}
