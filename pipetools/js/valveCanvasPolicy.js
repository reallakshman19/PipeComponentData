import {specEntryAttrs,specBrowserControls,bindSpecBrowser} from './specBrowser.js';
import { formatFact, primaryWeightFact } from './dimensionDisplay.js';
import { loadSpecDockOpen, saveSpecDockOpen } from './storage/hudStateStore.js';
import { copyIconButtonHtml, extractRawNumericValue } from './utils/copyHelper.js';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
import { componentIdentityFacts, componentPropertyFacts } from './componentSpecFacts.js';
import { propertyTitle } from './engineeringProperty.js';
const DOCK_VERSION = 'spec-dock-modern-v2';

export function applyValveCanvasPolicy(row, scope = document) {
  const body = scope?.getElementById?.('source-svg-body') || document.getElementById('source-svg-body');
  if (!body) return;

  body.querySelectorAll('[data-valve-source-data-panel], [data-spec-dock]').forEach((node) => node.remove());
  body.classList.remove('valve-source-data-layout', 'spec-dock-layout');
  body.style.removeProperty('grid-template-rows');
  body.style.removeProperty('gap');

  const canvas = body.querySelector('.source-svg-canvas');
  if (!canvas || !row) return;

  body.classList.add('spec-dock-layout');
  if (isValveRow(row)) body.classList.add('valve-source-data-layout');
  body.dataset.valveCanvasPolicy = DOCK_VERSION;

  const dock = buildSpecDock(row);
  canvas.insertAdjacentElement('afterend', dock);
}

export function renderSpecDockHtml(row) {
  if (!row) return '';
  const comp = componentName(row);
  const identity = componentIdentityFacts(row);
  const weight = primaryWeightFact(row);
  const facts = componentPropertyFacts(row);
  const primaryWeight = weight ? formatFact(weight) : null;
  const openAttr = loadSpecDockOpen() ? ' open' : '';
  const countText = `${facts.length} DB spec${facts.length === 1 ? '' : 's'}`;

  const weightSummary = primaryWeight
    ? `<span class="spec-dock-weight" title="Weight"><strong>${esc(weight.label)}:</strong> ${esc(primaryWeight)}${copyIconButtonHtml({ value: primaryWeight, rawValue: weight.rawValue, label: weight.label, compact: true })}</span>`
    : '';

  const pillsHtml = facts.length
    ? facts.map((fact) => {
        const formatted = fact.value == null ? 'Unavailable' : formatFact(fact);
        const copyBtn = fact.value == null ? '' : copyIconButtonHtml({ value: formatted, rawValue: fact.rawValue, label: fact.label, compact: true });
        return `<span class="spec-pill-card" data-fact-path="${esc(fact.path)}"${specEntryAttrs({...fact,value:formatted,provenance:propertyTitle(fact)})} title="${esc(propertyTitle(fact))}"><b>${esc(fact.label)}</b><em>${esc(formatted)}</em>${fact.basis === "PROJECT_DEFAULT" ? "<small>Project default</small>" : ""}${fact.applicability==="ALTERNATIVE"?"<small>Alt.</small>":""}${copyBtn}</span>`;
      }).join('')
    : '<span class="spec-pill-empty">No source-backed specs on this selected row.</span>';

  return `<details class="spec-dock" data-spec-dock="true"${isValveRow(row) ? ' data-valve-source-data-panel="true"' : ''}${openAttr}>
    <summary class="spec-dock-head">
      <span class="spec-dock-title">${esc(comp)} DB Values</span>
      <span class="spec-dock-count">${esc(countText)}</span>
      ${weightSummary}
      <span class="spec-dock-identity">${identity.map(f => `<span><b>${esc(f.label)}</b> ${esc(f.value)}</span>`).join("")}</span>
    </summary>
    ${specBrowserControls()}
    <div class="spec-dock-grid">${pillsHtml}</div>
  </details>`;
}

function buildSpecDock(row) {
  const wrap = document.createElement('div');
  wrap.innerHTML = renderSpecDockHtml(row);
  const dock = wrap.firstElementChild;
  bindSpecBrowser(dock);
  dock?.addEventListener('toggle', () => {
    saveSpecDockOpen(dock.open);
  });
  return dock;
}

function isValveRow(row) {
  return componentName(row) === 'VALVE';
}

function componentName(row) {
  return String(row?.componentType ?? row?.component ?? row?.family ?? 'ITEM').trim().toUpperCase();
}
