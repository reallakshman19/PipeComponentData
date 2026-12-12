import { refreshNativeDimensionLayout } from './svg/nativeDimensionLayout.js';
import { loadMobileFiltersOpen, loadMobilePane, saveMobileFiltersOpen, saveMobilePane } from './storage/hudStateStore.js';

export function isMobileViewport() {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(max-width: 768px)').matches;
  }
  return Number(window.innerWidth || 1024) <= 768;
}

export function initMobileViewBridge(root = document) {
  const shell = root.querySelector?.('.app-shell') || root.documentElement;
  if (!shell) return;
  applyMobilePane(loadMobilePane(), root, false);
  applyMobileFiltersOpen(loadMobileFiltersOpen(), root, false);
  syncMobileTopbarOffset(root, shell);

  const bar = root.getElementById?.('mobile-workbench-bar');
  if (!bar || bar.dataset.mobileBound === 'true') return;
  bar.dataset.mobileBound = 'true';
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', () => syncMobileTopbarOffset(root, shell), { passive: true });
  }

  bar.addEventListener('click', (event) => {
    const paneBtn = event.target?.closest?.('[data-mobile-pane-btn]');
    if (paneBtn) {
      applyMobilePane(paneBtn.dataset.mobilePaneBtn, root, true);
      return;
    }
    const filterToggle = event.target?.closest?.('[data-mobile-filters-toggle]');
    if (filterToggle) {
      const next = shell.dataset.mobileFiltersOpen !== 'true';
      applyMobileFiltersOpen(next, root, true);
    }
  });
}

export function applyMobilePane(pane, root = document, persist = true) {
  const active = persist ? saveMobilePane(pane) : (['list', 'drawing', 'details'].includes(pane) ? pane : 'list');
  const shell = root.querySelector?.('.app-shell');
  if (shell) shell.dataset.mobilePane = active;
  root.querySelectorAll?.('[data-mobile-pane-btn]').forEach((btn) => {
    const on = btn.dataset.mobilePaneBtn === active;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', String(on));
  });
  if(active==='drawing'&&isMobileViewport()&&typeof requestAnimationFrame==='function'){
    requestAnimationFrame(()=>{if(shell?.dataset.mobilePane==='drawing')refreshNativeDimensionLayout(root.querySelector?.('[data-pipespec-source-svg-host]'));});
  }
  return active;
}

export function applyMobileFiltersOpen(isOpen, root = document, persist = true) {
  const open = persist ? saveMobileFiltersOpen(Boolean(isOpen)) : Boolean(isOpen);
  const shell = root.querySelector?.('.app-shell');
  if (shell) shell.dataset.mobileFiltersOpen = open ? 'true' : 'false';
  const toggle = root.querySelector?.('[data-mobile-filters-toggle]');
  if (toggle) toggle.setAttribute('aria-expanded', String(open));
  return open;
}

export function syncMobileChromeState(state, root = document) {
  const shell = root.querySelector?.('.app-shell');
  const bar = root.getElementById?.('mobile-workbench-bar');
  const isDb = state?.activeModule === 'PipeSpec DB';
  if (bar) bar.hidden = !isDb;
  if (shell) shell.dataset.activeModule = String(state?.activeModule || 'PipeSpec DB');
  syncMobileTopbarOffset(root, shell);

  const toggle = root.querySelector?.('[data-mobile-filters-toggle]');
  if (toggle) {
    const f = state?.filters || {};
    const activeCount = ['subtype', 'endType', 'facing', 'classRating', 'schedule', 'nps'].filter((k) => Boolean(f[k])).length;
    const isOpen = shell?.dataset.mobileFiltersOpen === 'true';
    toggle.textContent = `${activeCount ? `Filters (${activeCount})` : 'Filters'} ${isOpen ? '▴' : '▾'}`;
  }
}

function syncMobileTopbarOffset(root, shell) {
  if (!shell?.style?.setProperty) return;
  const topbar = root?.querySelector?.('.topbar');
  const h = topbar?.getBoundingClientRect?.().height;
  if (Number.isFinite(h) && h > 40) shell.style.setProperty('--mobile-topbar-h', `${Math.ceil(h)}px`);
}

export function notifyMobileRowSelected(root = document) {
  if (!isMobileViewport()) return false;
  applyMobilePane('drawing', root, true);
  return true;
}
