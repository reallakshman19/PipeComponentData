import { esc } from './units.js';

const itemsOf = line => Array.isArray(line.clearanceHardware?.items) ? line.clearanceHardware.items : [];
const labelFor = kind => kind === 'flange' ? 'Flange' : 'Guide';

function footprintField(row, key, label, type = 'number', placeholder = '', minimum = null) {
  return `<label>${esc(label)}<input type="${type}" ${type === 'number' ? 'step="any"' : ''}${minimum === null ? '' : ` min="${minimum}"`} data-hardware-field="${key}" value="${esc(row[key])}" placeholder="${esc(placeholder)}"></label>`;
}

export function renderStationHardwareEditor(line, open, resolved) {
  const rows = itemsOf(line);
  return `<div class="sd-hardware-editor" data-line-hardware="${esc(line.id)}">
    <button type="button" class="sd-mini-btn" data-hardware-toggle aria-expanded="${open}">Flange and guide locations${rows.length ? ` (${rows.length})` : ''}</button>
    ${open ? `<div class="sd-hardware-fields">
      <p class="sd-loop-summary-note">X is the station along the rack. Footprints belong on a straight longitudinal run. Guide boxes are rack-fixed. Support controls own the restraints.</p>
      <label>Guide coverage<select data-hardware-guides><option value="">Declare locations when known</option><option value="none"${line.clearanceHardware?.guides === 'none' ? ' selected' : ''}>No guide bodies</option></select></label>
      ${rows.map((row, index) => {
        const item = row ?? {};
        return `<fieldset data-hardware-row="${esc(item.id)}" data-hardware-index="${index}"><legend>${labelFor(item.kind)} ${esc(item.id)}</legend>
          <div class="sd-grid-2">
          ${footprintField(item,'stationMm','Station X (mm)')}${footprintField(item,'lengthMm','Axial length (mm)','number','',0)}
          ${item.kind === 'flange' ? footprintField(item,'odMm','Outside diameter (mm)','number','Line flange',0)
          : footprintField(item,'widthMm','Width across Y (mm)','number','',0) + footprintField(item,'heightMm','Height in Z (mm)','number','',0)
            + footprintField(item,'offsetYmm','Y offset (mm)','number','0') + footprintField(item,'offsetZmm','Z offset (mm)','number','0')}
          ${footprintField(item,'toleranceMm','Installation tolerance (mm)','number','0',0)}
          ${footprintField(item,'memberId','Host member ID','text','Auto if unique')}
          </div><button type="button" class="sd-mini-btn" data-hardware-remove>Remove ${labelFor(item.kind).toLowerCase()}</button></fieldset>`;
      }).join('')}
      ${(resolved?.issues ?? []).map(issue => `<p class="sd-amber" role="status">${esc(issue.id ? issue.id + ' · ' : '')}${esc(issue.message)}</p>`).join('')}
      <div class="sd-hardware-actions"><button type="button" class="sd-mini-btn" data-hardware-add="flange">Add flange</button><button type="button" class="sd-mini-btn" data-hardware-add="guide">Add guide</button></div>
    </div>` : ''}
  </div>`;
}

export function bindStationHardware(root, state, dispatch) {
  for (const host of root.querySelectorAll('[data-line-hardware]')) {
    const id = host.dataset.lineHardware, line = state.lines.find(l => l.id === id);
    const current = line.clearanceHardware, items = itemsOf(line);
    const update = value => dispatch({ type: 'UPDATE_LINE', id, key: 'clearanceHardware', value: { ...current, ...value } });
    host.querySelector('[data-hardware-toggle]').addEventListener('click', () =>
      dispatch({ type: 'UPDATE_UI', patch: { hardwareLineId: state.ui?.hardwareLineId === id ? null : id } }));
    host.querySelector('[data-hardware-guides]')?.addEventListener('change', e => update({ guides: e.target.value || null }));
    host.querySelectorAll('[data-hardware-add]').forEach(button => button.addEventListener('click', () => {
      const kind = button.dataset.hardwareAdd, prefix = kind === 'flange' ? 'F' : 'G';
      let n = items.length + 1;
      while (items.some(row => row?.id === prefix + n)) n++;
      update({ items: [...items, { id: prefix + n, kind }], ...(kind === 'guide' && current?.guides === 'none' ? { guides: null } : {}) });
    }));
    for (const row of host.querySelectorAll('[data-hardware-index]')) {
      const index = Number(row.dataset.hardwareIndex);
      row.querySelector('[data-hardware-remove]').addEventListener('click', () => update({ items: items.filter((_, i) => i !== index) }));
      row.querySelectorAll('[data-hardware-field]').forEach(el => el.addEventListener('change', () => {
        const value = el.value.trim() === '' ? null : el.type === 'number' ? Number(el.value) : el.value.trim();
        update({ items: items.map((item, i) => i === index ? { ...item, [el.dataset.hardwareField]: value } : item) });
      }));
    }
  }
}
