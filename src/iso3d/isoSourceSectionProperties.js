// Preserve an imported straight pipe's physical identity when its manual section is edited.
const sectionKeys = ['schedule','catalogRowId','od_mm','wall_mm','pipe','sectionBasis','sectionUnavailable','massKgPerM'];
const sectionMeta = ({meta}) => Object.fromEntries(sectionKeys.map(key=>[key,meta?.[key]]));
const sectionValue = s => [s.diameter,s.thickness,sectionMeta(s)];
const equal = (a,b) => JSON.stringify(a)===JSON.stringify(b);

export function materialChanged(before,after) {
  return after?.meta?.materialBasis==='user' &&
    ((before.material??null)!==(after.material??null) || before.meta?.materialBasis!=='user');
}

export function withoutUserMaterial(seg) {
  const {material,...rest}=seg;
  const meta={...rest.meta};
  delete meta.materialBasis;
  return {...rest,meta};
}

export function writeUserMaterial(component,material) {
  const derived=component.derived??={};
  const raw=component.rawAttributes??={};
  const attrs=derived.engineeringAttributes??={};
  const ports=Object.values(derived.pipeToolsTeePortProperties??{});
  for(const record of [raw,attrs,...ports.map(port=>port.rawAttributes??={})]){
    record['PIPETOOLS-MATERIAL-BASIS']='user';
    if(material){
      record.MATERIAL=material;
      record['PIPETOOLS-MATERIAL-NAME']=material;
    }else{
      delete record.MATERIAL;
      delete record['PIPETOOLS-MATERIAL-NAME'];
    }
  }
  if(Object.hasOwn(component,'material'))component.material=material;
}

export function canReconcileManualSection(before, after) {
  return before.type==='PIPE' && after?.type==='PIPE' && after.meta?.sectionBasis==='user'
    && after.meta?.catalogRowId===null && !equal(sectionValue(before),sectionValue(after));
}

export function withoutManualSection(seg) {
  const {diameter,thickness,...rest}=seg;
  const meta = { ...rest.meta };
  for (const key of sectionKeys) delete meta[key];
  return { ...rest,meta };
}

export function collectManualSection(pairs) {
  if (!pairs.some(([before,after])=>canReconcileManualSection(before,after))) return null;
  const props = seg => [seg.diameter,seg.thickness,seg.meta?.schedule];
  const [od,wall,schedule] = props(pairs[0][1]);
  if (!pairs.every(([,after])=>after.type==='PIPE' && equal(props(after),[od,wall,schedule]))) return { invalid:true };
  return { od,wall,schedule,dropCatalogMass:pairs.some(([before,after])=>before.meta?.massKgPerM!=null && after.meta?.massKgPerM==null) };
}

export function applyManualSourceSection(component, section) {
  const {od,wall,schedule,dropCatalogMass} = section;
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
  }
  if (schedule) normalized.schedule=schedule;
  if (Object.hasOwn(component,'diameter')) component.diameter=od;
  if (Object.hasOwn(component,'thickness')) component.thickness=wall;
  derived.dimensions={ ...derived.dimensions,odMm:od,wallMm:wall,wallThicknessMm:wall,boreMm:od-2*wall };
  derived.engineeringGeometry={ ...derived.engineeringGeometry,odMm:od,wallThicknessMm:wall };
}
