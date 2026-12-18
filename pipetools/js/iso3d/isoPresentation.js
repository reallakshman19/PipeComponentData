export const ISO_COMPONENT_TYPES = Object.freeze([
  ['PIPE', 'Pipe'], ['ELBOW', 'Elbow'], ['TEE', 'Tee'], ['REDUCER', 'Reducer'], ['VALVE', 'Valve'], ['FLANGE', 'Flange'], ['OLET', 'Olet'],
]);

export const hasIsoDesktopPanel = () => typeof window !== 'undefined' && window.innerWidth >= 960;

export function visibleIsoDrawer(iso) {
  if (!hasIsoDesktopPanel()) return iso.activeDrawer;
  return iso.sidePanelHidden ? null : iso.activeDrawer ?? iso.lastDrawerTab ?? 'spec';
}

export function openIsoDrawer(iso, drawer) {
  const currentMode = iso.overlay?.colorMode;
  let mode = null;
  if (drawer === 'process') mode = currentMode === 'pressure' ? 'pressure' : 'temp';
  if (drawer === 'support') mode = 'support';
  if (drawer === 'solver' && ['temp', 'pressure', 'type', 'support'].includes(currentMode)) mode = 'stress';
  return {
    ...iso, activeDrawer: drawer, lastDrawerTab: drawer, endpointPicker: null,
    ...(hasIsoDesktopPanel() ? { sidePanelHidden: false } : {}),
    ...(mode ? { overlay: { ...iso.overlay, colorMode: mode } } : {}),
  };
}

export function closeIsoDrawer(iso) {
  return hasIsoDesktopPanel()
    ? { ...iso, sidePanelHidden: true }
    : { ...iso, activeDrawer: null };
}

export const isIsoFocusViewport = () => typeof window !== 'undefined' && window.innerWidth < 768;

export function renderIsoProcessMaps(activeMode) {
  const modes = [['temp', 'Temperature map'], ['pressure', 'Pressure map']];
  return `<div class="iso-subtabs iso-process-maps" role="group" aria-label="Process heatmap">
    ${modes.map(([mode, label]) => `<button type="button" class="iso-mini-btn" data-iso-process-map="${mode}" aria-pressed="${activeMode === mode}">${label}</button>`).join('')}
  </div>`;
}

export function bindIsoProcessMaps(sheet, state, rerender) {
  sheet.querySelectorAll('[data-iso-process-map]').forEach(button => button.addEventListener('click', () => {
    state.iso3d = { ...state.iso3d, overlay: { ...state.iso3d.overlay, colorMode: button.dataset.isoProcessMap } };
    rerender();
  }));
}
