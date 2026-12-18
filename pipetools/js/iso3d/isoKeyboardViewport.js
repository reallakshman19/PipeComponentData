export function bindIsoKeyboardViewport(hud) {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  let previousHeight = viewport.height;
  const resize = () => {
    const smaller = viewport.height < previousHeight - 48;
    previousHeight = viewport.height;
    const field = document.activeElement;
    if (!smaller || !hud.contains(field) || field.tagName!=='INPUT') return;
    requestAnimationFrame(() => {
      if (document.activeElement !== field) return;
      const rect = field.getBoundingClientRect();
      const apply = field.form?.querySelector('[type="submit"], [data-iso-apply-gaps]');
      const footer = apply?.getBoundingClientRect();
      const bottom = footer && footer.bottom - rect.top < viewport.height - 32 ? footer.bottom : rect.bottom;
      const covered = bottom - viewport.offsetTop - viewport.height + 16;
      if (covered > 0) window.scrollBy(0,covered);
    });
  };
  viewport.addEventListener('resize',resize);
  return () => viewport.removeEventListener('resize',resize);
}

// Keep active draft and keyboard position through worker/catalogue re-renders.
export function rememberIsoInput(host) {
  const el=document.activeElement;
  if (!el || !host.contains(el) || !['INPUT','TEXTAREA'].includes(el.tagName)) return null;
  const attr=Array.from(el.attributes).find(a=>a.name.startsWith('data-iso-')||a.name==='data-proc'||a.name==='data-sup');
  if (!attr || el.type==='file'||el.type==='checkbox'||el.type==='radio') return null;
  return {el,attr:attr.name,attrValue:attr.value,value:el.value,start:el.selectionStart,end:el.selectionEnd,
    hudKey:el.closest('[data-iso-hud-body]')?.dataset.isoHudKey};
}
export function restoreIsoInput(host, focus) {
  if (!focus || focus.el.isConnected) return;
  const scope=focus.hudKey ? host.querySelector('[data-iso-hud-body]') : host;
  if (focus.hudKey && scope.dataset.isoHudKey!==focus.hudKey) return;
  const el=[...scope.querySelectorAll('['+focus.attr+']')].find(x=>x.getAttribute(focus.attr)===focus.attrValue);
  if (!el||el.disabled) return;
  if (!['data-iso-range-len','data-iso-len-slider'].includes(focus.attr)) el.value=focus.value;
  el.focus({preventScroll:true});
  if (focus.start!==null) try { el.setSelectionRange(focus.start,focus.end); } catch {}
}
