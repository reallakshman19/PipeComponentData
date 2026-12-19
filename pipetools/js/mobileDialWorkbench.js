import { iconSvg } from './svg/icons.js';
import { mountCurvedDial } from './mobileDialControl.js';
import { refreshNativeDimensionLayout } from './svg/nativeDimensionLayout.js';
import {
  buildHorizontalDialModel,
  buildLeftDialModel,
  buildPrimaryReadout,
  buildQuickFilterChips,
  buildRightDialModel,
  displayDialNps,
  prettyDialLabel,
} from './mobileDialModel.js';
import { loadMobileDialStageTab, saveMobileDialStageTab } from './storage/hudStateStore.js';
import { bindMobileStageSwipe, watchMobileBreakpoint } from './mobileStageSwipe.js';

const compactChip = (v) => prettyDialLabel(v).replace(/^ASME\s+B16\.47\s+Series\s+([AB])$/i, 'B16.47-$1').replace(/^ASME\s+/i, '');

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let preferBranchMode = false;
let lastComponent = null;
const isMobile = () => (typeof window === 'undefined' ? true : (window.matchMedia ? window.matchMedia('(max-width: 768px)').matches : window.innerWidth <= 768));
let latestCtx = null;

export function syncMobileComponentRibbon(state, familyList = [], actions, root = document) {
  const host = root.getElementById?.('mobile-component-ribbon');
  if (!host) return;
  const active = String(state?.filters?.component ?? 'VALVE').toUpperCase();
  host.innerHTML = familyList.map((item) => {
    const key = String(item.family ?? '').toUpperCase();
    const isCurrent = key === active;
    const disabled = key === 'SUPPORT' ? 'disabled aria-disabled="true" title="Support tab disabled"' : '';
    return `<button type="button" class="mobile-ribbon-btn ${isCurrent ? 'active' : ''}" data-group="component" data-card="${esc(key)}" ${disabled}>${iconSvg(key)}<span>${esc(item.label)}</span><small>${esc(item.rowCount ?? 0)}</small></button>`;
  }).join('');
  host.querySelectorAll('[data-card]').forEach((b) => { b.onclick = () => actions?.setFilter?.(b.dataset.group, b.dataset.card); });
}

export function syncMobileDialWorkbench(state, actions, root = document) {
  const shell = root.querySelector?.('.app-shell');
  if (!shell) return;
  const isDb = state?.activeModule === 'PipeSpec DB';
  shell.dataset.mobileDialUi = isDb ? 'true' : 'false';
  latestCtx = { state, actions, root };
  watchMobileBreakpoint(shell, () => {
    const { state, actions, root } = latestCtx;
    syncMobileDialWorkbench(state, actions, root);
    // PipeSpec and Iso Draw build breakpoint-specific controls. Other workspaces
    // resize in place, preserving their plotted results and native disclosures.
    if (state.activeModule === 'PipeSpec DB' || state.activeModule === '3D Iso Draw') actions?.rerender?.(true);
  });
  syncStageBar(state, root, shell);
  if (!isDb && state?.activeModule !== '3D Iso Draw') shell.dataset.mobileModulesOpen = 'false';
  syncModuleTrigger(state, root, shell);
  if (!isDb || !isMobile()) return;
  const comp = String(state?.filters?.component ?? 'VALVE').toUpperCase();
  if (lastComponent !== comp) {
    lastComponent = comp;
    preferBranchMode = false;
  }
  syncReadoutBar(state, root);
  syncDialDeck(state, actions, root);
}

function syncModuleTrigger(state, root, shell) {
  const btn = root.getElementById?.('mobile-module-trigger');
  if (!btn) return;
  const label = state?.activeModule === 'PipeSpec DB' ? 'Spec DB' : (state?.activeModule ?? 'Spec DB');
  const open = shell.dataset.mobileModulesOpen === 'true';
  btn.textContent = `${label} ${open ? '▴' : '▾'}`;
  btn.setAttribute('aria-expanded', String(open));
  if (btn.dataset.bound !== 'true') {
    btn.dataset.bound = 'true';
    btn.addEventListener('click', () => {
      const next = shell.dataset.mobileModulesOpen !== 'true';
      shell.dataset.mobileModulesOpen = String(next);
      btn.textContent = `${btn.textContent.replace(/[▴▾]$/, '').trim()} ${next ? '▴' : '▾'}`;
      btn.setAttribute('aria-expanded', String(next));
    });
    root.addEventListener('click', (e) => {
      if (shell.dataset.mobileModulesOpen !== 'true') return;
      if (e.target?.closest?.('#mobile-module-trigger')) return;
      if (e.target?.closest?.('.module-tabs .tab-btn') || !e.target?.closest?.('.module-nav-row')) {
        shell.dataset.mobileModulesOpen = 'false';
        btn.textContent = btn.textContent.replace(/▴$/, '▾');
        btn.setAttribute('aria-expanded', 'false');
      }
    });
  }
}

export function setMobileDialStageTab(tab, root = document, persist = true) {
  const active = persist ? saveMobileDialStageTab(tab) : (['drawing', 'rows', 'specs', 'inspector'].includes(tab) ? tab : 'drawing');
  const shell = root.querySelector?.('.app-shell');
  const prev = shell?.dataset.mobileStage;
  if (shell) shell.dataset.mobileStage = active;
  root.querySelectorAll?.('[data-mobile-stage-btn]').forEach((btn) => {
    const on = btn.dataset.mobileStageBtn === active;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', String(on));
  });
  if ((persist || (prev && prev !== active)) && active === 'drawing' && isMobile() && typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => { if (shell?.dataset.mobileStage === 'drawing') refreshNativeDimensionLayout(root.querySelector?.('[data-pipespec-source-svg-host]')); });
  }
  return active;
}

function syncStageBar(state, root, shell) {
  const bar = root.getElementById?.('mobile-stage-bar');
  if (!bar) return;
  const activeTab = shell.dataset.mobileStage || loadMobileDialStageTab();
  setMobileDialStageTab(activeTab, root, false);
  const count = state?.rows?.length ?? 0;
  const rowsBtn = bar.querySelector('[data-mobile-stage-btn="rows"]');
  if (rowsBtn) rowsBtn.textContent = `Rows (${count})`;
  const summary = bar.querySelector('[data-mobile-stage-summary]');
  if (summary) summary.textContent = formatStageTitle(state?.selectedRow, state?.filters, count);
  if (bar.dataset.bound !== 'true') {
    bar.dataset.bound = 'true';
    bar.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('[data-mobile-stage-btn]');
      if (!btn) return;
      setMobileDialStageTab(btn.dataset.mobileStageBtn, root, true);
    });
  }
  bindMobileStageSwipe(root, () => shell.dataset.mobileStage || loadMobileDialStageTab(), (next) => setMobileDialStageTab(next, root, true), isMobile);
}

function syncReadoutBar(state, root) {
  const bar = root.getElementById?.('mobile-readout-bar');
  if (!bar) return;
  const parts = buildPrimaryReadout(state?.selectedRow);
  bar.hidden = !parts.length;
  bar.innerHTML = parts.map((p) => `<span class="mobile-readout-item"><b>${esc(p.label)}</b> <strong>${esc(p.value)}</strong></span>`).join('');
}

function syncDialDeck(state, actions, root) {
  const rows = state?.allRows ?? [];
  const filters = state?.filters ?? {};
  const leftModel = buildLeftDialModel(rows, filters);
  const rightModel = buildRightDialModel(rows, filters);
  const horizModel = buildHorizontalDialModel(rows, filters, rightModel, preferBranchMode);
  const chips = buildQuickFilterChips(rows, filters);

  const horizStrip = root.getElementById?.('mobile-horiz-chips');
  if (horizStrip) {
    const chipHtml = chips.map((g) => `<span class="mobile-qchip-group"><b>${esc(g.label)}:</b>${g.items.slice(0, 4).map((it) => `<button type="button" class="mobile-qchip ${String(g.active) === String(it.value) ? 'active' : ''}" data-qfilter-key="${esc(g.key)}" data-qfilter-val="${esc(it.value)}">${esc(compactChip(it.value))}</button>`).join('')}</span>`).join('');
    const branchToggle = horizModel.canToggleBranch ? `<button type="button" class="mobile-qchip branch-toggle ${preferBranchMode ? 'active' : ''}" data-toggle-branch-mode="true">${preferBranchMode ? 'Branch*' : 'Sch | Brn'}</button>` : '';
    const jumpsHtml = (rightModel.jumps ?? []).map((j) => `<button type="button" class="mobile-qchip mobile-jump-btn" data-jump-target="${esc(j.target)}">${esc(j.label)}</button>`).join('');
    horizStrip.innerHTML = `${chipHtml}${branchToggle}${jumpsHtml}`;
    horizStrip.hidden = !chipHtml && !branchToggle && !jumpsHtml;
    horizStrip.querySelectorAll('[data-qfilter-key]').forEach((b) => { b.onclick = () => actions.setFilter?.(b.dataset.qfilterKey, String(filters[b.dataset.qfilterKey] ?? '') === b.dataset.qfilterVal ? '' : b.dataset.qfilterVal); });
    horizStrip.querySelectorAll('[data-jump-target]').forEach((b) => { b.onclick = () => actions.setFilter?.(rightModel.filterKey, b.dataset.jumpTarget); });
    const bt = horizStrip.querySelector('[data-toggle-branch-mode]');
    if (bt) bt.onclick = () => { preferBranchMode = !preferBranchMode; syncDialDeck(state, actions, root); };
  }

  const horizHost = root.getElementById?.('mobile-horiz-dial');
  if (horizHost) {
    mountCurvedDial(horizHost, {
      axis: 'horizontal', side: 'horiz', label: horizModel.label, items: horizModel.items, activeValue: horizModel.activeValue,
      onSelect: (val) => {
        if (horizModel.filterKey === 'npsBranch') {
          const run = rightModel.activeRun;
          if (run) actions.setFilter?.('nps', val ? `${run}x${val}` : run);
          return;
        }
        if (horizModel.filterKey) actions.setFilter?.(horizModel.filterKey, val);
      },
    });
  }

  const leftHost = root.getElementById?.('mobile-left-dial');
  if (leftHost) {
    mountCurvedDial(leftHost, {
      axis: 'vertical', side: 'left', label: leftModel.label, items: leftModel.items, activeValue: leftModel.activeValue,
      onSelect: (val) => actions.setFilter?.(leftModel.filterKey, val),
    });
  }

  const rightHost = root.getElementById?.('mobile-right-dial');
  if (rightHost) {
    mountCurvedDial(rightHost, {
      axis: 'vertical', side: 'right', label: rightModel.label, items: rightModel.items, activeValue: rightModel.activeValue,
      onSelect: (val) => actions.setFilter?.(rightModel.filterKey, val),
    });
  }

  syncDialHub(state, actions, root, leftModel, rightModel);
}

function syncDialHub(state, actions, root, leftModel, rightModel) {
  const hub = root.getElementById?.('mobile-dial-hub');
  if (!hub) return;
  const count = state?.rows?.length ?? 0;
  hub.innerHTML = `<div class="mobile-hub-meta"><span>${count} ${count === 1 ? 'row' : 'rows'}</span><button type="button" class="mobile-hub-reset" data-mobile-dial-reset="true">Reset</button></div>${leftModel.morphed ? '<span class="mobile-hub-morph">Schedule</span>' : ''}`;
  hub.querySelector('[data-mobile-dial-reset]')?.addEventListener('click', () => { preferBranchMode = false; actions.clearFilters?.(); });
}

function formatStageTitle(row, filters = {}, count = 0) {
  if (!row) return `${filters.component ?? 'VALVE'} · ${count} matches`;
  const sub = row.subtype ?? row.valveType ?? row.componentType ?? '';
  const nps = row.nps ? `${displayDialNps(row.nps)}"` : (row.largeNps ? `${displayDialNps(row.largeNps)}×${displayDialNps(row.smallNps)}"` : '');
  const cls = row.classRating ? `CL ${row.classRating}` : (row.schedule ? `SCH ${row.schedule}` : '');
  return [prettyDialLabel(sub), nps, cls].filter(Boolean).join(' · ');
}
