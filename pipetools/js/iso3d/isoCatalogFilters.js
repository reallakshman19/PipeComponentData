import { buildLeftDialModel, buildRightDialModel, buildHorizontalDialModel } from '../mobileDialModel.js';
import { reconcileCatalogSelection } from '../pipespecFilters.js';
import { rememberIsoCatalogChoice } from './isoCatalogContext.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function renderIsoCatalogFilters(rows, filters) {
  if (!rows.length) return '';
  const size = buildRightDialModel(rows,filters);
  const specs = buildHorizontalDialModel(rows,filters,size);
  const models = [size,buildLeftDialModel(rows,filters),specs];
  if (specs.canToggleBranch) models.push(buildHorizontalDialModel(rows,filters,size,true));
  const usable = models.filter((model,index) => model.items.length>1 && model.filterKey
    && models.findIndex(other=>other.filterKey===model.filterKey)===index);
  return `<div class="iso-catalog-filters" aria-label="PipeSpec filters">${usable.map(model=>
    `<label>${esc(model.label)}<select data-iso-catalog-filter="${esc(model.filterKey)}">${model.items.map(item=>
      `<option value="${esc(item.value)}" ${String(item.value)===String(model.activeValue)?'selected':''}>${item.value ? esc(item.label) : 'All'}</option>`).join('')}</select></label>`).join('')}</div>`;
}

export function bindIsoCatalogFilters(host, state, rows, type, rerender) {
  host.querySelectorAll('[data-iso-catalog-filter]').forEach(select=>select.addEventListener('change',()=>{
    const iso = state.iso3d, { filters } = iso.catalog;
    const key = select.dataset.isoCatalogFilter, value = select.value;
    const run = String(filters.nps ?? '').split(/[x×]/i)[0];
    const nextFilters = key === 'npsBranch'
      ? { ...filters,nps:value && run ? `${run}x${value}` : run }
      : reconcileCatalogSelection(rows,filters,key,value);
    state.iso3d = rememberIsoCatalogChoice({...iso,catalog:{...iso.catalog,filters:nextFilters}},type,{[key]:value});
    rerender();
  }));
}
