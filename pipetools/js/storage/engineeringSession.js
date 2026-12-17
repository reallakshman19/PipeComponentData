import { serializeIso3dSession, restoreIso3dSession } from '../iso3d/state.js';
// Versioned engineering input snapshot. Derived solver results are deliberately not persisted.
const isRecord=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export function engineeringSnapshot(state={}){
 const section=state.sectionDesigner;
 return {schema:'pipetools-engineering-session/v1',spanInput:state.spanInput,
  bundleState:state.bundleState?{...state.bundleState,diagnosticsLog:[]}:null,
  sectionDesigner:section?{...section,loopResults:null,logStream:[],logSequence:0}:null,
  network3d:state.network3d?Object.fromEntries(Object.entries(state.network3d).filter(([k])=>!['stressJobs','stressResults','calculationHistory'].includes(k))):null,
  iso3d:serializeIso3dSession(state.iso3d)};
}
export function restoreEngineeringSnapshot(state,snapshot){
 if(!isRecord(snapshot)||snapshot.schema!=='pipetools-engineering-session/v1')return state;
 if(isRecord(snapshot.spanInput))state.spanInput={...state.spanInput,...snapshot.spanInput};
 const b=snapshot.bundleState;
 if(isRecord(b)&&['SI','Imperial'].includes(b.units)&&isRecord(b.globals)&&isRecord(b.loop)&&isRecord(b.simpHeader)&&Array.isArray(b.rackRows)&&Array.isArray(b.simpSegments)&&b.rackRows.every(isRecord)&&b.simpSegments.every(isRecord))
  state.bundleState={...state.bundleState,...b,globals:{rackClearanceMm:state.settings?.bundleDefaults?.rackClearanceMm,rackPipeDensityKgM3:state.settings?.bundleDefaults?.rackPipeDensityKgM3,...b.globals},diagnosticsLog:[]};
 const s=snapshot.sectionDesigner;
 if(isRecord(s)&&Array.isArray(s.lines)&&s.lines.every(isRecord)&&isRecord(s.globalSettings)&&isRecord(s.structuralSettings))
  state.sectionDesigner={...state.sectionDesigner,...s,loopResults:null,ui:{...state.sectionDesigner.ui,...s.ui},logStream:[],logSequence:0};
 if(isRecord(snapshot.network3d))state.network3d={...state.network3d,...snapshot.network3d};
 if(isRecord(snapshot.iso3d))state.iso3d=restoreIso3dSession(snapshot.iso3d,state.iso3d);
 return state;
}
