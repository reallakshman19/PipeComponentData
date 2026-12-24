import {GRAVITY_MM_S2} from "./solvers/engine/units.js";
// Project-input named concurrent environmental actions for ISO_CASES.
// No code, spectrum, default changes or nonlinear contact-path inference.
export const ISO_ENVIRONMENTAL_SCHEMA="pcd-iso-environmental-cases/v1";
export const ISO_ENVIRONMENTAL_TRANSFER="pcd-iso-environmental-transfer/v1";
const LEVELS=new Set(["SERVICE","CHARACTERISTIC","STRENGTH","PROJECT_DEFINED"]);
const DIRECTIONS={"+X":[1,0,0],"-X":[-1,0,0],"+Y":[0,1,0],"-Y":[0,-1,0],"+Z":[0,0,1],"-Z":[0,0,-1]};
const finite=n=>typeof n==="number"&&Number.isFinite(n);
const text=s=>typeof s==="string"&&Boolean(s.trim());
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(finite);
const exact=(obj,keys)=>obj&&typeof obj==="object"&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
const fail=m=>{throw Error(m);};
export function readIsoEnvironmentalProfiles(raw){
 if(!exact(raw,["schema","cases"])||raw.schema!==ISO_ENVIRONMENTAL_SCHEMA||!Array.isArray(raw.cases)||raw.cases.length>32)fail("Versioned environmental case register (maximum 32) required.");
 const ids=new Set(),cases=[];
 for(const c of raw.cases){
  if(!exact(c,["id","hazard","base_case","load_level","source_ref","operating_state_ref","direction","review_note","confirmed","physical_input"])||!["WIND","SEISMIC"].includes(c.hazard)||!/^ENV_[WQ]_[A-Za-z0-9_]{1,32}$/.test(c.id??"")||!c.id.startsWith(c.hazard==="WIND"?"ENV_W_":"ENV_Q_")||ids.has(c.id))fail("Distinct ENV_W_ or ENV_Q_ case ID and exact environmental case fields required.");
  if(c.base_case!=="OPE1"||!LEVELS.has(c.load_level)||!text(c.source_ref)||!text(c.operating_state_ref)||!text(c.review_note)||c.confirmed!==true||!Object.hasOwn(DIRECTIONS,c.direction))fail("Reviewed OPE1 operating state, input level, signed direction and authority required.");
  const p=c.physical_input;
  if(c.hazard==="WIND"){
   if(!exact(p,["pressure","unit","drag_coefficient"])||!finite(p.pressure)||p.pressure<0||!["Pa","kPa"].includes(p.unit)||!finite(p.drag_coefficient)||p.drag_coefficient<=0||c.direction.endsWith("Z"))fail("Explicit horizontal source-axis wind pressure (Pa/kPa), positive drag and direction required; Z is vertical.");
   if(!finite(p.pressure*(p.unit==="kPa"?1000:1)))fail("Wind pressure conversion outside representable range.");
  }else{
   if(!exact(p,["acceleration","unit"])||!finite(p.acceleration)||p.acceleration<0||!["m/s²","g"].includes(p.unit))fail("Explicit reviewed equivalent-static signed acceleration (m/s² or g) required.");
  }
  ids.add(c.id);cases.push(structuredClone(c));
 }
 return {schema:ISO_ENVIRONMENTAL_SCHEMA,cases};
}
const gravityDefault=[0,0,-GRAVITY_MM_S2]; // existing engine gravity, not a new default
export function isoEnvironmentalCaseSettings(profile,geometry,baseSettings,{contactHistory=false,op1Issue=null}={}){
 if(op1Issue)fail("OPE1 baseline is unavailable: "+op1Issue);
 if((baseSettings.contacts??[]).length)fail("Environmental concurrent case HOLD: nonlinear/contact-history environmental path not qualified.");
 if(baseSettings.wind!=null||geometry.segments.some(s=>s.meta?.wind!=null))fail("Environmental concurrent case HOLD: pre-existing wind source; no simultaneous or hidden wind override allowed.");
 if(baseSettings.loadCase&&baseSettings.loadCase!=="OPERATING"||baseSettings.caseThermalFactor!=null&&baseSettings.caseThermalFactor!==1||baseSettings.caseMechanicalFactor!=null&&baseSettings.caseMechanicalFactor!==1)fail("Environmental case requires full unchanged operating load factors.");
 if(!geometry.segments.length||geometry.segments.some(s=>s.type!=="PIPE"||s.meta?.rigid||s.meta?.nativeArc||s.meta?.curve))fail("Environmental source candidate is qualified initially for straight PIPE only; fittings/rigid and curved exposure require separate evidence.");
 const gravity=baseSettings.accelerationMmS2??gravityDefault;
 // Existing physical gravity may be declared explicitly, but an arbitrary
 // horizontal acceleration is not silently accepted as a gravity baseline.
 if(!vec(gravity)||gravity[0]!==0||gravity[1]!==0||!(gravity[2]<0))fail("Explicit vertical baseline gravity required; existing nonvertical acceleration cannot be reclassified.");
 const d=DIRECTIONS[profile.direction],p=profile.physical_input;
 // Both named cases contain baseline operating pipe mass. Missing or
 // unclassified baseline mass invalidates even a wind-only transfer.
 for(const s of geometry.segments){
  const m=s.meta??{},density=m.densityKgM3??baseSettings.densityKgM3,fluid=m.fluidDensityKgM3??baseSettings.fluidDensityKgM3,ins=m.insulationMm??baseSettings.insulationMm,insDensity=m.insulationDensityKgM3??baseSettings.insulationDensityKgM3;
  if(!finite(density)||density<=0||!finite(fluid)||fluid<0||!finite(ins)||ins<0||!finite(insDensity)||insDensity<0||ins>0&&insDensity===0)fail("Reviewed explicit pipe, contents and insulation mass inputs required: "+s.id);
 }
 if((geometry.nodes??[]).some(n=>(n.meta?.massKg??0)!==0||n.meta?.componentPointMasses?.length))fail("Unclassified nodal or component point masses not qualified for named environmental transfer.");
 if(profile.hazard==="WIND"){
  for(const s of geometry.segments){
   const od=s.meta?.pipe?.od_mm??s.meta?.od_mm??s.diameter,ins=s.meta?.insulationMm??baseSettings.insulationMm;
   if(!finite(od)||od<=0||!finite(ins)||ins<0)fail("Reviewed exact pipe outside diameter and insulation thickness (explicit zero allowed) required: "+s.id);
  }
  const pressurePa=p.pressure*(p.unit==="kPa"?1000:1);
  return {settings:{wind:{enabled:true,pressurePa,dragCoefficient:p.drag_coefficient,direction:d,source:profile.source_ref}},physics:{pressure_Pa:pressurePa,drag_coefficient:p.drag_coefficient,direction_source_xyz:d,baseline_gravity_mm_s2:[...gravity],model:"EXISTING_CYLINDER_CROSS_FLOW"}};
 }
 // Static body force uses the existing applied mesh mass and original gravity;
 // never infer mass from a solved support reaction. g references baseline gravity.
 const accel=p.acceleration*(p.unit==="g"?Math.abs(gravity[2]):1000),total=gravity.map((v,i)=>v+d[i]*accel);
 if(!finite(accel)||!vec(total)||accel===0&&p.acceleration!==0)fail("Acceleration conversion not representable.");
 return {settings:{accelerationMmS2:total},physics:{signed_inertia_mm_s2:d.map(v=>v*accel),total_acceleration_mm_s2:total,direction_source_xyz:d,baseline_gravity_mm_s2:[...gravity],model:"EXISTING_APPLIED_MESH_MASS_EQUIVALENT_STATIC"}};
}
export function environmentalTransferReceipt(definition,raw,baseRaw,projected){
 const input=definition?.environmental;if(!input)return null;
 const frame=raw?.frame,base=baseRaw?.frame,mass=frame?.results?.massProperties;
 const six=v=>Array.isArray(v)&&v.length===6&&v.every(finite);
 const rows=Object.entries(projected?.nodeReactions??{});
 const reasons=[];
 if(definition.reason)reasons.push(definition.reason);
 if(input.profile.load_level==="STRENGTH")reasons.push("Strength environmental action plus unfactored OPE1 mechanical state is not a strength-level absolute source. Supply a reviewed concurrent factored source basis separately.");
 if(frame?.status!=="CALCULATED"||base?.status!=="CALCULATED"||projected?.status!=="CALCULATED"||projected?.ok!==true)reasons.push("Environmental or OPE1 source state not fully CALCULATED.");
 if(!rows.length||rows.some(([,v])=>!six(v)))reasons.push("Complete six signed physical support actions required.");
 if(mass?.complete!==true||base?.results?.massProperties?.complete!==true||mass.unclassifiedKg!==0||base.results.massProperties.unclassifiedKg!==0)reasons.push("Applied baseline/environmental mass incomplete or unclassified; no concurrent transfer.");
 return {schema:ISO_ENVIRONMENTAL_TRANSFER,status:reasons.length?"HOLD":"CALCULATED",qualification:"PROJECT_INPUT_STATIC_ACTION_ONLY_NOT_CODE_QUALIFIED",semantics:"ABSOLUTE_CONCURRENT_OPE1_PLUS_ENVIRONMENTAL",action_sense:"SUPPORT_ON_PIPE",source_axes:"PCD_Z_UP",units:{force:"N",moment:"N·mm",geometry:"mm"},case_id:definition.id,base_case:"OPE1",profile:structuredClone(input.profile),physics:structuredClone(input.physics??null),support_nodes:rows.map(([id])=>id).sort(),mass_properties:mass?{complete:mass.complete,knownMassKg:mass.knownMassKg,solverMassKg:mass.solverMassKg,firstMomentKgMm:mass.firstMomentKgMm,accelerationMmS2:mass.accelerationMmS2}:null,reasons};
}
