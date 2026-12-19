// Preserve an imported straight pipe's physical identity when its manual section is edited.
const sectionKeys = ['schedule','catalogRowId','od_mm','wall_mm','pipe','sectionBasis','sectionUnavailable','materialBasis','massKgPerM'];
const sectionMeta = ({meta}) => Object.fromEntries(sectionKeys.map(key=>[key,meta?.[key]]));
const sectionValue = s => [s.diameter,s.thickness,s.material,sectionMeta(s)];
const equal = (a,b) => JSON.stringify(a)===JSON.stringify(b);

export function canReconcileManualSection(before, after) {
  return before.type==='PIPE' && after?.type==='PIPE' && after.meta?.sectionBasis==='user'
    && after.meta?.catalogRowId===null && !equal(sectionValue(before),sectionValue(after));
}

export function withoutManualSection(seg) {
  const {diameter,thickness,material,...rest}=seg;
  const meta = { ...rest.meta };
  for (const key of sectionKeys) delete meta[key];
  return { ...rest,meta };
}

export function collectManualSection(pairs) {
  if (!pairs.some(([before,after])=>canReconcileManualSection(before,after))) return null;
  const props = seg => [seg.diameter,seg.thickness,seg.meta?.schedule,seg.material,seg.meta?.materialBasis];
  const [od,wall,schedule,material,basis] = props(pairs[0][1]);
  if (!pairs.every(([,after])=>after.type==='PIPE' && equal(props(after),[od,wall,schedule,material,basis]))) return { invalid:true };
  const materialChanged=pairs.some(([before,after])=>before.material!==after.material || before.meta?.materialBasis!==after.meta?.materialBasis);
  return { od,wall,schedule,material,basis,materialChanged,dropCatalogMass:pairs.some(([before,after])=>before.meta?.massKgPerM!=null && after.meta?.massKgPerM==null) };
}

export function applyManualSourceSection(component, section) {
  const {od,wall,schedule,material,basis,materialChanged,dropCatalogMass} = section;
  component.derived ??= {};
  const derived=component.derived;
  const raw=component.rawAttributes ??= {};
  const normalized=component.normalized && typeof component.normalized==='object' ? component.normalized : (component.normalized={});
  const attrs=derived.engineeringAttributes ??= {};
  for (const record of [raw,attrs]) {
    if (schedule) record.SCHEDULE=schedule;
    record['PIPETOOLS-SECTION-BASIS']='user';
    delete record['WALL-SPEC-UNAVAILABLE'];
    delete record['CATALOGUE-RECORD-ID'];
    if (dropCatalogMass) { delete record.catalogueWeightKgPerM; delete record.massKgPerM; }
    if (materialChanged) {
      record.MATERIAL=material;
      record['PIPETOOLS-MATERIAL-NAME']=material;
      record['PIPETOOLS-MATERIAL-BASIS']=basis;
    }
  }
  if (schedule) normalized.schedule=schedule;
  if (Object.hasOwn(component,'diameter')) component.diameter=od;
  if (Object.hasOwn(component,'thickness')) component.thickness=wall;
  if (materialChanged && Object.hasOwn(component,'material')) component.material=material;
  derived.dimensions={ ...derived.dimensions,odMm:od,wallMm:wall,wallThicknessMm:wall,boreMm:od-2*wall };
  derived.engineeringGeometry={ ...derived.engineeringGeometry,odMm:od,wallThicknessMm:wall };
}
