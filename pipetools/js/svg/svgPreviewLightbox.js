import {serializeSelectedSvg} from './sourceSvgExport.js';
export function openSvgLightbox(svg) {
  if (typeof document === 'undefined' || !document.body) return false;
  document.querySelector('[data-svg-lightbox="true"]')?.remove();
  const dlg = document.createElement('div');
  dlg.className = 'svg-lightbox-modal';
  dlg.dataset.svgLightbox = 'true';
  dlg.innerHTML = `<div class="svg-lightbox-card"><div class="svg-lightbox-bar"><strong>SVG Preview</strong><button type="button" class="detail-icon-btn" data-close-lightbox="true">Close</button></div><div class="svg-lightbox-body">${serializeSelectedSvg(svg)}</div></div>`;
  const close = () => { dlg.remove(); window.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest?.('[data-close-lightbox]')) close(); });
  window.addEventListener?.('keydown', onKey);
  document.body.appendChild(dlg);
  return true;
}

