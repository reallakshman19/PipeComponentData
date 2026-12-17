export const MOBILE_STAGE_ORDER = ['rows', 'drawing', 'specs', 'inspector'];

export function watchMobileBreakpoint(shell, onChange) {
  if (!shell || shell.dataset.bpWatched === 'true' || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
  shell.dataset.bpWatched = 'true';
  const mq = window.matchMedia('(max-width: 768px)');
  mq.addEventListener?.('change', () => onChange());
}

const IGNORE_SELECTOR = 'button, a, input, select, textarea, summary, [data-no-stage-swipe], [data-pipespec-source-svg-host], #source-svg-panel, .svg-stage, .svg-canvas';

export function isSwipeIgnoredTarget(target) {
  return Boolean(target?.closest?.(IGNORE_SELECTOR));
}

export function isCanvasZoomedOrPanned(canvas) {
  if (!canvas) return false;
  const zoom = parseFloat(canvas.style.getPropertyValue('--svg-zoom') || '1');
  const panX = parseFloat(canvas.style.getPropertyValue('--svg-pan-x') || '0');
  const panY = parseFloat(canvas.style.getPropertyValue('--svg-pan-y') || '0');
  return zoom > 1.06 || Math.abs(panX) > 2 || Math.abs(panY) > 2;
}

export function stepMobileStage(current, delta) {
  const idx = Math.max(0, MOBILE_STAGE_ORDER.indexOf(current));
  const next = Math.max(0, Math.min(MOBILE_STAGE_ORDER.length - 1, idx + delta));
  return MOBILE_STAGE_ORDER[next];
}

export function bindMobileStageSwipe(root, getStage, onStepStage, isMobileFn) {
  const workspace = root.getElementById?.('pipespec-workspace');
  if (!workspace || workspace.dataset.swipeBound === 'true') return;
  workspace.dataset.swipeBound = 'true';
  let start = null;
  let pointers = 0;

  workspace.addEventListener('pointerdown', (event) => {
    pointers += 1;
    if (pointers > 1 || event.button !== 0 || !isMobileFn()) {
      start = null;
      return;
    }
    const shell = root.querySelector?.('.app-shell');
    if (shell?.dataset.mobileDialUi !== 'true') return;
    if (isSwipeIgnoredTarget(event.target)) return;
    const tableFrame = event.target?.closest?.('.table-frame');
    start = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      tableFrame,
      scrollLeft: tableFrame ? tableFrame.scrollLeft : 0,
    };
  });

  const clear = () => {
    pointers = Math.max(0, pointers - 1);
    start = null;
  };

  workspace.addEventListener('pointercancel', clear);
  workspace.addEventListener('pointerup', (event) => {
    const active = start;
    clear();
    if (!active || active.id !== event.pointerId || !isMobileFn()) return;
    if (active.tableFrame && Math.abs(active.tableFrame.scrollLeft - active.scrollLeft) > 4) return;
    const dx = event.clientX - active.x;
    const dy = event.clientY - active.y;
    if (Math.abs(dx) < 48 || Math.abs(dx) <= Math.abs(dy) * 1.4) return;
    const next = stepMobileStage(getStage(), dx < 0 ? 1 : -1);
    if (next !== getStage()) onStepStage(next);
  });
}
