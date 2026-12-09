import {escapeSvgText as esc} from '../svg/safe.js';
const fmt=(n,d=4)=>Number.isFinite(n)?Number(n.toFixed(d)):'—';
const table=(head,rows)=>'<div class="span-table-scroll"><table class="pipe-span-table"><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
export function renderVibrationInputs(input){
 const name=input.gravityCase??'OPERATING',s=input.fitCases?.[name]??{};
 const number=(key,label,placeholder='')=>'<label>'+esc(label)+'<input type="number" step="any" data-fit-field="'+key+'" value="'+esc(s[key]??'')+'" placeholder="'+esc(placeholder)+'"></label>';
 const select=(key,label,options)=>'<label>'+esc(label)+'<select data-fit-field="'+key+'">'+options.map(([v,t])=>'<option value="'+v+'" '+((key==='flowBasis'&&s[key]==='VELOCITY'?'':s[key]??'')===v?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>';
 return '<h4>Natural frequency &amp; flow-induced turbulence (FIT)</h4><p class="span-small">Case: '+esc(name)+' · shared pipe, support, stiffness and mass model. Change the Case selector above to enter other process conditions.</p><div class="span-fields"><label>Elements per longest bay<input id="span-frequency-mesh" type="number" min="2" max="80" step="1" value="'+esc(Object.hasOwn(input,'frequencyElementsPerSpan')?input.frequencyElementsPerSpan:12)+'"></label>'+select('phase','FIT fluid phase',[['','Select phase'],['GAS','Gas'],['LIQUID','Liquid'],['MULTIPHASE','Multiphase']])+select('supportClass','FIT support category',[['','Automatic from longest bay'],['STIFF','Stiff'],['MEDIUM_STIFF','Medium stiff'],['MEDIUM','Medium'],['FLEXIBLE','Flexible']])+
 (s.phase==='MULTIPHASE'?number('gasMassKgHr','Gas mass flow (kg/h)')+number('liquidMassKgHr','Liquid mass flow (kg/h)')+number('gasDensityKgM3','Gas density (kg/m³)')+number('liquidDensityKgM3','Liquid density (kg/m³)'):select('flowBasis','Flow input',[['','Velocity'],['MASS_FLOW','Mass flow']])+(s.flowBasis==='MASS_FLOW'?number('massFlowKgHr','Mass flow (kg/h)'):number('velocityMps','Velocity (m/s)'))+(s.phase==='GAS'?number('gasViscosityPaS','Gas dynamic viscosity (Pa·s)'):''))+'</div><p class="span-small">Single-phase density comes from the resolved case and section. FIT uses nominal wall and the longest supported bay. Natural frequency uses resolved effective EI and physical mass; it is available independently of FIT inputs.</p>';
}
function shapeSvg(modes){
 if(!modes.length)return '';
 const W=800,H=95*modes.length+18,end=Math.max(...modes[0].shape.map(p=>p.chainageM));
 const x=m=>70+700*m/end;
 return '<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Normalized bending mode shapes" style="width:100%;height:auto">'+modes.map((m,i)=>{const y=45+i*95;return '<text x="10" y="'+(y-28)+'" fill="currentColor" font-size="13">Mode '+m.mode+' · '+fmt(m.frequencyHz)+' Hz</text><line x1="70" y1="'+y+'" x2="770" y2="'+y+'" stroke="currentColor" opacity=".4"/><polyline fill="none" stroke="#4d9bd7" stroke-width="2" points="'+m.shape.map(p=>x(p.chainageM)+','+(y-28*p.relativeDisplacement)).join(' ')+'"/>';}).join('')+'</svg>';
}
export function renderVibrationResults(v){
 const f=v.frequency,fit=v.fit,g=fit.governing;
 return '<h4>Natural frequencies</h4><p data-span-frequency-status class="span-small">'+esc(f.status)+' · '+esc(f.elements??'—')+' elements · '+fmt(f.totalMassKg)+' kg</p>'+table(['Mode','Frequency Hz','Relative residual'],f.modes.map(m=>[m.mode,fmt(m.frequencyHz),m.residual.toExponential(2)]))+shapeSvg(f.modes)+'<h4>FIT / likelihood of failure</h4><p data-span-fit-status class="span-small">'+esc(fit.status)+' · Governing standard LOF: '+fmt(g?.lof)+' · Refined LOF: '+fmt(fit.governingRefined?.refinedLof)+'</p>'+table(['Section','From–to m','OD / wall mm','Support category','Density kg/m³','Velocity m/s','FVF','Fv Pa','Standard LOF','Refined LOF'],fit.rows.map(s=>[s.sectionId,fmt(s.startMm/1000)+'–'+fmt(s.endMm/1000),fmt(s.odMm)+' / '+fmt(s.wallMm),s.category??'—',fmt(s.densityKgM3),fmt(s.velocityMps),fmt(s.viscosityFactor),fmt(s.fv),fmt(s.lof),fmt(s.refinedLof)]))+'<p class="span-small">Source: '+esc(fit.source)+' · screening index, not probability of failure.</p>'+[...new Set([...f.warnings,...fit.warnings])].map(w=>'<p class="span-warning">'+esc(w)+'</p>').join('');
}
export function bindVibrationInputs(host,input,actions){
 host.querySelector('#span-frequency-mesh')?.addEventListener('change',e=>actions.updateSpanInput({frequencyElementsPerSpan:e.target.value===''?null:Number(e.target.value)}));
 host.querySelectorAll('[data-fit-field]').forEach(el=>el.addEventListener('change',()=>{
   const key=el.dataset.fitField,name=input.gravityCase??'OPERATING',cases=input.fitCases??{};
   const value=el.type==='number'?(el.value===''?null:Number(el.value)):key==='flowBasis'?(el.value||'VELOCITY'):el.value;
   actions.updateSpanInput({fitCases:{...cases,[name]:{...cases[name],[key]:value}}});
 }));
}
