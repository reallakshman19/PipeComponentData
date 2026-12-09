// Coalesce invalidations, including those requested while rendering.
export function createRenderScheduler(render){
 const renderGuard={active:false,queued:false,burst:0};
 let scheduledFlush=null;
 function requestRender(immediate=false) {
  renderGuard.burst += 1;
  if (renderGuard.active) { renderGuard.queued = true; if(immediate===true)scheduledFlush?.(); return; }
  renderGuard.active = true;
  const burst = renderGuard.burst;
  let flushed = false;
  const flush = () => {
    if (flushed) return;
    flushed = true;
    scheduledFlush=null;
    clearTimeout(fallbackTimer);
    renderGuard.queued = false;
    renderGuard.burst = 0;
    try { render(); } finally {
      renderGuard.active = false;
      if (renderGuard.queued || renderGuard.burst > burst) requestRender();
    }
  };
  const fallbackTimer = setTimeout(flush, 50);
  scheduledFlush=flush;
  if(immediate===true)flush();
  else if (typeof requestAnimationFrame === 'function') requestAnimationFrame(flush);
}

 return requestRender;
}
