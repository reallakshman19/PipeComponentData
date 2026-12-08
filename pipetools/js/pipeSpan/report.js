import {escapeSvgText as esc} from '../svg/safe.js';
import {renderPhysicalBeamSvg} from '../svg/pipeSpanPhysical.js';
const num=(x,d=3)=>Number.isFinite(x)?Number(x.toFixed(d)):'—';
const table=(head,rows)=>'<table><thead><tr>'+head.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
const json=v=>JSON.stringify(v);
const quote=v=>{let s=String(v??'');if(/^[\s]*[=+@-]/.test(s)&&typeof v!=='number')s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
export function spanReportData(project,a,cases=[]){
  const {basis,model,result:r,stress,supports,warnings,thermal}=a;
  return {schema:'pipetools.pipe-span.report/v1',project,method:r.method??'PHYSICAL_EULER_BERNOULLI_BEAM',status:r.status,
    basis:{row:basis.row,constants:basis.constants,engineering:basis.engineering,formulaTrace:basis.formulaTrace,spacingM:basis.governingSpanM??null},
    lengthMm:model.geometryValid===false?null:model.endMm,declaredGeometry:(model.drawingSections??[]).map(({calculation,startCalculation,endCalculation,...s})=>({id:s.id,recordIndex:s.recordIndex,kind:s.kind,startMm:s.startMm,endMm:s.endMm,startOdMm:s.startOdMm,endOdMm:s.endOdMm,startWallMm:startCalculation?.row?.thicknessMm??s.wallMm,endWallMm:endCalculation?.row?.thicknessMm??s.wallMm,geometryBasis:s.geometryBasis,unknownGeometry:!!s.unknownGeometry})),sections:model.sections.map(({calculation,startCalculation,endCalculation,...s})=>({...s,sectionBasis:calculation.engineering,constants:calculation.constants})),
    supports,components:model.components,loads:model.solverInput?.loads??[],result:r,stress,thermal,cases,warnings};
}
export function spanCsv(report){
  const rows=[['Record','ID','Case','Start/chainage mm','End mm','Quantity','Value','Unit','Source/status']];
  const push=(...v)=>rows.push(v);
  const c=report.project.input.gravityCase??'OPERATING';
  push('MODEL','',c,'','','Status',report.status,'','');
  for(const s of report.sections)for(const [q,v,u] of [['OD',s.odMm,'mm'],['Nominal wall',s.wallMm,'mm'],['Effective wall',s.effectiveWallMm,'mm'],['Weight',s.weightNPerM,'N/m'],['EI',s.EI_Nmm2,'N mm²'],['Z',s.sectionModulusMm3,'mm³'],['Allowable bending stress',s.allowableStressMPa,'MPa']])push('SECTION',s.id,c,s.startMm,s.endMm,q,v,u,q==='EI'&&s.stiffnessBasis==='COMPONENT_USER_EI'?s.stiffnessSource:s.sourceId??s.geometryBasis);
  for(const s of report.supports)for(const [q,v,u] of [['Reaction',s.reactionN,'N'],['Displacement',s.displacementMm,'mm'],['Bearing estimate',s.bearing?.stressMPa,'MPa']])push('SUPPORT',s.siteId,c,s.chainageMm,'',q,v,u,s.released===null?'UNAVAILABLE':s.released?'RELEASED':'ACTIVE');
  for(const x of report.components)push('COMPONENT',x.label,c,x.chainageMm,'','Net gravity',x.netForceN,'N',x.source);
  for(const s of report.stress.stations)for(const [q,v,u] of [['Shear',s.shearN,'N'],['Moment',s.momentNmm,'N mm'],['Displacement',s.displacementMm,'mm'],['Bending stress',s.stressMPa,'MPa']])push('STATION',s.sectionId,c,s.chainageMm,'',q,v,u,q==='Bending stress'?s.stressBasis??'PIPE_SECTION':'');
  for(const s of report.thermal?.cells??[])for(const [q,v,u] of [['Free expansion',s.freeExpansionMm,'mm'],['Axial force',s.axialForceN,'N'],['Axial stress',s.axialStressMPa,'MPa'],['End displacement',s.endDisplacementMm,'mm']])push('THERMAL',s.sectionId,c,s.startMm,s.endMm,q,v,u,s.source);
  for(const s of report.thermal?.reactions??[])push('AXIAL_RESTRAINT',s.siteId,c,s.chainageMm,'','Reaction',s.axialReactionN,'N','');
  for(const s of report.cases)for(const [q,v,u] of [['Temperature',s.temperatureC,'°C'],['Fluid density',s.fluidDensityKgM3,'kg/m³'],['Base modulus',s.E_MPa,'MPa'],['Base allowable',s.allowableStressMPa,'MPa'],['Total gravity',s.totalForceN,'N'],['Peak moment',s.maxMomentNmm,'N mm'],['Peak displacement',s.maxDisplacementMm,'mm'],['Peak stress',s.peakStressMPa,'MPa'],['Thermal axial stress',s.thermalAxialStressMPa,'MPa'],['Combined normal stress',s.combinedNormalStressMPa,'MPa']])push('CASE','',s.name,'','',q,v,u,s.status);
  for(const w of report.warnings)push('WARNING','',c,'','','Message',w,'','');
  return rows.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
}
export function spanHtmlReport(report,a){
  const p=report.project,m=p.metadata,r=report.result,caseName=p.input.gravityCase??'OPERATING';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>'+esc(m.name)+'</title><style>body{font:13px Arial,sans-serif;color:#172033;margin:24px}h1,h2{color:#173b55}table{border-collapse:collapse;width:100%;margin:12px 0}th,td{border:1px solid #ccd5de;padding:5px;text-align:left;overflow-wrap:anywhere}th{background:#edf2f6}svg{width:100%;height:auto}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:11px monospace}.warning{border-left:3px solid #9a6700;padding-left:10px}@media print{body{margin:0}thead{display:table-header-group}tr{break-inside:avoid}.svg-card{break-inside:avoid}h2{break-after:avoid}}</style></head><body>'+
  '<h1>'+esc(m.name)+'</h1><p>Reference: '+esc(m.reference)+' · Gravity case: '+esc(caseName)+' · Status: '+esc(report.status)+'</p><p>Physical gravity-plane beam calculation. Nominal bending and empirical bearing estimates are not certified code compliance.</p>'+
  '<h2>Engineering summary</h2>'+table(['Quantity','Value','Unit'],[['Case temperature',num(report.basis.engineering?.temperatureC),'°C'],['Active fluid density',num(report.basis.engineering?.fluidDensityKgM3),'kg/m³'],['Base modulus',num(report.basis.engineering?.E),'MPa'],['Case allowable bending stress',num(report.basis.engineering?.allowableStressNmm2),'MPa'],['Length',num(report.lengthMm/1000),'m'],['Total gravity',num(r.totalForceN),'N'],['Peak moment',num(r.maxMoment?.momentNmm/1e6),'kN·m'],['Peak displacement',num(r.maxDisplacement?.displacementMm),'mm'],['Peak section stress',num(report.stress.peakStress?.stressMPa),'MPa'],['Peak utilization',num(report.stress.peakUtilization?.utilization*100),'%'],['Force residual',num(r.forceResidualN,9),'N'],['Moment residual',num(r.unresolvedMomentNmm,6),'N·mm']])+
  (report.thermal?.status==='CALCULATED'?'<h2>Axial thermal response (linear elastic, uncoupled)</h2>'+table(['Quantity','Value','Unit'],[['Free expansion',num(report.thermal.freeExpansionMm),'mm'],['Peak axial stress',num(report.thermal.peakAxialStressMPa),'MPa'],['Combined normal stress',num(report.thermal.peakCombined?.absoluteMPa),'MPa'],['Force residual',num(report.thermal.forceResidualN,9),'N']])+table(['Restraint','Chainage mm','Axial reaction N'],report.thermal.reactions.map(x=>[x.siteId,num(x.chainageMm),num(x.axialReactionN)])):'')+
  '<h2>Engineering drawing</h2>'+renderPhysicalBeamSvg(a.model,a.result,'light')+
  '<h2>Resolved pipe sections</h2>'+table(['ID','From m','To m','OD mm','Wall mm','Effective mm','N/m','EI N·mm²','Pipe Z mm³','Stiffness basis','EI source','Geometry source'],report.sections.map(s=>[s.id,num(s.startMm/1000),num(s.endMm/1000),num(s.odMm),num(s.wallMm),num(s.effectiveWallMm),num(s.weightNPerM),num(s.EI_Nmm2),num(s.sectionModulusMm3),s.stiffnessBasis??'PIPE_SECTION',s.stiffnessSource??'—',s.sourceId??s.geometryBasis]))+
  '<h2>Support reactions and contact</h2>'+table(['ID','Chainage m','Reaction N','Displacement mm','Bearing MPa','Contact'],report.supports.map(s=>[s.siteId,num(s.chainageMm/1000),num(s.reactionN),num(s.displacementMm),num(s.bearing?.stressMPa),s.released===null?'Unknown':s.released?'Released':'Active']))+
  '<h2>Component gravity accounting</h2>'+table(['Component','Chainage m','Mass kg','Gross N','Removed N','Net N','Source'],report.components.map(x=>[x.label,num(x.chainageMm/1000),num(x.massKg),num(x.forceN),num(x.removedN),num(x.netForceN),x.source]))+
  '<h2>Gravity load-case comparison</h2>'+table(['Case','Status','Gravity N','Peak moment kN·m','Deflection mm','Stress MPa','Utilization %'],report.cases.map(s=>[s.name,s.status,num(s.totalForceN),num(s.maxMomentNmm==null?null:s.maxMomentNmm/1e6),num(s.maxDisplacementMm),num(s.peakStressMPa),num(s.utilization==null?null:s.utilization*100)]))+
  '<h2>Warnings and engineering assumptions</h2>'+report.warnings.concat(report.cases.flatMap(c=>c.warnings.map(w=>c.name+': '+w))).map(w=>'<p class="warning">'+esc(w)+'</p>').join('')+
  '<h2>Formula trace</h2>'+table(['Step','Formula','Inputs','Result','Unit'],(report.basis.formulaTrace??[]).map(t=>[t.label,t.formula,json(t.inputs),t.result,t.unit]))+
  '<h2>Reproducible project input and source snapshot</h2><pre>'+esc(JSON.stringify(p,null,2))+'</pre></body></html>';
}
