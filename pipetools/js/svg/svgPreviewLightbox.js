import {selectedSvgPreviewDocument} from './sourceSvgExport.js';
let closeActive;
export function openSvgLightbox(svg) {
  if (typeof document === 'undefined' || !document.body) return false;
  const payload=selectedSvgPreviewDocument(svg);if(!payload)return false;
  closeActive?.();
  const previousFocus=document.activeElement;
  const dlg = document.createElement('div');
  dlg.className = 'svg-lightbox-modal';
  dlg.dataset.svgLightbox = 'true';
  dlg.setAttribute('role','dialog');dlg.setAttribute('aria-modal','true');dlg.setAttribute('aria-label','SVG Preview');
  dlg.innerHTML = '<div class="svg-lightbox-card"><div class="svg-lightbox-bar"><strong>SVG Preview</strong><button type="button" class="detail-icon-btn" data-close-lightbox="true">Close</button></div><div class="svg-lightbox-body"></div></div>';
  const frame=document.createElement('iframe');
  frame.title='Selected source drawing';frame.setAttribute('sandbox','');
  frame.style.cssText='width:100%;height:100%;min-height:0;border:0;background:#f8fafc';
  frame.srcdoc=payload;dlg.querySelector('.svg-lightbox-body').append(frame);
  const close = () => { dlg.remove(); window.removeEventListener('keydown', onKey); if(closeActive===close)closeActive=null;previousFocus?.focus?.(); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  closeActive=close;
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest?.('[data-close-lightbox]')) close(); });
  window.addEventListener('keydown', onKey);
  document.body.appendChild(dlg);
  dlg.querySelector('[data-close-lightbox]').focus();
  return true;
}
