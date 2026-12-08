const AUTO_FIT_PADDING = 10;
const AUTO_FIT_MIN_SCALE = 0.28;
const AUTO_FIT_MAX_SCALE = 1.0;
const AUTO_FIT_FALLBACK = Object.freeze({ panX: '0px', panY: '0px', scale: 0.96, source: 'auto-fit-fallback' });

export function computeAutoSourceSvgOffset(container) {
  const canvas = container?.closest?.('.source-svg-canvas');
  const viewport = container?.querySelector?.('.source-svg-viewport');
  if (!canvas || !viewport) return { ...AUTO_FIT_FALLBACK };

  const previousTransform = viewport.style.getPropertyValue('transform');
  const previousPriority = viewport.style.getPropertyPriority('transform');
  const previousTransition = viewport.style.getPropertyValue('transition');
  viewport.style.setProperty('transition', 'none', 'important');
  viewport.style.setProperty('transform', 'none', 'important');
  void viewport.offsetWidth;

  const canvasRect = container.getBoundingClientRect();
  const target = viewport.querySelector?.('[data-dxf-symbol-svg], img.dxf-symbol-img') || viewport;
  const targetRect = target.getBoundingClientRect();

  if (previousTransform) viewport.style.setProperty('transform', previousTransform, previousPriority || '');
  else viewport.style.removeProperty('transform');
  if (previousTransition) viewport.style.setProperty('transition', previousTransition);
  else viewport.style.removeProperty('transition');

  if (!usableRect(canvasRect) || !usableRect(targetRect)) return { ...AUTO_FIT_FALLBACK };

  const availableWidth = Math.max(canvasRect.width - AUTO_FIT_PADDING * 2, canvasRect.width * 0.55);
  const availableHeight = Math.max(canvasRect.height - AUTO_FIT_PADDING * 2, canvasRect.height * 0.55);
  const scale = clamp(Math.min(availableWidth / targetRect.width, availableHeight / targetRect.height), AUTO_FIT_MIN_SCALE, AUTO_FIT_MAX_SCALE);
  let panX = Math.round((canvasRect.left + canvasRect.width / 2) - (targetRect.left + targetRect.width / 2));
  let panY = Math.round((canvasRect.top + canvasRect.height / 2) - (targetRect.top + targetRect.height / 2));
  if (Math.abs(panX) > canvasRect.width * 0.75) panX = 0;
  if (Math.abs(panY) > canvasRect.height * 0.75) panY = 0;

  return {
    panX: `${panX}px`,
    panY: `${panY}px`,
    scale: Math.round(scale * 1000) / 1000,
    source: 'auto-fit-measured'
  };
}

function usableRect(rect) {
  return rect && Number.isFinite(rect.width) && Number.isFinite(rect.height) && rect.width > 1 && rect.height > 1;
}

function clamp(value, min, max) {
  if (!Number.isFinite(value)) return AUTO_FIT_FALLBACK.scale;
  return Math.min(max, Math.max(min, value));
}
