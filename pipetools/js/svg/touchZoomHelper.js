export function computePinchScale({ initialDistance, currentDistance, initialScale, minScale = 0.25, maxScale = 5.0 }) {
  const d0 = Number(initialDistance);
  const d1 = Number(currentDistance);
  const s0 = Number(initialScale);
  if (!Number.isFinite(d0) || d0 <= 0 || !Number.isFinite(d1) || d1 <= 0 || !Number.isFinite(s0) || s0 <= 0) {
    return Number.isFinite(s0) && s0 > 0 ? s0 : 0.96;
  }
  const scaled = s0 * (d1 / d0);
  return Math.round(Math.min(maxScale, Math.max(minScale, scaled)) * 100) / 100;
}

// Keep the source point under the original two-finger midpoint stationary.
export function pinchPan({pan,initialMid,currentMid,center,initialScale,nextScale}){
 const ratio=nextScale/initialScale;
 return currentMid-center-ratio*(initialMid-center-pan);
}
export function bindTouchPinchZoom(canvas, { readViewport, setViewport, onPinchEnd, minScale = 0.25, maxScale = 5.0 } = {}) {
  if (!canvas || canvas.dataset.pinchBound === 'true') return;
  canvas.dataset.pinchBound = 'true';

  const pointers = new Map();
  let pinch = null;

  const beginPinchIfReady = () => {
    if (pointers.size !== 2) return;
    const [a, b] = [...pointers.values()];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (dist <= 4) return;
    const view = readViewport?.() || { scale: 0.96, panX: '0px', panY: '0px' };
    const box=canvas.querySelector('.source-svg-viewport')?.getBoundingClientRect()??canvas.getBoundingClientRect();
    pinch = {
      dist,centerX:(box.left+box.right)/2-(parseFloat(view.panX)||0),centerY:(box.top+box.bottom)/2-(parseFloat(view.panY)||0),
      scale: Number(view.scale) || 0.96,
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
      panX: parseFloat(view.panX) || 0,
      panY: parseFloat(view.panY) || 0,
    };
    canvas.dataset.pinchActive = 'true';
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    canvas.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    beginPinchIfReady();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      if (!pinch) {
        beginPinchIfReady();
        return;
      }
      e.preventDefault();
      const [a, b] = [...pointers.values()];
      const nextDist = Math.hypot(b.x - a.x, b.y - a.y);
      const nextScale = computePinchScale({ initialDistance: pinch.dist, currentDistance: nextDist, initialScale: pinch.scale, minScale, maxScale });
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      setViewport?.({
        scale: nextScale,
        panX: `${Math.round(pinchPan({pan:pinch.panX,initialMid:pinch.midX,currentMid:midX,center:pinch.centerX,initialScale:pinch.scale,nextScale}))}px`,
        panY: `${Math.round(pinchPan({pan:pinch.panY,initialMid:pinch.midY,currentMid:midY,center:pinch.centerY,initialScale:pinch.scale,nextScale}))}px`,
      });
    }
  });

  const endPointer = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size < 2 && pinch) {
      pinch = null;
      delete canvas.dataset.pinchActive;
      onPinchEnd?.();
    }
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('lostpointercapture', endPointer);
}
