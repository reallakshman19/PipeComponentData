import {escapeSvgText as esc} from '../svg/safe.js';
import {DEFAULT_MODAL_CELL_M} from './vibrationAnalysis.js';
const fmt=(x,d=3)=>Number.isFinite(x)?x.toFixed(d):'—';
const opts=(items,v)=>items.map(([k,n])=>'<option value="'+esc(k)+'" '+(k===v?'selected':'')+'>'+esc(n)+'</option>').join('');
const choice=(id,label,items,v)=>'<label>'+label+'<select id="span-'+id+'" data-fit-input="'+id+'">'+opts(items,v)+'</select></label>';
const field=(id,label,v,placeholder='')=>'<label>'+label+'<input id="span-'+id+'" data-fit-input="'+id+'" type="number" step="any" value="'+esc(v??'')+'" placeholder="'+esc(placeholder)+'"></label>';
const table=(headers,rows)=>'<div class="span-table-scroll"><table class="pipe-span-table"><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
export function renderModeShapes(f){
 if(!f?.modes?.length)return '<p class="span-small">'+esc(f?.reason??'Frequency unavailable')+'</p>';
 const W=800,left=45,right=770,H=f.modes.length*105+15,end=f.modes[0].points.at(-1).xM;
 return '<svg class="span-mode-shape" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Normalized vertical bending mode shapes">'+f.modes.map((m,i)=>{const y=i*105+65,d=m.points.map((p,j)=>(j?'L':'M')+(left+(right-left)*p.xM/end).toFixed(3)+' '+(y-32*p.value).toFixed(3)).join(' ');return '<g data-frequency-mode="'+m.mode+'" data-frequency-hz="'+m.frequencyHz+'"><text x="12" y="'+(y-43)+'" fill="currentColor" font-size="12">Mode '+m.mode+' · '+fmt(m.frequencyHz)+' Hz</text><line x1="'+left+'" x2="'+right+'" y1="'+y+'" y2="'+y+'" stroke="currentColor" opacity=".35"/><path d="'+d+'" stroke="#38bdf8" stroke-width="2" fill="none"/></g>';}).join('')+'</svg>';
}
export function renderVibrationInputs(input){
 const phase=input.fitPhase??'',flow=input.fitFlowBasis??'';
 return '<section class="span-pipe-inputs"><h4>Natural frequency / FIT</h4><div class="span-fields">'+
 field('modalCellM','Modal mesh length (m)',Object.hasOwn(input,'modalCellM')?input.modalCellM:DEFAULT_MODAL_CELL_M)+
 choice('fitPhase','Operating phase',[['','Select phase'],['LIQUID','Liquid'],['GAS','Gas'],['MULTIPHASE','Multiphase']],phase)+
 (phase==='MULTIPHASE'?field('fitGasDensity','Gas density (kg/m³)',input.fitGasDensity)+field('fitLiquidDensity','Liquid density (kg/m³)',input.fitLiquidDensity)+field('fitGasKgH','Gas mass flow (kg/h)',input.fitGasKgH)+field('fitLiquidKgH','Liquid mass flow (kg/h)',input.fitLiquidKgH):choice('fitFlowBasis','Flow basis',[['','Select basis'],['VELOCITY','Velocity (m/s)'],['MASS_KGH','Mass flow (kg/h)'],['VOLUME_M3H','Volume flow (m³/h)']],flow)+field('fitFlowValue','Flow value',input.fitFlowValue)+(phase==='GAS'?field('fitGasViscosityPaS','Gas viscosity (Pa·s)',input.fitGasViscosityPaS):''))+
 choice('fitSupportClass','Support arrangement',[['AUTO','Auto (span estimate)'],['STIFF','Stiff'],['MEDIUM_STIFF','Medium stiff'],['MEDIUM','Medium'],['FLEXIBLE','Flexible']],input.fitSupportClass??'AUTO')+
 choice('fitFrequencyBasis','Advanced screening basis',[['STANDARD_ONLY','Standard only'],['MEASURED','Known fundamental Hz'],['VERTICAL_ACCEPTED','Use calculated vertical mode (explicit)']],input.fitFrequencyBasis??'STANDARD_ONLY')+
 (input.fitFrequencyBasis==='MEASURED'?field('fitMeasuredHz','Known fundamental frequency (Hz)',input.fitMeasuredHz):'')+
 '</div><p class="span-small">Single-phase FIT uses operating service density. Direct velocity applies to each section; mass/volume flow follows local bore. Set structural density consistently for multiphase.</p></section>';
}
export function renderVibrationResults(a){
 const f=a.frequency,fit=a.fit;
 return '<section class="span-fit-results"><h4>Natural frequencies — '+esc(f.caseName??'active case')+'</h4>'+renderModeShapes(f)+table(['Mode','Frequency Hz','Eigen residual'],f.modes.map(m=>[m.mode,fmt(m.frequencyHz,6),m.residual.toExponential(3)]))+
 '<p class="span-small">'+esc(f.status)+' · Mass '+fmt(f.massKg)+' kg · '+esc(f.elements??'—')+' elements. '+esc(f.reason??'')+'</p>'+
 '<h4>Flow induced turbulence — operating</h4><p data-fit-status="'+esc(fit.status)+'">'+esc(fit.reason??fit.status)+' · Governing standard LOF <strong data-fit-lof="'+esc(fit.governing?.lof??'')+'">'+fmt(fit.governing?.lof)+'</strong></p>'+
 table(['Section / m','OD / t mm','Class','Velocity m/s','Density kg/m³','ρv² Pa','FVF','Fv Pa','Standard LOF','Advanced LOF'],fit.rows.map(s=>[s.sectionId+' / '+fmt(s.chainageMm/1000),fmt(s.D,2)+' / '+fmt(s.t,2),s.cls??'—',fmt(s.velocityMps),fmt(s.densityKgM3),fmt(s.momentumPa),fmt(s.FVF),fmt(s.Fv),fmt(s.lof),fmt(s.advancedLof)]))+
 (fit.rows.some(s=>s.reason)?'<p class="span-small">'+esc([...new Set(fit.rows.map(s=>s.reason).filter(Boolean))].join(' '))+'</p>':'')+
 '<details><summary>Vibration calculation basis</summary><p>'+esc(fit.source.method)+' · CRF-4-1 FIT.xlsm '+esc(fit.source.blob)+'</p>'+[...(f.warnings??[]),...(fit.warnings??[])].map(w=>'<p class="span-small">'+esc(w)+'</p>').join('')+'</details></section>';
}
export function bindVibrationInputs(host,actions){host.querySelectorAll('[data-fit-input]').forEach(el=>el.addEventListener('change',()=>actions.updateSpanInput({[el.dataset.fitInput]:el.type==='number'?(el.value.trim()===''?null:Number(el.value)):el.value})));}
