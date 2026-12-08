import { dimensionFacts, formatFact, weightFacts } from './dimensionDisplay.js';

const FACE_TO_FACE_LABEL_RE = /^(?:F2F RF|F2F RTJ|BW length|C-E)$/i;
const PANEL_VERSION = 'valve-face-to-face-only-v1';

export function applyValveCanvasPolicy(row, scope = document) {
  const body = scope?.getElementById?.('source-svg-body') || document.getElementById('source-svg-body');
  if (!body) return;

  body.querySelectorAll('[data-valve-source-data-panel]').forEach((node) => node.remove());
  body.classList.remove('valve-source-data-layout');
  body.style.removeProperty('grid-template-rows');
  body.style.removeProperty('gap');

  const canvas = body.querySelector('.source-svg-canvas');
  if (!canvas || !isValveRow(row)) return;

  canvas.querySelectorAll('.source-data-overlay:not([data-dimension-diagnostics])').forEach((node) => node.remove());
  body.classList.add('valve-source-data-layout');
  body.dataset.valveCanvasPolicy = PANEL_VERSION;

  const panel = buildValveFactsPanel(row);
  canvas.insertAdjacentElement('afterend', panel);
}

function buildValveFactsPanel(row) {
  const panel = document.createElement('div');
  panel.className = 'source-data-below source-data-below-valve';
  panel.dataset.valveSourceDataPanel = 'true';
  applyPanelStyle(panel);

  const title = document.createElement('strong');
  title.textContent = 'Valve DB values';
  applyTitleStyle(title);
  panel.append(title);

  const facts = valveBelowImageFacts(row);
  if (!facts.length) {
    const empty = document.createElement('span');
    empty.textContent = 'No secondary valve dimensions on this selected row.';
    applyFactStyle(empty);
    panel.append(empty);
    return panel;
  }

  facts.forEach((fact) => {
    const item = document.createElement('span');
    applyFactStyle(item);
    const label = document.createElement('b');
    label.textContent = fact.label;
    applyLabelStyle(label);
    const value = document.createElement('em');
    value.textContent = formatFact(fact);
    applyValueStyle(value);
    item.append(label, value);
    panel.append(item);
  });
  return panel;
}

function valveBelowImageFacts(row) {
  return [...dimensionFacts(row), ...weightFacts(row)]
    .filter((fact) => fact?.label && !FACE_TO_FACE_LABEL_RE.test(fact.label));
}

function isValveRow(row) {
  return String(row?.componentType ?? row?.component ?? row?.family ?? '').trim().toUpperCase() === 'VALVE';
}

function applyPanelStyle(panel) {
  Object.assign(panel.style, {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '5px 12px',
    alignItems: 'center',
    padding: '5px 10px',
    border: '1px solid rgba(38,56,80,.85)',
    borderRadius: '10px',
    background: 'rgba(7,17,31,.92)',
    color: '#dbeafe',
  });
}

function applyTitleStyle(title) {
  Object.assign(title.style, {
    color: '#93c5fd',
    fontSize: '10px',
    letterSpacing: '.08em',
    textTransform: 'uppercase',
    marginRight: '4px',
  });
}

function applyFactStyle(item) {
  Object.assign(item.style, {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    minWidth: '0',
    padding: '2px 8px',
    border: '1px solid rgba(219,234,254,.14)',
    borderRadius: '999px',
    background: 'rgba(15,23,42,.72)',
    fontSize: '11px',
  });
}

function applyLabelStyle(label) {
  Object.assign(label.style, {
    color: '#93c5fd',
    fontWeight: '650',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  });
}

function applyValueStyle(value) {
  Object.assign(value.style, {
    color: '#dbeafe',
    fontStyle: 'normal',
    whiteSpace: 'nowrap',
  });
}
