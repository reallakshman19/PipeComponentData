import { PSI_TO_MPA } from '../../../src/engine/units.js';
import { renderRouteDrawing } from '../network3d/routeView.js';

const views = new WeakMap();

export function renderLinkedRoutePanel(result, title='Linked route') {
  return `<section class="bundle-card linked-route" id="solver-drawing" tabindex="-1" data-linked-route>
    <div class="bundle-card-head"><h3>${title}</h3>${result.geometry?.nodes?.length ? `<div class="solver-mode" role="group" aria-label="Route view">
      <button type="button" data-linked-view="ISO" aria-pressed="true">Isometric</button><button type="button" data-linked-view="XY" aria-pressed="false">Plan</button>
      <button type="button" data-linked-zoom="out" aria-label="Zoom out">−</button><button type="button" data-linked-zoom="in" aria-label="Zoom in">+</button><button type="button" data-linked-zoom="fit">Fit</button>
      </div>` : ''}</div>
    <div class="linked-route-stage" data-linked-route-stage>${result.geometry?.nodes?.length ? '' : `<p role="status">${result.pending ? 'Loading the selected route…' : 'No geometry is available for this source and case.'}</p>`}</div>
    <p class="muted" data-linked-selection aria-live="polite"></p>
  </section>`;
}

export function bindLinkedRoute(host, result, units) {
  const panel = host.querySelector('[data-linked-route]');
  if (!panel || !result.geometry?.nodes?.length) return;
  const stage = panel.querySelector('[data-linked-route-stage]');
  const status = panel.querySelector('[data-linked-selection]');
  const source = JSON.stringify([result.id, result.caseId, result.resultBasis]);
  let view = views.get(host);
  if (view?.source !== source) {
    view = { source, routeView: 'ISO', zoom: 1, selectedComponentId: null, selectedBoundaryNodeId: null };
    views.set(host, view);
  }
  const memberRows = [...host.querySelectorAll('[data-linked-member]')];
  const supportRows = [...host.querySelectorAll('[data-linked-support]')];
  const supportIds = new Set(supportRows.map(row => row.dataset.linkedSupport));
  const imperial = units === 'Imperial';
  const viewButtons = panel.querySelectorAll('[data-linked-view]');
  const draw = () => {
    const allowable = result.settings?.allowableStressPsi ?? result.settings?.allowableStressMPa / PSI_TO_MPA;
    stage.innerHTML = renderRouteDrawing(result.geometry, result.frame, allowable, view, {
      id: 'linked-route-svg', keyboard: true, zoom: view.zoom, supportIds, label: 'Linked pipe geometry and supports',
      stressUnit: imperial ? 'psi' : 'MPa', stressScale: imperial ? 1 / PSI_TO_MPA : 1,
    });
    for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.linkedView === view.routeView));
    let matched = false;
    for (const [rows, key, selected] of [[memberRows, 'linkedMember', view.selectedComponentId], [supportRows, 'linkedSupport', view.selectedBoundaryNodeId]]) {
      for (const row of rows) {
        const active = row.dataset[key] === selected;
        if (active) row.setAttribute('aria-current', 'true');
        else row.removeAttribute('aria-current');
        row.classList.toggle('linked-result-selected', active);
        matched ||= active;
      }
    }
    const selected = view.selectedComponentId ?? view.selectedBoundaryNodeId;
    status.textContent = selected ? `${selected} · ${matched ? 'Highlighted in results' : 'No result row for this selection'}` : `${result.id} · ${result.caseId}`;
  };
  for (const button of viewButtons) button.addEventListener('click', () => { view.routeView = button.dataset.linkedView; view.zoom = 1; draw(); });
  for (const button of panel.querySelectorAll('[data-linked-zoom]')) button.addEventListener('click', () => {
    const action = button.dataset.linkedZoom;
    view.zoom = action === 'fit' ? 1 : Math.max(.5, Math.min(4, view.zoom * (action === 'in' ? 1.25 : .8)));
    draw();
  });
  const select = (event) => {
    const target = event.target.closest('[data-route-member-hit], [data-route-node-hit]');
    if (!target) return;
    const member = target.dataset.routeMemberHit;
    const node = target.dataset.routeNodeHit;
    view.selectedComponentId = member ?? null;
    view.selectedBoundaryNodeId = node ?? null;
    draw();
    if (event.type === 'keydown') stage.querySelector(`[${member ? 'data-route-member-hit' : 'data-route-node-hit'}="${CSS.escape(member ?? node)}"]`)?.focus();
  };
  stage.addEventListener('click', select);
  stage.addEventListener('keydown', event => {
    if (!['Enter', ' '].includes(event.key)) return;
    event.preventDefault(); select(event);
  });
  draw();
}
