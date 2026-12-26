/** Admission is a domain decision, before any piping geometry or dimension conversion. */
const token = value => typeof value === 'string' ? value.trim().toUpperCase().replace(/[-\s]+/g, '_') : '';
const aliases = new Map([
  ['PIPE','PIPE'], ['PIPE_AXIS','PIPE'],
  ['TEE','TEE'], ['TEE_AXIS','TEE'], ['TEE_MAIN_RUN','TEE'], ['TEE_BRANCH','TEE'],
  ['REDUCER','REDUCER'], ['REDUCER_AXIS','REDUCER'], ['CONCENTRIC_REDUCER','REDUCER'], ['ECCENTRIC_REDUCER','REDUCER'],
  ['VALVE','VALVE'], ['VALVE_AXIS','VALVE'],
  ['FLANGE','FLANGE'], ['FLANGE_AXIS','FLANGE'], ['GASKET','GASKET'], ['GASKET_AXIS','GASKET'],
  ['OLET','OLET'], ['OLET_AXIS','OLET'], ['OLET_BRANCH','OLET'], ['WELDOLET','OLET'], ['SOCKOLET','OLET'], ['THREDOLET','OLET'],
  ['ELBOW','ELBOW'], ['BEND','ELBOW'], ['ARC','ELBOW'], ['BEND_CHORD','ELBOW'], ['ELBOW_CHORD','ELBOW'], ['ELBOW_AXIS','ELBOW'],
  ['RIGID','RIGID'], ['RIGID_AXIS','RIGID'],
  ['SUPPORT','SUPPORT'], ['SUPPORT_ASSOCIATION','SUPPORT'],
]);
const structural = new Set([
  'STEEL_MEMBER','STEEL_MEMBER_AXIS','STRUCTURAL_MEMBER','STRUCTURAL_MEMBER_AXIS',
  'STEEL','STRUCTURAL','BEAM','COLUMN','BRACE','CABLE_TRAY','CABLE_TRAY_AXIS',
  'BASE_PLATE','BASEPLATE','FOUNDATION','SLEEPER','TRUSS','STRUCTURAL_CONNECTION',
]);
const structuralDisciplines = new Set(['STRUCTURAL','STRUCTURAL_PRIMARY','STRUCTURAL_SECONDARY','ELECTRICAL_REFERENCE','ELECTRICAL']);
const present = value => value != null && String(value).trim() !== '';
const typeTokens = component => [component?.type, component?.normalizedType, component?.normalized?.type].filter(present);
const sourceCiiUnknown = component => token(component?.rawAttributes?.SOURCE)==='CII_TO_UXML' &&
  ['PIPE','RIGID'].includes(token(component?.rawAttributes?.['CII-ELEMENT-TYPE'])) &&
  typeTokens(component).length>0 && typeTokens(component).every(v=>token(v)==='UNKNOWN');
export const knownIsoType = value => aliases.get(token(value)) ?? null;
export const isStructuralIsoToken = value => structural.has(token(value));

function structuralComponent(c) {
  const a = c?.rawAttributes ?? {}, e = c?.derived?.engineeringAttributes ?? {};
  return typeTokens(c).some(isStructuralIsoToken) ||
    structuralDisciplines.has(token(c?.draftingRole?.discipline)) ||
    structuralDisciplines.has(token(c?.discipline)) ||
    present(a['STEEL-SECTION']) || present(e['STEEL-SECTION']) ||
    Object.hasOwn(c?.derived ?? {}, 'steelSectionsPhysicalMember');
}

/** Exact typed source reports; never filter a mixed graph by deleting its components. */
export function assertIsoPipingImportGraph(g) {
  const issues = [], issueIds = new Set(), allowed = new Map(), components = g.components ?? [];
  const header = g.header ?? {};
  const structuralEnvelope = token(g.profile)==='UXML_STRUCTURAL_CAD_FULL' ||
    token(g.adapter?.idNamespace)==='STEELSECTIONS' ||
    token(header.purpose)==='STRUCTURAL_GEOMETRY_AND_ANALYSIS_EXCHANGE' ||
    Object.hasOwn(header,'steelSectionsAnalysisExchange') || Object.hasOwn(header,'steelSectionsCurrentAnalysis');
  const issue = (record, reason) => { const id=String(record?.id ?? '(unnamed)'); issueIds.add(id); issues.push({id, type:String(record?.type ?? record?.normalizedType ?? record?.role ?? '(untyped)'), reason}); };
  for (const c of components) {
    if (structuralComponent(c)) { issue(c,'non-piping structural/electrical component'); continue; }
    const values = typeTokens(c), mapped = values.map(knownIsoType);
    if (sourceCiiUnknown(c)) { allowed.set(c.id,'CII_UNKNOWN'); continue; }
    // Raw/normalized claims cannot contradict one another or turn unknowns into pipes.
    if (values.length && (mapped.some(v=>!v) || new Set(mapped).size!==1)) {
      issue(c,'unknown or conflicting component type'); continue;
    }
    if (mapped[0]) allowed.set(c.id,mapped[0]);
  }
  for (const s of g.segments ?? []) {
    const owner = allowed.get(s.componentId ?? s.id), k = knownIsoType(s.type);
    if (issueIds.has(String(s.componentId ?? s.id))) continue; // component already named
    if (isStructuralIsoToken(s.type)) { issue(s,'non-piping structural/electrical segment'); continue; }
    if (present(s.type) && !k) { issue(s,'unknown segment type'); continue; }
    if (owner === 'CII_UNKNOWN') {
      if (!['PIPE_AXIS','RIGID_AXIS'].includes(token(s.type))) issue(s,'source CII unknown has no explicit piping/rigid axis');
      continue;
    }
    // Generic CEG topology represents some explicit OLETs using a TEE_MAIN_RUN.
    if (owner && k && owner!==k && !(owner==='OLET'&&token(s.type)==='TEE_MAIN_RUN')) {
      issue(s,'segment type conflicts with its source component');
    }
  }
  // A structural role may also be attached to an otherwise misleading pipe record.
  for (const a of [...(g.anchors ?? []),...(g.ports ?? [])]) {
    if (isStructuralIsoToken(a.role) || isStructuralIsoToken(a.type) || /^STEEL_MEMBER_END_[12]$/.test(token(a.role))) {
      if (!issueIds.has(String(a.componentId))) issue(a,'non-piping structural/electrical anchor or port');
    }
  }
  for (const s of g.supports ?? []) {
    if (isStructuralIsoToken(s.type) || isStructuralIsoToken(s.supportKind)) issue(s,'non-piping structural/electrical support');
  }
  if (!structuralEnvelope && !issues.length) return;
  const detail = issues.slice(0,8).map(x=>x.id+' ['+x.type+': '+x.reason+']').join('; ');
  const more = issues.length>8 ? '; +'+(issues.length-8)+' more unsupported records' : '';
  const mixed = allowed.size>0 && (structuralEnvelope || issues.length>0);
  const schema = g.schemaVersion !== 'uxml-topology-v1' ? ' (UXML_SCHEMA_UNSUPPORTED: '+g.schemaVersion+')' : '';
  const err = Error('UXML_DOMAIN_UNSUPPORTED'+schema+': '+(mixed?'Mixed piping and unsupported data':'Structural or unsupported non-piping data')+
    ' cannot be imported into 3D Iso Draw. '+(detail ? detail+more+'. ' : '')+
    'Use a piping-only UXML export or the structural workbench. Existing sketch unchanged.');
  err.code='UXML_DOMAIN_UNSUPPORTED';err.unsupportedItems=issues;err.mixed=mixed;
  throw err;
}

/** Exact mapping; the legacy explicit CII rigid retains its reviewed screening fallback. */
export function mapExactIsoSegmentType(segType, compType, component=null) {
  const c=token(compType), s=token(segType);
  if (c==='UNKNOWN' && ['RIGID_AXIS','PIPE_AXIS'].includes(s) && sourceCiiUnknown(component)) return 'PIPE'; // sourceCiiUnknown admission; existing interpretCiiRigidSegment owns reviewed rigidity.
  const mapped=knownIsoType(c||s);
  if (mapped && mapped!=='SUPPORT') return mapped;
  throw Error('UXML_DOMAIN_UNSUPPORTED: source segment type '+(c||s||'(untyped)')+' is not an explicit piping member. Existing sketch unchanged.');
}