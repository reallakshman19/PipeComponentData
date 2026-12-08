function getActiveModule() {
  const active = document.querySelector('.tab-btn.active');
  return active ? active.dataset?.module || active.textContent.trim() : 'PipeSpec DB';
}

function updateInspectorScope() {
  const activeModule = getActiveModule();
  const isPipeSpec = activeModule === 'PipeSpec DB';
  const grid = document.getElementById('pipespec-workspace') || document.querySelector('.result-grid');
  const stage = document.getElementById('module-stage');
  const dashboard = document.getElementById('dashboard-zone');
  const inspector = document.getElementById('inspector-panel');
  if (grid) {
    grid.classList.toggle('without-inspector', !isPipeSpec);
    grid.hidden = !isPipeSpec;
  }
  if (stage) stage.hidden = isPipeSpec;
  if (dashboard) dashboard.hidden = activeModule === 'Settings';
  if (inspector) inspector.hidden = !isPipeSpec;
}

export function updateUiScope() {
  updateInspectorScope();
}

queueMicrotask(updateUiScope);
