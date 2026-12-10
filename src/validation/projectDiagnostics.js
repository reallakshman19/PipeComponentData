import {verifyEquilibrium,verifyStrainEnergy} from './postVerify.js';
import {verifyDimensionedWrench} from '../engine/frame/wrenchAudit.js';
import {auditRackTransfer} from './rackTransferAudit.js';
import {resolveComponentMass,catalogRowMatchesMember} from '../engine/props/componentMass.js';
import {modelRestraint} from '../engine/frame/supportPresets.js';
import {inspectForceMethod} from './forceMethodDiagnostics.js';
const finite=Number.isFinite,vec=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(finite);
const present=v=>v!==undefined&&v!==null&&v!=='';
const maxAbs=v=>vec(v,6)?Math.max(...v.map(Math.abs)):null;
const row=(id,title,status,details=[],values={})=>({id,title,status,details,values});
const outcome=(id,title,issues,values={})=>row(id,title,issues.length?'WARNING':'PASS',issues,values);
const na=(id,title,message)=>row(id,title,'NOT_RUN',[message]);
function duplicates(items){const seen=new Set(),bad=[];for(const x of items){if(!x?.id||seen.has(x.id))bad.push(String(x?.id??'(blank)'));seen.add(x?.id);}return bad;}
export function inspectPhysicalProject({geometry,settings={},frame,rawSettings=settings,rawGeometry=geometry,rack=false,rackTransfer=null,catalogState=[],sourceWarnings=[],error}={}){
 const nodes=Array.isArray(geometry?.nodes)?geometry.nodes:[],segments=Array.isArray(geometry?.segments)?geometry.segments:[],ids=new Map(nodes.map(n=>[n.id,n])),members=new Set(segments.map(s=>s.id));
 const r=frame?.results,mesh=Object.values(r?.elementResults??{}),mass=r?.massProperties,rows=[];
 const physical=frame?.methodId==='PHYSICAL_FORCE_FLEXIBILITY_3D'?inspectForceMethod(frame,error):null;
 const add=(...v)=>rows.push(outcome(...v));
 const connectivity=[...duplicates(nodes).map(x=>'Duplicate/blank node: '+x),...duplicates(segments).map(x=>'Duplicate/blank member: '+x)];
 if(!nodes.length||!segments.length)connectivity.push('Physical geometry is empty.');
 if(geometry?.unit!=='mm')connectivity.push('Canonical millimetre geometry required.');
 for(const n of nodes)if(!vec([n.x,n.y,n.z],3))connectivity.push(n.id+': incomplete coordinates.');
 for(const s of segments){const a=ids.get(s.startNodeId),b=ids.get(s.endNodeId);if(!a||!b||a===b)connectivity.push(s.id+': missing/distinct endpoints required.');else if(vec([a.x,a.y,a.z],3)&&vec([b.x,b.y,b.z],3)&&Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)===0)connectivity.push(s.id+': zero length.');}
 add('GEOMETRY','Geometry and connectivity',connectivity,{nodes:nodes.length,members:segments.length});
 const sections=(mass?.rows??[]).flatMap(o=>o.sections??[]),sectionById=new Map(sections.map(s=>[s.id,s])),sectionIssues=[];
 for(const s of segments){const m=s.meta??{},resolved=sectionById.get(s.id),od=resolved?.odMm??m.pipe?.od_mm??m.od_mm??s.diameter,t=resolved?.wallMm??m.pipe?.wall_mm??m.wall_mm??s.thickness;if(!finite(od)||!finite(t)||od<=0||t<=0||2*t>=od)sectionIssues.push(s.id+': invalid or missing OD/wall.');if(s.type==='REDUCER'&&(!finite(resolved?.outletOdMm??m.outletOdMm)||!finite(resolved?.outletWallMm??m.outletWallMm)||(resolved?.outletWallMm??m.outletWallMm)<=0||2*(resolved?.outletWallMm??m.outletWallMm)>=(resolved?.outletOdMm??m.outletOdMm)))sectionIssues.push(s.id+': outlet section incomplete.');}
 add('SECTION','Physical section dimensions',sectionIssues,{resolvedSections:sections.length});
 const matIssues=segments.filter(s=>!String(s.meta?.materialOverride??s.material??settings.defaultMaterial??'').trim()).map(s=>s.id+': material identity absent.');
 for(const e of mesh)if(!finite(e.E_MPa)||e.E_MPa<=0||!finite(e.G_MPa)||e.G_MPa<=0||/SCREEN|ASSUM|FAMILY|ENDPOINT/i.test(String(e.materialBasis)+' '+String(e.modulusBasis)))matIssues.push((e.sourceMemberId??'?')+': modulus/shear basis '+(e.modulusBasis??e.materialBasis??'unavailable')+'.');
 if(!mesh.length&&segments.length&&!r)matIssues.push('Resolved material properties unavailable until solved.');
 add('MATERIAL','Material and elastic properties',[...new Set(matIssues)],{elasticMembers:mesh.length});
 const catalogIssues=[],catalogRows=settings.componentRows??[],byId=new Map();for(const c of catalogRows){const a=byId.get(c.id)??[];a.push(c);byId.set(c.id,a);}
 for(const s of segments){const m=s.meta??{},owner=m.massOwnerSpec??{},id=owner.catalogRowId??m.catalogRowId;if(!id)continue;const matches=byId.get(id)??[];if(matches.length!==1)catalogIssues.push(s.id+': catalog identity '+id+' is '+(matches.length?'ambiguous':'unavailable')+'.');else if(!catalogRowMatchesMember(s,matches[0]))catalogIssues.push(s.id+': incompatible catalog family/subtype.');else{try{const p=resolveComponentMass({...s,meta:{...m,...owner}},matches);catalogIssues.push(...(p.warnings??[]));}catch(e){catalogIssues.push(e.message);}}}
 for(const c of catalogState){if(c.loading)catalogIssues.push(c.family+': live rows loading; rerun after completion.');for(const i of c.issues??[])catalogIssues.push(c.family+': '+(i.message??String(i)));if(c.conflicts)catalogIssues.push(c.family+': '+c.conflicts+' conflicting identities.');}
 add('CATALOG','Catalog identity and authority',[...new Set(catalogIssues)],{authority:settings.catalogAuthority??'WORKSPACE_SOURCE',rows:catalogRows.length,loading:catalogState.some(c=>c.loading)});
 const boundaryIssues=[],loadIssues=[];
 for(const [id,o] of Object.entries(rawSettings.nodeOverrides??{})){if(!ids.has(id))boundaryIssues.push(id+': override target absent.');for(const [key,v] of Object.entries(o.restraint??{}))if(!['x','y','z','rx','ry','rz'].includes(key)||typeof v!=='boolean')boundaryIssues.push(id+': invalid restraint '+key);for(const [key,v] of Object.entries(o.springs??{}))if(!finite(v)||v<0)boundaryIssues.push(id+': invalid spring '+key);for(const group of ['loads','movement'])for(const [key,v] of Object.entries(o[group]??{}))if(!finite(v))loadIssues.push(id+': invalid '+group+' '+key);}
 for(const n of nodes){if(n.meta?.analysisDatum)boundaryIssues.push(n.id+': analytical datum, not a physical support.');if(n.meta?.incompleteBoundary)boundaryIssues.push(n.id+': incomplete boundary definition.');}
 for(const c of rawSettings.contacts??[])if(!ids.has(c.nodeId))boundaryIssues.push('Contact '+(c.id??'?')+': missing node.');
 const restrained=nodes.filter(n=>Object.values({...modelRestraint(n),...settings.nodeOverrides?.[n.id]?.restraint}).some(Boolean)||Object.values({...n.meta?.springs,...settings.nodeOverrides?.[n.id]?.springs}).some(v=>finite(v)&&v>0));
 if(!restrained.length&&!(settings.contacts??[]).length&&!(settings.constraints??[]).length)boundaryIssues.push('No explicit restraint, spring, contact or constraint identified.');
 add('BOUNDARY','Supports and restraints',boundaryIssues,{restrainedNodes:restrained.length});
 for(const n of nodes)for(const group of ['loads','movement'])for(const [key,v] of Object.entries(n.meta?.[group]??{}))if(!finite(v))loadIssues.push(n.id+': invalid authored '+group+' '+key);
 if(!present(settings.accelerationMmS2))loadIssues.push('Gravity uses engine convention; no explicit acceleration stored.');else if(!vec(settings.accelerationMmS2,3))loadIssues.push('Acceleration must contain three finite signed components.');
 for(const x of r?.unappliedNodeLoadTerms??[])loadIssues.push('Unapplied nodal load term: '+(x.id??x.nodeId??'?'));
 add('LOADS','Mechanical inputs and load targets',loadIssues,{accelerationMmS2:settings.accelerationMmS2??null});
 const pressureIssues=[],surfaces=rawSettings.pressureSurfaces??[],actions=new Set();
 for(const s of surfaces){if(s.kind==='CLOSED_END'&&!members.has(s.segmentId))pressureIssues.push((s.id??'?')+': incomplete or missing pressure port.');if(s.actionId){if(actions.has(s.actionId))pressureIssues.push(s.actionId+': repeated pressure action identity; check alternate representations.');actions.add(s.actionId);}}
 const P=settings.casePressure?.internalMPa??settings.pressure?.internalMPa??settings.pressureMPa;
 if(present(P)&&(!finite(P)||P<0))pressureIssues.push('Invalid internal pressure.');
 if(finite(P)&&P>0&&!settings.pressure&&!settings.casePressure)pressureIssues.push('Scalar pressure alone does not define membrane/extension ownership.');
 pressureIssues.push(...(frame?.warnings??[]).filter(w=>/pressure|thrust/i.test(w)&&/missing|invalid|duplicate|omitted|incomplete|unspecified|unavailable|confirm/i.test(w)));
 add('PRESSURE','Pressure boundary and action ownership',[...new Set(pressureIssues)],{internalMPa:P??null,requestedSurfaces:surfaces.length,appliedActions:r?.pressureThrusts?.length??null});
 if(!r)rows.push(na('THERMAL','Thermal input resolution','No static frame available.'));
 else add('THERMAL','Thermal input resolution',(r.missingThermalMembers??[]).map(id=>id+': thermal strain unresolved; mechanical-only result.'),{basis:r.thermalLoadBasis??null});
 if(physical)rows.push(physical.mass);
 else if(!mass)rows.push(na('MASS','Applied mass and ownership','No applied mass ledger available.'));
 else {const issues=(mass.rows??[]).flatMap(o=>[...(o.inputIssues??[]).map(x=>o.id+': '+x),...(o.unavailableDry?[o.id+': dry mass unavailable/estimated']:[]),...(o.unavailableFluid?[o.id+': fluid contribution unavailable']:[]),...(o.unavailableInsulation?[o.id+': insulation contribution unavailable']:[])]);const closure=finite(mass.deltaKg)&&finite(mass.solverMassKg)&&Math.abs(mass.deltaKg)<=1e-9*Math.max(1,mass.solverMassKg);if(!closure)issues.push('Mass ledger does not close.');if(!mass.complete&&!issues.length)issues.push('Mass ledger incomplete.');rows.push(row('MASS','Applied mass and ownership',!closure?'FAIL':issues.length?'WARNING':'PASS',issues,{appliedKg:mass.knownMassKg,solverKg:mass.solverMassKg,deltaKg:mass.deltaKg,complete:mass.complete,gravityForceN:mass.gravityForceN}));}
 const eq=r?verifyEquilibrium({globalEquilibrium:r.globalEquilibrium,freeResidualMax:r.freeResidualMax,totalLoadScale:frame.loadScale}):null;
 if(physical)rows.push(physical.equilibrium);
 else if(!eq)rows.push(na('EQUILIBRIUM','Signed equilibrium and free DOF residual','No static frame available.'));
 else {const audit=r.equilibriumWrench,dim=verifyDimensionedWrench(audit),legacyFree=finite(eq.freeRel)&&eq.freeRel<=1e-4;rows.push(row('EQUILIBRIUM','Signed equilibrium and free DOF residual',!audit?'NOT_RUN':dim.passed&&legacyFree?'PASS':'FAIL',[...(!audit?['Unit-specific assembled wrench unavailable.']:[]),...dim.checks.filter(c=>audit&&!c.passed).map(c=>c.key+': '+c.residual+' '+c.unit+' exceeds '+c.limit),...(!legacyFree?['Legacy reduced-system free DOF residual exceeds tolerance or is unavailable.']:[])],{balance:r.globalEquilibrium,wrench:audit??null,dimensionedChecks:dim.checks,tolerances:dim.tolerances,freeResidual:r.freeResidualMax,legacyCombinedLoadScale:frame.loadScale,legacyFreeRelativeResidual:eq.freeRel,freeResidualBasis:'Reduced-system scalar; mixed translational/rotational basis, not independently dimensioned.'}));}
 const energy=r&&finite(frame.strainEnergyNmm)?verifyStrainEnergy({workDone:frame.strainEnergyNmm,loadScale:frame.loadScale}):null;
 if(physical)rows.push(physical.solution);
 else if(!energy)rows.push(na('SOLUTION','Static solution and finite result recovery',error??'No finite static energy/result available.'));
 else {const bad=Object.entries(r.nodeResults??{}).filter(([,n])=>!vec(n.reaction,6)||!vec(n.displacement,6)).map(([id])=>id+': nonfinite reaction/displacement.');for(const n of nodes)if(!r.nodeResults?.[n.id])bad.push(n.id+': node result missing.');if(!energy.passed)bad.push(...energy.diagnostics.map(d=>d.message));if(r.contactConverged===false)bad.push('Contact solution did not converge.');rows.push(row('SOLUTION','Static solution and finite result recovery',bad.length?'FAIL':frame.status==='CALCULATED'&&!error?'PASS':'WARNING',[...bad,...(error?[error]:[]),...(frame.status!=='CALCULATED'?['Solver status: '+frame.status]:[])],{status:frame.status,energyNmm:frame.strainEnergyNmm,contactConverged:r.contactConverged}));}
 if(!rack)rows.push(row('RACK_TRANSFER','Rack support mapping','NOT_APPLICABLE',['Independent route; no rack load transfer requested.']));
 else if(!r)rows.push(na('RACK_TRANSFER','Rack support mapping','No static reaction results.'));
 else {const audit=auditRackTransfer({geometry,frame,...rackTransfer});rows.push(row('RACK_TRANSFER','Rack support mapping and signed transfer',audit.status,audit.issues,audit.values));}
 return {rows,sourceWarnings:[...new Set([...sourceWarnings,...(geometry?.warnings??[]),...(frame?.warnings??[]),...(error?[error]:[])])],status:rows.some(x=>x.status==='FAIL')?'FAIL':rows.some(x=>['WARNING','NOT_RUN'].includes(x.status))?'WARNING':'PASS'};
}
