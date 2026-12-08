import { mountDxfSymbolSvg } from './dxfSymbolEngine.js';
import { DXF_FIXTURE_CASES } from './svgFixtureCatalog.js';

const filterBar = document.getElementById('fixture-filters');
const boardGrid = document.getElementById('fixture-grid');
const summaryEl = document.getElementById('fixture-summary');
let activeFamily = 'ALL';

init().catch((err) => {
  if (summaryEl) summaryEl.textContent = `Fixture board failed: ${err?.message || err}`;
  console.error(err);
});

async function init() {
  renderFilters();
  await renderBoard();
}

function renderFilters() {
  if (!filterBar) return;
  const families = ['ALL', ...new Set(DXF_FIXTURE_CASES.map((c) => c.family))];
  filterBar.replaceChildren(...families.map((fam) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `seg-btn${fam === activeFamily ? ' active' : ''}`;
    btn.textContent = fam;
    btn.onclick = () => { activeFamily = fam; renderFilters(); renderBoard(); };
    return btn;
  }));
}

async function renderBoard() {
  if (!boardGrid) return;
  const visible = activeFamily === 'ALL'
    ? DXF_FIXTURE_CASES
    : DXF_FIXTURE_CASES.filter((c) => c.family === activeFamily);
  boardGrid.replaceChildren();
  const stats = { cards: 0, populated: 0, missing: 0, errors: 0 };

  for (const item of visible) {
    for (const variant of ['populated', 'missing']) {
      const card = buildCard(item, variant);
      boardGrid.appendChild(card.el);
      const res = await mountDxfSymbolSvg(item[variant], card.host);
      updateCardMeta(card, res, item, variant, stats);
      if (summaryEl) summaryEl.textContent = `Rendering ${stats.cards}/${visible.length * 2} fixtures...`;
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  if (summaryEl) {
    summaryEl.textContent = `${visible.length} symbols · ${stats.cards} rendered fixtures (${stats.populated} populated slots, ${stats.missing} missing-slot fixtures, ${stats.errors} errors)`;
  }
}

function buildCard(item, variant) {
  const el = document.createElement('article');
  el.className = `fixture-card fixture-${variant}`;
  el.dataset.sourceCode = item.code;
  el.dataset.family = item.family;
  el.dataset.variant = variant;

  const head = document.createElement('header');
  head.className = 'fixture-head';
  const title = document.createElement('strong');
  title.textContent = `${item.code} · ${item.label}`;
  const badge = document.createElement('span');
  badge.className = `fixture-badge ${variant}`;
  badge.textContent = variant === 'populated' ? 'POPULATED' : 'MISSING / PARTIAL';
  head.append(title, badge);

  const host = document.createElement('div');
  host.className = 'fixture-canvas source-svg-canvas';

  const footer = document.createElement('footer');
  footer.className = 'fixture-foot';
  footer.textContent = 'Mounting DXF...';

  el.append(head, host, footer);
  return { el, host, badge, footer };
}

function updateCardMeta(card, res, item, variant, stats) {
  stats.cards += 1;
  const pop = res?.slotPopulation || {};
  const popCount = Number(pop.populatedCount || 0);
  const missCount = Array.isArray(pop.missingLabels) ? pop.missingLabels.length : 0;
  const artCount = Number(pop.hiddenGeometryCount || 0);
  if (res?.status !== 'OK') stats.errors += 1;
  if (variant === 'populated') stats.populated += popCount;
  else stats.missing += 1;

  card.el.dataset.status = res?.status || 'UNKNOWN';
  card.el.dataset.populatedCount = String(popCount);
  card.el.dataset.missingCount = String(missCount);
  card.el.dataset.hiddenGeometryCount = String(artCount);
  card.footer.textContent = `${res?.status || 'ERR'} · ${item.family} · slots ${popCount}/${popCount + missCount} · cleaned ${artCount}`;
}
