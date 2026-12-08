export function updateTopbarChips(state) {
  const unitEl = document.getElementById('unit-system-chip');
  if (unitEl) {
    if (state.activeModule === '2D Bundle Calc') unitEl.textContent = state.bundleState.units === 'Imperial' ? 'in / ft / lbs' : 'mm / m / N';
    else if (state.activeModule === 'Pipe Span') unitEl.textContent = 'mm / m / N';
    else if (state.activeModule === 'Section Designer') unitEl.textContent = state.sectionDesigner.globalSettings.unitSystem === 'imperial' ? 'in / ft / °F' : 'mm / m / °C';
    else unitEl.textContent = 'mm / kg';
  }
  const themeLbl = document.querySelector('#theme-toggle-btn [data-theme-label]');
  if (themeLbl) themeLbl.textContent = state.settings?.theme === 'light' ? 'Light' : 'Dark';
}

