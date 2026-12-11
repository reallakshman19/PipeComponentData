import { DEFAULT_BUNDLE_DEFAULTS } from '../settings/settingsStore.js';
import { BUNDLE_SUBTABS } from './bundleConfig.js';
import { convertValue, defaultMaterialKey } from './bundleMath.js';

const VALID_TABS = new Set(BUNDLE_SUBTABS.map((t) => t.id));
let nextRackId = 1;
let nextSimpId = 1;

export function createInitialBundleState(settings = {}) {
  const units = settings.bundleUnits === 'Imperial' ? 'Imperial' : 'SI';
  const def = { ...DEFAULT_BUNDLE_DEFAULTS, ...(settings.bundleDefaults ?? {}) };
  const mat = defaultMaterialKey();
  const isSI = units === 'SI';

  const globals = {
    insulationDensity: isSI ? def.insulationDensity : round(def.insulationDensity / 16.0185, 3),
    ambientTemp: isSI ? def.ambientTemp : round((def.ambientTemp * 9) / 5 + 32, 0),
    frictionFactor: def.frictionFactor,
    designFactor: def.designFactor,
    windForce: isSI ? def.windForce : round(def.windForce / 4.88243, 2),
    freqFactorC: def.freqFactorC,rackAllowableStressPsi:def.rackAllowableStressPsi,rackMinFrequencyHz:def.rackMinFrequencyHz,rackClearanceMm:def.rackClearanceMm,rackPipeDensityKgM3:def.rackPipeDensityKgM3,staticAnalysisMethod:settings.defaultStaticMethod??'piping-load-cases',
  };

  nextRackId = 1;
  nextSimpId = 1;

  return {
    activeSubTab: 'loop',
    dbSubTab: 'db-sch',
    units,
    globals,
    loop: {
      staticAnalysisMethod: settings.defaultStaticMethod??'piping-load-cases',
      temp: isSI ? 104.4 : 220,
      nps: '10',
      sch: 'STD',
      mat,
      stress: isSI ? 186.2 : 27000,
      s: isSI ? 99.06 : 325,
      g: isSI ? 24.384 : 80,
      h: isSI ? 7.62 : 25,
      w: isSI ? 4.572 : 15,
    },
    rackRows: [createRackRow({ units, mat })],
    screening2d:{staticAnalysisMethod:settings.defaultStaticMethod??'piping-load-cases'},
    simpHeader: {
      staticAnalysisMethod:settings.defaultStaticMethod??'piping-load-cases',
      temp: isSI ? 104.4 : 220,
      nps: '10',
      sch: 'STD',
      mat,
      sa: isSI ? 206.8 : 30000,startRestraint:'ANCHOR',endRestraint:'ANCHOR',
    },
    simpSegments: [
      createSimpSegment('X', isSI ? 3.048 : 10),
      createSimpSegment('Y', isSI ? 6.096 : 20),
      createSimpSegment('Z', isSI ? 1.524 : 5),
    ],
    diagnosticsLog: [],
    handoffSource: null,
  };
}

export function createRackRow(opts = {}) {
  const isSI = opts.units === 'SI';
  const mat = opts.mat ?? defaultMaterialKey();
  return {
    id: nextRackId++,
    temp: isSI ? 104.4 : 220,
    mat,sectionRef:opts.sectionRef??null,
    nps: opts.nps ?? '10',
    sch: opts.sch ?? 'STD',
    sg: 1.0,
    insul: 0,
    startAnch: 0,
    endAnch: isSI ? 30.48 : 100,
    spacing: isSI ? 6.096 : 20,
    loopWidth: isSI ? 3.048 : 10,
    loopDepth: isSI ? 4.572 : 15,
    guideDist: isSI ? 12.192 : 40,
  };
}

export function createSimpSegment(axis = 'X', len = 5) {
  return { id: nextSimpId++, axis, len };
}

export function setBundleSubTab(state, tabId) {
  if (!VALID_TABS.has(tabId)) return state;
  return { ...state, activeSubTab: tabId };
}

export function toggleBundleUnits(state, nextUnits) {
  if (nextUnits !== 'SI' && nextUnits !== 'Imperial') return state;
  if (state.units === nextUnits) return state;
  const toSI = nextUnits === 'SI';

  const globals = {
    ...state.globals,
    insulationDensity: convertValue(state.globals.insulationDensity, 'dens', toSI, toSI ? 1 : 3),
    ambientTemp: convertValue(state.globals.ambientTemp, 'temp', toSI, 1),
    windForce: convertValue(state.globals.windForce, 'wind', toSI, 2),
  };

  const loop = {
    ...state.loop,
    ...(state.loop.installTemp!=null?{installTemp:convertValue(state.loop.installTemp,'temp',toSI)}:{}),
    temp: convertValue(state.loop.temp, 'temp', toSI, 1),
    stress: convertValue(state.loop.stress, 'stress', toSI, toSI ? 1 : 0),
    s: convertValue(state.loop.s, 'lenLg', toSI, toSI ? 3 : 1),
    g: convertValue(state.loop.g, 'lenLg', toSI, toSI ? 3 : 1),
    h: convertValue(state.loop.h, 'lenLg', toSI, toSI ? 3 : 1),
    w: convertValue(state.loop.w, 'lenLg', toSI, toSI ? 3 : 1),
    ...Object.fromEntries(['leftRun','guideLeft','guideRight','elbowRadius'].filter(k=>state.loop[k]!=null).map(k=>[k,convertValue(state.loop[k],k==='elbowRadius'?'lenSm':'lenLg',toSI)])),
  };

  const rackRows = state.rackRows.map((row) => ({
    ...row,
    ...(row.installTemp!=null?{installTemp:convertValue(row.installTemp,'temp',toSI)}:{}),
    temp: convertValue(row.temp, 'temp', toSI, 1),
    insul: convertValue(row.insul, 'lenSm', toSI, 1),
    startAnch: convertValue(row.startAnch, 'lenLg', toSI, toSI ? 3 : 1),
    endAnch: convertValue(row.endAnch, 'lenLg', toSI, toSI ? 3 : 1),
    spacing: convertValue(row.spacing, 'lenLg', toSI, toSI ? 3 : 1),
    loopWidth: convertValue(row.loopWidth, 'lenLg', toSI, toSI ? 3 : 1),
    loopDepth: convertValue(row.loopDepth, 'lenLg', toSI, toSI ? 3 : 1),
    guideDist: convertValue(row.guideDist, 'lenLg', toSI, toSI ? 3 : 1),
    ...Object.fromEntries(['leftRun','guideLeft','guideRight','elbowRadius','corrosion'].filter(k=>row[k]!=null).map(k=>[k,convertValue(row[k],['elbowRadius','corrosion'].includes(k)?'lenSm':'lenLg',toSI)])),
  }));

  const simpHeader = {
    ...state.simpHeader,
    ...(state.simpHeader.installTemp!=null?{installTemp:convertValue(state.simpHeader.installTemp,'temp',toSI)}:{}),
    temp: convertValue(state.simpHeader.temp, 'temp', toSI, 1),
    sa: convertValue(state.simpHeader.sa, 'stress', toSI, toSI ? 1 : 0),
  };

  const simpSegments = state.simpSegments.map((seg) => ({
    ...seg,
    len: convertValue(seg.len, 'lenLg', toSI, toSI ? 3 : 1),
  }));

  return { ...state, units: nextUnits, globals, loop, rackRows, simpHeader, simpSegments };
}

export function hydrateBundleFromHandoff(state, handoff) {
  if (!handoff?.ok || !handoff.bundlePatch) return state;
  const { nps, schedule, material } = handoff.bundlePatch;
  const sectionRef={...handoff.bundlePatch,id:handoff.sourceId};
  const update=row=>({...row,nps,sch:schedule,mat:material??row.mat,sectionRef,materialLink:material?null:row.materialLink,materialProps:material?null:row.materialProps,handoffMaterialWarning:material?null:'Selected database pipe has no material designation; receiving calculator material selection retained.'});
  const rackRows = state.rackRows.length
    ? state.rackRows.map((row, idx) => idx === 0 ? update(row) : row)
    : [update(createRackRow({ units: state.units, mat:state.loop.mat }))];
  return {
    ...state,
    loop: update(state.loop),
    simpHeader: update(state.simpHeader),
    rackRows,
    handoffSource: sectionRef,
  };
}

function round(value, digits) {
  return Number.isFinite(value) ? Number(value.toFixed(digits)) : value;
}

export function reconcileBundleIds(state={}){
 nextRackId=1+Math.max(0,...(state.rackRows??[]).map(r=>Number.isFinite(Number(r.id))?Number(r.id):0));
 nextSimpId=1+Math.max(0,...(state.simpSegments??[]).map(r=>Number.isFinite(Number(r.id))?Number(r.id):0));
}
export function applyBundleDefaults(state,settings,patch={}){
 const next=toggleBundleUnits(state,settings.bundleUnits);
 const changed=patch.bundleDefaults??{};
 const units=next.units;
 const globals={...next.globals};
 const types={insulationDensity:'dens',ambientTemp:'temp',windForce:'wind'};
 for(const key of Object.keys(changed))if(Object.hasOwn(settings.bundleDefaults,key)){
  const value=settings.bundleDefaults[key];globals[key]=units==='Imperial'&&types[key]?convertValue(value,types[key],false):value;
 }
 return {...next,globals};
}
