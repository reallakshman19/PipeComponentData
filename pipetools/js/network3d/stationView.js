import {bindResultPage} from './resultPageView.js';
import {stationQuantities,stationSeries} from '../../../src/engine/frame/stationResults.js';
import {escapeSvgText,svgEl,isUnsafeSvg} from '../svg/safe.js';
const esc=escapeSvgText,num=v=>Number.isFinite(v)?v.toPrecision(5):'—';
const opts=rows=>rows.map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join('');
export function renderStationPanel(output){
 const cases=Object.entries(output.stationCases??{}).filter(([,c])=>c.members.length||c.motion.length);
 if(!cases.length)return '';
 return '<details class="bundle-card" data-n3-section="station-results"><summary><strong>Member force / moment diagrams and node motion</strong></summary><div class="bundle-inline-fields"><label>Case<select data-station-case>'+opts(cases.map(([id])=>[id,id]))+'</select></label><label>Physical member<select data-station-member></select></label><label>Quantity<select data-station-quantity>'+opts(stationQuantities.map(([k,l,u])=>[k,l+' ('+u+')']))+'</select></label></div><p>Signed child-local section axes; recovered stations only. Lines do not connect across rigid or missing intervals. Node displacement is global, rotation in radians.</p><div data-station-chart></div><div data-station-motion></div></details>';
}
export function stationChart(member,key){
 if(!member)return '<p>No elastic section recovery for this case.</p>';
 const series=stationSeries(member,key),points=series.flatMap(s=>s.points);if(!points.length)return '<p>No elastic section recovery for this member.</p>';
 const maxX=Math.max(...points.map(p=>p.positionMm),member.lengthMm??0),lim=Math.max(1e-12,...points.map(p=>Math.abs(p.value))),x=v=>35+280*v/Math.max(maxX,1e-9),y=v=>85-62*v/lim;
 const lines=series.map(s=>svgEl('polyline',{points:s.points.map(p=>x(p.positionMm)+','+y(p.value)).join(' '),fill:'none',stroke:'#38bdf8','stroke-width':2})+s.points.map(p=>svgEl('circle',{cx:x(p.positionMm),cy:y(p.value),r:2.5,fill:'#38bdf8'},svgEl('title',{},esc(num(p.positionMm)+' mm: '+num(p.value)+' ('+p.side+')')))).join('')).join('');
 const svg=svgEl('svg',{viewBox:'0 0 340 180',role:'img','aria-label':'Signed section station diagram'},svgEl('line',{x1:35,y1:85,x2:315,y2:85,stroke:'currentColor','stroke-opacity':.5})+lines+svgEl('text',{x:35,y:12,fill:'currentColor','font-size':10},esc(num(lim)))+svgEl('text',{x:35,y:160,fill:'currentColor','font-size':10},esc(num(-lim)))+svgEl('text',{x:35,y:174,fill:'currentColor','font-size':10},'0 mm')+svgEl('text',{x:315,y:174,'text-anchor':'end',fill:'currentColor','font-size':10},esc(num(maxX)+' mm')));
 return isUnsafeSvg(svg)?'<p>Diagram unavailable.</p>':svg+'<div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Station mm</th><th>Child</th><th>Side</th><th>Value</th></tr></thead><tbody>'+series.flatMap(s=>s.points.map(p=>'<tr><td>'+esc(num(p.positionMm))+'</td><td>'+esc(s.childId)+'</td><td>'+esc(p.side)+'</td><td>'+esc(num(p.value))+'</td></tr>')).join('')+'</tbody></table></div>';
}
export function bindStationPanel(host,output){
 const panel=host.querySelector('[data-n3-section="station-results"]');if(!panel)return;
 const c=panel.querySelector('[data-station-case]'),m=panel.querySelector('[data-station-member]'),q=panel.querySelector('[data-station-quantity]'),chart=panel.querySelector('[data-station-chart]'),motion=panel.querySelector('[data-station-motion]');
 const draw=()=>{const data=output.stationCases[c.value];chart.innerHTML=stationChart(data.members.find(x=>x.id===m.value),q.value);bindResultPage(motion,data.motion,rows=>'<h5>Node translations and rotations</h5><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Node</th><th>Ux / Uy / Uz mm</th><th>Rx / Ry / Rz rad</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.nodeId)+'</td><td>'+esc(r.translationMm.map(num).join(' / '))+'</td><td>'+esc(r.rotationRad.map(num).join(' / '))+'</td></tr>').join('')+'</tbody></table></div>',r=>String(r.nodeId));};
 const change=()=>{m.innerHTML=opts(output.stationCases[c.value].members.map(v=>[v.id,v.id]));draw();};c.addEventListener('change',change);m.addEventListener('change',draw);q.addEventListener('change',draw);change();
}
