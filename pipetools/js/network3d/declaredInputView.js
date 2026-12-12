// Display the authored input basis, not a derived or substituted solver result.
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const val=v=>v===undefined||v===null?'Not declared':Array.isArray(v)?v.map(val).join(' / '):typeof v==='boolean'?(v?'Enabled':'Disabled'):String(v);
const table=(attr,headers,rows)=>'<div class="bundle-table-scroll"><table class="bundle-table" '+attr+'><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(val(v))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
export function renderDeclaredMemberInput(member){
 if(!member)return '';
 const m=member.meta??{};
 return '<section data-n3-declared-member><h4>Declared member inputs — '+esc(member.id)+'</h4><p class="muted">Declared inputs only; absent fields remain undeclared. The solved property trace reports achieved values.</p>'+table('data-n3-member-basis',['Material','E MPa','G MPa','Poisson ratio','Density kg/m³','Fluid kg/m³','Insulation mm','Insulation kg/m³','Thermal strain'],[[m.materialOverride??member.material,m.modulusMPa,m.shearModulusMPa,m.poisson,m.densityKgM3,m.fluidDensityKgM3,m.insulationMm,m.insulationDensityKgM3,m.thermalStrain]])+'</section>';
}
export function renderCapturedCaseInput(spec){
 if(!spec?.cases?.length)return '';
 return '<section data-n3-captured-case-basis><h4>Captured project case inputs</h4><p class="muted">Declared case settings from the imported project. Edit in the owning project. An undeclared field may inherit the base settings; it is not a zero.</p>'+table('data-n3-captured-case-table',['Case','Category','Settings basis','aX / aY / aZ mm/s²','Thermal enabled','Fluid override kg/m³','Temperature override °F','Pressure MPa'],spec.cases.map(c=>[c.id,c.category,c.settingsBasis,c.settings?.accelerationMmS2,c.settings?.thermalEnabled,c.settings?.fluidDensityOverrideKgM3,c.settings?.tOperateOverrideF,c.pressureMPa]))+'</section>';
}
