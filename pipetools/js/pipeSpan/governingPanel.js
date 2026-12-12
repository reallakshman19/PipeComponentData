import {escapeSvgText as esc} from '../svg/safe.js';
import {activeGoverningMetrics} from './governingMetrics.js';
const fmt=x=>Number.isFinite(x)?Number(x.toFixed(4)):'—';
const card=m=>{
 const body='<span>'+esc(m.label)+'</span><strong>'+esc(fmt(m.value))+' <small>'+esc(m.unit==='ratio'?'':m.unit)+'</small></strong><small>'+esc(m.coverage==='CALCULATED'?(m.stationMm==null?'Calculated':fmt(m.stationMm/1000)+' m'):m.coverage.replaceAll('_',' '))+'</small>';
 const attrs=' class="span-governing-cell" data-governing-metric="'+m.key+'" data-coverage="'+m.coverage+'"';
 return Number.isFinite(m.stationMm)&&Number.isFinite(m.value)?'<button type="button"'+attrs+' data-governing-focus="'+m.key+'" title="Inspect '+esc(m.label)+'">'+body+'</button>':'<div'+attrs+'>'+body+'</div>';
};
export function renderGoverningPanel(a,caseName){
 return '<section class="span-governing-panel" aria-label="Active case governing results"><div class="span-governing-head"><strong>Governing<br><small>'+esc(caseName)+'</small></strong></div><div class="span-governing-grid" id="span-governing-metrics">'+activeGoverningMetrics(a).map(card).join('')+'</div><button type="button" id="span-governing-evaluate" title="Evaluate FIT / frequency" aria-label="Evaluate FIT / frequency">↻</button></section>';
}
export function bindGoverningPanel(host,a,view,getVibration){
 const grid=host.querySelector('#span-governing-metrics'),button=host.querySelector('#span-governing-evaluate'),select=host.querySelector('#span-governing-kind');
 if(!grid||!button||!select)return;
 const bind=()=>grid.querySelectorAll('[data-governing-focus]').forEach(b=>b.addEventListener('click',()=>{select.value=b.dataset.governingFocus;select.dispatchEvent(new Event('change',{bubbles:true}));}));
 const refresh=v=>{grid.innerHTML=activeGoverningMetrics(a,v).map(card).join('');bind();};
 bind();
 if(view.governingPanelAnalysis===a&&view.governingPanelVibration){refresh(view.governingPanelVibration);button.title='Refresh FIT / frequency';button.setAttribute('aria-label',button.title);}
 button.addEventListener('click',()=>{const v=getVibration();view.governingPanelAnalysis=a;view.governingPanelVibration=v;refresh(v);button.title='Refresh FIT / frequency';button.setAttribute('aria-label',button.title);});
}
