// Display the authored input basis, not a derived or substituted solver result.
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const val=v=>v===undefined||v===null?'Not declared':Array.isArray(v)?v.map(val).join(' / '):typeof v==='boolean'?(v?'Enabled':'Disabled'):String(v);
const table=(attr,headers,rows)=>'<div class="bundle-table-scroll"><table class="bundle-table" '+attr+'><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(val(v))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
export function renderDeclaredMemberInput(member){
 if(!member)return '';
 const m=member.meta??{};
 return '<section data-n3-declared-member><h4>Declared member inputs — '+esc(member.id)+'</h4><p class="muted">Declared inputs only; absent fields remain undeclared. The solved property trace reports achieved values.</p>'+table('data-n3-member-basis',['Material','E MPa','G MPa','Poisson ratio','Density kg/m³','Fluid kg/m³','Insulation mm','Insulation kg/m³','Thermal strain'],[[m.materialOverride??member.material,m.modulusMPa,m.shearModulusMPa,m.poisson,m.densityKgM3,m.fluidDensityKgM3,m.insulationMm,m.insulationDensityKgM3,m.thermalStrain]])+renderPhysicalMemberBasis(member)+'</section>';
}
export function renderCapturedCaseInput(spec){
 if(!spec?.cases?.length)return '';
 return '<section data-n3-captured-case-basis><h4>Captured project case inputs</h4><p class="muted">Declared case settings from the imported project. Edit in the owning project. An undeclared field may inherit the base settings; it is not a zero.</p>'+table('data-n3-captured-case-table',['Case','Category','Settings basis','aX / aY / aZ mm/s²','Thermal enabled','Fluid override kg/m³','Temperature override °F','Pressure MPa','Pressure axial ownership'],spec.cases.map(c=>[c.id,c.category,c.settingsBasis,c.settings?.accelerationMmS2,c.settings?.thermalEnabled,c.settings?.fluidDensityOverrideKgM3,c.settings?.tOperateOverrideF,c.pressureMPa??c.settings?.pressure?.internalMPa??c.settings?.pressureMPa,c.settings?.pressure?.axialBasis??c.pressureAxialBasis??c.settings?.pressureAxialBasis]))+'</section>'+renderDeclaredNodalLoads(spec)+renderDeclaredSupports(spec);
}

export function renderDeclaredSupports(spec){const rows=(spec?.cases??[]).flatMap(c=>{const s=c.settings??{};return [...(s.contacts??[]).map(x=>[c.id,x.id,x.nodeId,'Contact',x.normal??x.normalVector??[x.axis,x.sign],x.gapMm,x.settlementMm,x.normalStiffnessNPerMm,x.frictionCoefficient,x.tangentialStiffnessNPerMm]),...Object.entries(s.nodeOverrides??{}).flatMap(([id,o])=>Object.entries(o.springs??{}).map(([axis,k])=>[c.id,id,id,'Linear spring',axis,null,null,k,null,null])),...(s.constraints??[]).map(x=>[c.id,x.id,x.terms?.map(t=>t.nodeId).join(' / '),'Directional equality',x.terms?.map(t=>t.dof+': '+t.coefficient),null,x.value,null,null,null])];});return rows.length?'<section data-n3-declared-supports><h4>Declared case support inputs</h4>'+table('data-n3-support-basis',['Case','ID','Node','Law','Normal / terms','Gap mm','Settlement / value','Stiffness N/mm (translation)','Friction μ','Tangential stiffness N/mm'],rows)+'</section>':'';}

function renderPhysicalMemberBasis(member){
 const m=member.meta??{},a=m.arc,b=m.bendFactors,rows=[];
 if(m.outletOdMm!=null||m.outletWallMm!=null)rows.push(['Reducer outlet OD / wall mm',[m.outletOdMm,m.outletWallMm]]);
 if(a)rows.push(['Arc centre mm',a.centerMm],['Arc normal',a.normal],['Arc sweep rad',a.sweepRad],['Arc max mesh angle deg',m.arcMaxAngleDeg],['Bend radius mm',m.bendRadiusMm]);
 if(m.bendFactorMethod)rows.push(['Bend factor method',m.bendFactorMethod],['Bend pressure correction',m.bendPressureCorrection],['Flexibility option',m.bendFlexibilityOption]);
 if(m.bendRigidCorrection){const c=m.bendRigidCorrection;rows.push(['Declared rigid end count',c.ends],['Declared end k / i multipliers',[c.k,c.i]],['Declared end correction edition',c.edition],['Declared end correction source',c.source]);}
 if(b)rows.push(['Declared in/out-plane flexibility',[b.flexibilityInPlane,b.flexibilityOutOfPlane]],['Declared in/out-plane SIF',[b.sifInPlane,b.sifOutOfPlane]],['Factor source',b.source]);
 if(m.rigid===true||member.type==='RIGID'||m.massKg!=null)rows.push(['Rigid kinematics',m.rigid===true||member.type==='RIGID'],['Declared dry mass kg',m.massKg],['Fluid mass kg',m.fluidMassKg],['COG fraction',m.massCenterFraction],['COG global offset mm',m.massCenterOffsetMm],['Mass source',m.massSource]);
 return rows.length?'<h4>Declared physical component inputs</h4>'+table('data-n3-physical-member-basis',['Quantity','Declared value'],rows):'';
}

export function renderDeclaredNodalLoads(spec){const axes=['x','y','z','rx','ry','rz'],rows=(spec?.cases??[]).flatMap(c=>Object.entries(c.settings?.nodeOverrides??{}).flatMap(([id,o])=>[...(o.loads?[[c.id,id,'Applied nodal load',...axes.map(k=>o.loads[k])]]:[]),...(o.movement?[[c.id,id,'Prescribed movement',...axes.map(k=>o.movement[k])]]:[]),...(o.restraint?[[c.id,id,'Restraint override',...axes.map(k=>o.restraint[k])]]:[])]));return rows.length?'<section data-n3-declared-nodal-actions><h4>Declared nodal loads, movements and restraints</h4><p class="muted">Loads: N / Nmm. Movements: mm / rad. Unspecified components are not declared.</p>'+table('data-n3-nodal-action-basis',['Case','Node','Kind','X','Y','Z','RX','RY','RZ'],rows)+'</section>':'';}
