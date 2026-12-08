// Coalesce invalidations, including those requested while rendering.
export function createRenderScheduler(render){
 const renderGuard={active:false,queued:false,burst:0};
 function requestRender() {
  renderGuard.burst += 1;
  if (renderGuard.active) { renderGuard.queued = true; return; }
  renderGuard.active = true;
  const burst = renderGuard.burst;
  let flushed = false;
  const flush = () => {
    if (flushed) return;
    flushed = true;
    clearTimeout(fallbackTimer);
    renderGuard.queued = false;
    renderGuard.burst = 0;
    try { render(); } finally {
      renderGuard.active = false;
      if (renderGuard.queued || renderGuard.burst > burst) requestRender();
    }
  };
  const fallbackTimer = setTimeout(flush, 50);
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(flush);
}

 return requestRender;
}
