import {selectedDrawingTitle} from './svg/selectedDrawingIdentity.js';
import { refreshNativeDimensionLayout } from './svg/nativeDimensionLayout.js';
import { setMobileDialStageTab } from './mobileDialWorkbench.js';
import { loadMobileFiltersOpen, loadMobilePane, saveMobileFiltersOpen, saveMobilePane } from './storage/hudStateStore.js';

let explicitRowId=null;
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
  syncMobileTopbarOffset(root,shell);
  const bar=root.getElementById?.('mobile-workbench-bar');
  if(!bar||bar.dataset.mobileBound==='true')return;
  applyMobilePane(loadMobilePane(),root,false);
  applyMobileFiltersOpen(loadMobileFiltersOpen(),root,false);
  bar.dataset.mobileBound = 'true';
  if(typeof ResizeObserver==='function'){const observer=new ResizeObserver(()=>syncMobileTopbarOffset(root,shell));observer.observe(bar);const top=root.querySelector('.topbar');if(top)observer.observe(top);}
  const expand=root.querySelector('[data-mobile-expand-drawing]');
  expand?.addEventListener('click',()=>setExpandedDrawing(root,shell,shell.dataset.mobileDrawingExpanded!=='true'));
  root.addEventListener('click',event=>{
    if(event.target?.closest?.('[data-mobile-filter-close],[data-mobile-filter-backdrop]')){
     applyMobileFiltersOpen(false,root,true);
     root.querySelector('[data-mobile-filters-toggle]')?.focus();
    }
  });
  root.addEventListener('keydown',event=>{
   if(event.key!=='Escape'||event.defaultPrevented)return;
   if(root.querySelector('[data-drawing-more]')?.open)return;
   if(shell.dataset.mobileDrawingExpanded==='true'){setExpandedDrawing(root,shell,false);root.querySelector('[data-mobile-expand-drawing]')?.focus();}
   else if(shell.dataset.mobileModulesOpen==='true'){shell.dataset.mobileModulesOpen='false';root.getElementById?.('mobile-module-trigger')?.focus();}
   else if(shell.dataset.mobileFiltersOpen==='true'&&isMobileViewport()){applyMobileFiltersOpen(false,root,true);root.querySelector('[data-mobile-filters-toggle]')?.focus();}
  });
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', () => {syncMobileTopbarOffset(root, shell);if(!isMobileViewport()){setExpandedDrawing(root,shell,false);applyMobileFiltersOpen(false,root,true);}}, { passive: true });
  }

  bar.addEventListener('click', (event) => {
    const paneBtn = event.target?.closest?.('[data-mobile-pane-btn]');
    if (paneBtn) {
      const selected=shell.dataset.mobileExplicitSelection==='true';
      const pane=selected?paneBtn.dataset.mobilePaneBtn:'list';
      applyMobilePane(pane, root, true);
      const selector={list:'.table-panel',drawing:'#source-svg-panel',details:'#inspector-panel'}[pane];
      root.querySelector(selector)?.scrollIntoView({block:'start',behavior:'auto'});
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
  if(toggle){toggle.setAttribute('aria-expanded',String(open));const count=Number(toggle.dataset.filterCount||0);toggle.textContent=(count?'Filters ('+count+')':'Filters')+(open?' ▴':' ▾');}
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
  if (shell) {shell.dataset.activeModule = String(state?.activeModule || 'PipeSpec DB');shell.dataset.mobileExplicitSelection=String(Boolean(state.selectedRow));}
  if(explicitRowId!==null&&(!state.selectedRow||explicitRowId!==String(state.selectedRow.id)))explicitRowId=null;
  syncMobileTopbarOffset(root, shell);

  const toggle = root.querySelector?.('[data-mobile-filters-toggle]');
  if (toggle) {
    const f = state?.filters || {};
    const activeCount = Object.entries(f).filter(([k,v])=>!['component','valveType'].includes(k)&&Boolean(v)).length;
    toggle.dataset.filterCount=String(activeCount);
    const isOpen = shell?.dataset.mobileFiltersOpen === 'true';
    toggle.textContent = `${activeCount ? `Filters (${activeCount})` : 'Filters'} ${isOpen ? '▴' : '▾'}`;
  }
}

function syncMobileTopbarOffset(root, shell) {
  if (!shell?.style?.setProperty) return;
  const topbar = root?.querySelector?.('.topbar');
  const h = topbar?.getBoundingClientRect?.().height;
  if (Number.isFinite(h) && h > 40) shell.style.setProperty('--mobile-topbar-h', `${Math.ceil(h)}px`);
  const bar=root.getElementById?.('mobile-workbench-bar');
  const bh=bar?.getBoundingClientRect?.().height;
  if(Number.isFinite(bh)&&bh>0)shell.style.setProperty('--mobile-workbench-h',`${Math.ceil(bh)}px`);
}

export function notifyMobileRowSelected(rowId,root=document){
 explicitRowId=String(rowId);const shell=root.querySelector('.app-shell');if(shell)shell.dataset.mobileExplicitSelection='true';
 if(!isMobileViewport())return false;
 applyMobileFiltersOpen(false,root,true);applyMobilePane('drawing',root,true);setMobileDialStageTab('drawing',root,true);
 return true;
}

export function orderModulesForViewport(modules = [], isMobile = isMobileViewport()) {
  const list = [...modules];
  if (!isMobile) return list;
  const pinned = ['PipeSpec DB', '3D Iso Draw'].filter((m) => list.includes(m));
  return [...pinned, ...list.filter((m) => !pinned.includes(m))];
}

function setExpandedDrawing(root,shell,expanded){
 if(!shell)return;
 shell.dataset.mobileDrawingExpanded=String(expanded);
 const btn=root.querySelector('[data-mobile-expand-drawing]');
 if(btn){btn.textContent=expanded?'⤡':'⤢';btn.setAttribute('aria-label',expanded?'Close expanded view':'Expand drawing');btn.title=btn.getAttribute('aria-label');btn.setAttribute('aria-pressed',String(expanded));}
 const doc=root.ownerDocument??root;
 doc.body?.classList.toggle('mobile-pipespec-expanded',expanded);
 if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>refreshNativeDimensionLayout(root.querySelector('[data-pipespec-source-svg-host]')));
}
