import {selectedDrawingTitle} from './svg/selectedDrawingIdentity.js';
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
  const expand=root.querySelector('[data-mobile-expand-drawing]');
  expand?.addEventListener('click',()=>setExpandedDrawing(root,shell,shell.dataset.mobileDrawingExpanded!=='true'));
  root.addEventListener('click',event=>{
    if(event.target?.closest?.('[data-mobile-filter-close],[data-mobile-filter-backdrop]')){
     applyMobileFiltersOpen(false,root,true);
     root.querySelector('[data-mobile-filters-toggle]')?.focus();
    }
  });
  root.addEventListener('keydown',event=>{
   if(event.key!=='Escape')return;
   if(shell.dataset.mobileDrawingExpanded==='true')setExpandedDrawing(root,shell,false);
   else if(shell.dataset.mobileFiltersOpen==='true'&&isMobileViewport())applyMobileFiltersOpen(false,root,true);
  });
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', () => {syncMobileTopbarOffset(root, shell);if(!isMobileViewport())setExpandedDrawing(root,shell,false);}, { passive: true });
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
  if(active!=='drawing'&&shell?.dataset.mobileDrawingExpanded==='true')setExpandedDrawing(root,shell,false);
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
  const backdrop=root.querySelector?.('[data-mobile-filter-backdrop]');if(backdrop)backdrop.hidden=!open;
  return open;
}

export function syncMobileChromeState(state, root = document) {
  const shell = root.querySelector?.('.app-shell');
  const bar = root.getElementById?.('mobile-workbench-bar');
  const isDb = state?.activeModule === 'PipeSpec DB';
  if (bar) bar.hidden = !isDb;
  if(!isDb&&shell?.dataset.mobileDrawingExpanded==='true')setExpandedDrawing(root,shell,false);
  if(!isDb&&shell?.dataset.mobileFiltersOpen==='true')applyMobileFiltersOpen(false,root,true);
  const summary=root.querySelector('[data-mobile-selection-summary]');
  if(summary)summary.textContent=state.selectedRow?selectedDrawingTitle(state.selectedRow):'Select a component';
  if (shell) shell.dataset.activeModule = String(state?.activeModule || 'PipeSpec DB');
  syncMobileTopbarOffset(root, shell);

  const toggle = root.querySelector?.('[data-mobile-filters-toggle]');
  if (toggle) {
    const f = state?.filters || {};
    const activeCount = Object.entries(f).filter(([k,v])=>!['component','valveType'].includes(k)&&Boolean(v)).length;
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
  applyMobileFiltersOpen(false,root,true);
  applyMobilePane('drawing', root, true);
  return true;
}

function setExpandedDrawing(root,shell,expanded){
 if(!shell)return;
 shell.dataset.mobileDrawingExpanded=String(expanded);
 const btn=root.querySelector('[data-mobile-expand-drawing]');
 if(btn){btn.textContent=expanded?'Close expanded view':'Expand';btn.setAttribute('aria-pressed',String(expanded));}
 const doc=root.ownerDocument??root;
 doc.body?.classList.toggle('mobile-pipespec-expanded',expanded);
 if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>refreshNativeDimensionLayout(root.querySelector('[data-pipespec-source-svg-host]')));
}
