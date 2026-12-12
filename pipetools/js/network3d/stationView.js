import {bindResultPage} from './resultPageView.js';
import {stationQuantities,stationSeries,stationPlotSeries} from '../../../src/engine/frame/stationResults.js';
import {escapeSvgText,svgEl,isUnsafeSvg} from '../svg/safe.js';
const esc=escapeSvgText,num=v=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumSignificantDigits:5}):'—';
const opts=(rows,selected)=>rows.map(([v,l])=>'<option value="'+esc(v)+'"'+(v===selected?' selected':'')+'>'+esc(l)+'</option>').join('');
export function renderStationPanel(output){
 const cases=Object.entries(output.stationCases??{}).filter(([,c])=>c.members.length||c.motion.length);
 if(!cases.length)return '';
 return '<details class="bundle-card" data-n3-section="station-results"><summary><strong>Member force and moment diagrams</strong></summary><div class="bundle-inline-fields"><label>Case<select data-station-case>'+opts(cases.map(([id])=>[id,id]),output.stationCaseId)+'</select></label><label>Physical member<select data-station-member></select></label><label>Quantity<select data-station-quantity>'+opts(stationQuantities.map(([k,l,u])=>[k,l+' ('+u+')']))+'</select></label><label>Plot intervals<select data-station-resolution><option value="16">16</option><option value="32">32</option><option value="64">64</option></select></label></div><div data-station-chart></div><details class="solver-disclosure"><summary>Node translations and rotations</summary><div data-station-motion></div></details></details>';
}
export function stationChart(member,key,subdivisions=16){
 if(!member)return '<p>No elastic section recovery for this case.</p>';
 const recovered=stationSeries(member,key),plot=stationPlotSeries(member,key,subdivisions),series=plot.series,points=[...series,...recovered].flatMap(s=>s.points);if(!points.length)return '<p>No elastic section recovery for this member.</p>';
 const maxX=Math.max(...points.map(p=>p.positionMm),member.lengthMm??0),values=points.map(p=>p.value),min=Math.min(...values),max=Math.max(...values);
 const lim=Math.max(Math.abs(min),Math.abs(max))||1,x=v=>12+316*v/Math.max(maxX,1e-9),y=v=>85-65*v/lim;
 const [,quantity,unit]=stationQuantities.find(([name])=>name===key)??[key,'Station value',''];
 const lines=series.map(s=>svgEl('polyline',{points:s.points.map(p=>x(p.positionMm)+','+y(p.value)).join(' '),fill:'none',stroke:'#38bdf8','stroke-width':2})).join('')+recovered.map(s=>s.points.map(p=>svgEl('circle',{cx:x(p.positionMm),cy:y(p.value),r:2.5,fill:'#38bdf8'},svgEl('title',{},esc(num(p.positionMm)+' mm: '+num(p.value)+' ('+p.side+')')))).join('')).join('');
 const signedRange=min===max?num(min):`${num(min)} to ${num(max)}`;
 const svg=svgEl('svg',{class:'station-diagram',viewBox:'0 0 340 170',preserveAspectRatio:'none',role:'img','aria-label':esc(`${quantity}, ${signedRange} ${unit}, along ${num(maxX)} mm`)},svgEl('line',{x1:12,y1:85,x2:328,y2:85,class:'station-zero',stroke:'currentColor','stroke-opacity':.5,'stroke-dasharray':'4 3','vector-effect':'non-scaling-stroke'})+lines);
 if(isUnsafeSvg(svg))return '<p>Diagram unavailable.</p>';
 const table=recovered.flatMap(s=>s.points.map(p=>'<tr><td>'+esc(num(p.positionMm))+'</td><td>'+esc(s.childId)+'</td><td>'+esc(p.side)+'</td><td>'+esc(num(p.value))+'</td></tr>')).join('');
 return `<figure class="station-figure" data-plot-basis="${plot.basis}" data-plot-length-mm="${maxX}" data-plot-limit="${lim}"><figcaption><strong>${esc(`${quantity} · ${signedRange} ${unit}`)}</strong><span class="muted">Signed local member axes · ${plot.basis==='EVALUATED_RECOVERY_POLYNOMIAL'?'Evaluated recovery curve':plot.basis==='MIXED_RECOVERY'?'Mixed evaluated and recovered stations':'Recovered stations only'}</span></figcaption><div class="station-plot"><span class="station-zero-label">0</span>${svg}</div><div class="station-axis"><span>0 mm</span><span>${esc(num(maxX))} mm</span></div></figure>
 <details class="solver-disclosure" data-station-rows><summary>Recovered stations (${recovered.reduce((n,s)=>n+s.points.length,0)})</summary><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Station (mm)</th><th>Child</th><th>Side</th><th>${esc(quantity)} (${esc(unit)})</th></tr></thead><tbody>${table}</tbody></table></div></details>`;
}
export function bindStationPanel(host,output){
 const panel=host.querySelector('[data-n3-section="station-results"]');if(!panel)return;
 const c=panel.querySelector('[data-station-case]'),m=panel.querySelector('[data-station-member]'),q=panel.querySelector('[data-station-quantity]'),resolution=panel.querySelector('[data-station-resolution]'),chart=panel.querySelector('[data-station-chart]'),motion=panel.querySelector('[data-station-motion]');
 const draw=()=>{const data=output.stationCases[c.value],open=chart.querySelector('[data-station-rows]')?.open;chart.innerHTML=stationChart(data.members.find(x=>x.id===m.value),q.value,Number(resolution.value));if(open&&chart.querySelector('[data-station-rows]'))chart.querySelector('[data-station-rows]').open=true;bindResultPage(motion,data.motion,rows=>'<div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Node</th><th>Global Ux / Uy / Uz (mm)</th><th>Global Rx / Ry / Rz (rad)</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.nodeId)+'</td><td>'+esc(r.translationMm.map(num).join(' / '))+'</td><td>'+esc(r.rotationRad.map(num).join(' / '))+'</td></tr>').join('')+'</tbody></table></div>',r=>String(r.nodeId));};
 const change=()=>{m.innerHTML=opts(output.stationCases[c.value].members.map(v=>[v.id,v.id]));draw();};c.addEventListener('change',change);m.addEventListener('change',draw);q.addEventListener('change',draw);resolution.addEventListener('change',draw);change();
}
