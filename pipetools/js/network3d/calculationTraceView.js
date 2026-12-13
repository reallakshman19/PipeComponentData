// View-only projection of achieved solver results, not reference formulas.
// Keep signs and units explicit; missing solver outputs remain unavailable.
const num=v=>Number.isFinite(v)?Number(v.toPrecision(9)).toString():'—';
const vector=v=>Array.isArray(v)?v.map(num).join(' / '):'—';
export function calculationTraceTables(cases){
 const frames=Object.entries(cases??{}).filter(([,c])=>c?.frame?.results);
 const elements=frames.flatMap(([caseId,c])=>Object.entries(c.frame.results.elementResults??{}).map(([id,e])=>({caseId,id,e})));
 const nodes=frames.flatMap(([caseId,c])=>Object.entries(c.frame.results.nodeResults??{}).map(([id,n])=>({caseId,id,n})));
 const nodalMass=frames.flatMap(([caseId,c])=>(c.frame.results.massProperties?.rows??[]).filter(m=>m.kind==='NODAL_MASS').map(m=>({caseId,m,acceleration:c.frame.results.massProperties.accelerationMmS2})));
 const contacts=frames.flatMap(([caseId,c])=>(c.frame.results.contact?.records??[]).map(record=>({caseId,record})));
 const make=(id,name,headers,rows,row)=>({id,name,headers,rows,caseOf:r=>r.caseId,row});
 return [
 make('calc-section','Calculation — applied section and stiffness',['Case','Child member','Physical member','L mm','A mm²','I mm⁴','E MPa','G MPa','EIy / EIz N·mm²'],elements,({caseId,id,e})=>[caseId,id,e.sourceMemberId??id,num(e.lengthMm),num(e.areaMm2),num(e.inertiaMm4),num(e.E_MPa),num(e.G_MPa),vector([e.EIy,e.EIz])]),
 make('calc-actions','Calculation — local loads and end actions',['Case','Child member','Distributed load (solver local components)','Local start Fx/Fy/Fz N','Local start Mx/My/Mz N·mm','Local end Fx/Fy/Fz N','Local end Mx/My/Mz N·mm'],elements,({caseId,id,e})=>[caseId,id,Array.isArray(e.distributedLoad)?vector(e.distributedLoad):e.distributedLoad==null?'—':JSON.stringify(e.distributedLoad),vector(e.localEndForces?.slice(0,3)),vector(e.localEndForces?.slice(3,6)),vector(e.localEndForces?.slice(6,9)),vector(e.localEndForces?.slice(9,12))]),
 make('calc-equilibrium','Calculation — achieved equilibrium',['Case','Frame status','Free residual max (solver units)','ΣFx/Fy/Fz N','ΣMx/My/Mz N·mm','Nodal FE elastic energy N·mm','Free / total DOF'],frames.map(([caseId,c])=>({caseId,f:c.frame})),({caseId,f})=>[caseId,f.status,num(f.results.freeResidualMax),vector(f.results.globalEquilibrium?.slice(0,3)),vector(f.results.globalEquilibrium?.slice(3,6)),num(f.results.strainEnergyNmm),num(f.results.freeDof)+' / '+num(f.results.totalDof)]),
 make('calc-energy','Calculation — energy bases (not interchangeable)',['Case','Nodal FE elastic energy N·mm','Recovered bending only N·mm','Elastic child coverage','Basis'],frames.map(([caseId,c])=>({caseId,f:c.frame})),({caseId,f})=>{const e=f.results.recoveredBendingEnergy;return [caseId,num(f.results.strainEnergyNmm),num(e?.energyNmm),e?e.members.length+' / '+(e.members.length+e.unavailable.length):'—',e?.basis??'Recovered bending unavailable'];}),
 make('calc-thermal','Calculation — achieved thermal strain and section stiffness',['Case','Child member','Resolved thermal strain','Applied thermal strain','E MPa','A mm²','Expansion basis'],elements.filter(({e})=>Number.isFinite(e.thermalStrain)&&(e.thermalStrain!==0||e.resolvedThermalStrain!==0)),({caseId,id,e})=>[caseId,id,num(e.resolvedThermalStrain),num(e.thermalStrain),num(e.E_MPa),num(e.areaMm2),e.expansionBasis??'—']),
 make('calc-nodal-mass','Calculation — applied nodal mass and gravity',['Case','Mass owner','Applied kg','Effective acceleration mm/s²','Gravity Fx/Fy/Fz N','Centre X/Y/Z mm'],nodalMass,({caseId,m,acceleration})=>[caseId,m.id,num(m.knownMassKg),vector(acceleration),vector(m.gravityForceN),vector(m.centerMm)]),
 make('calc-contact','Calculation — achieved support contact law',['Case','Contact','Node','Mode','Normal vector','Normal N','Signed clearance mm','Friction limit N','Friction XYZ N','Slip XYZ mm'],contacts,({caseId,record:r})=>[caseId,r.id,r.nodeId,r.mode,vector(r.normal),num(r.normalReactionN),num(r.clearanceMm),num(r.frictionLimitN),vector(r.frictionGlobalN),vector(r.slipGlobalMm)]),
 make('frame-reactions','Result — support ON pipe (frame convention)',['Case','Node','Fixed DOFs','Fx/Fy/Fz N','Mx/My/Mz N·mm'],nodes,({caseId,id,n})=>[caseId,id,n.fixed?.join(', ')??'—',vector(n.reaction?.slice(0,3)),vector(n.reaction?.slice(3,6))]),
 make('frame-motion','Result — global node displacements',['Case','Node','Ux/Uy/Uz mm','Rx/Ry/Rz rad'],nodes,({caseId,id,n})=>[caseId,id,vector(n.displacement?.slice(0,3)),vector(n.displacement?.slice(3,6))]),
 make('frame-stress','Result — nominal recovered stress',['Case','Child member','Physical member','Nominal equivalent MPa','Governing station mm'],elements,({caseId,id,e})=>[caseId,id,e.sourceMemberId??id,num(e.nominalMaxEquivalentStressMPa),num(e.governingPositionMm)])
 ];
}
