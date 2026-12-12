// Reuse actual recovered response locations on the existing physical SVG.
const finite=Number.isFinite;
export function governingLocation(a,kind,vibration){
 let stationMm=null,range=null,value=null,label='';
 if(kind==='STRESS'){const s=a.stress.peakUtilization;stationMm=s?.chainageMm;value=s?.utilization;label='Governing bending utilization';}
 if(kind==='DEFLECTION'){const s=a.result.maxDisplacement;stationMm=s?.chainageMm;value=s?.displacementMm;label='Governing signed deflection mm';}
 if(kind==='BEARING'){const rows=a.supports.filter(s=>finite(s.bearing?.utilization));const s=rows.reduce((m,x)=>!m||x.bearing.utilization>m.bearing.utilization?x:m,null);stationMm=s?.chainageMm;value=s?.bearing?.utilization;label='Governing bearing utilization';}
 if(kind==='STABILITY'){const s=a.stability?.governing;stationMm=s?(s.startMm+s.endMm)/2:null;range=s?[s.startMm,s.endMm]:null;value=s?.utilization;label='Euler screen '+(s?.plane??'');}
 if(kind==='FIT'){const s=vibration?.fit?.governingApplied;stationMm=s?.stationMm;value=s?.appliedLof;label='Governing applied FIT LOF';}
 if(kind==='MODE1'){const m=vibration?.frequency?.modes?.[0];const p=m?.shape?.reduce((a,b)=>Math.abs(b.relativeDisplacement)>Math.abs(a.relativeDisplacement)?b:a);stationMm=p?.chainageM*1000;value=m?.frequencyHz;label='Mode 1 peak shape location · global f1 Hz';}
 return finite(stationMm)&&finite(value)?{stationMm,range,value,label}:null;
}
export function renderGoverningControls(){
 return '<div class="span-governing-focus"><label title="Highlight governing location">Focus <select id="span-governing-kind" aria-label="Highlight governing location"><option value="">None</option><option value="STRESS">Bending utilization</option><option value="DEFLECTION">Deflection</option><option value="BEARING">Bearing</option><option value="STABILITY">Compression stability interval</option><option value="FIT">FIT / LOF</option><option value="MODE1">Mode 1 shape peak</option></select></label><output id="span-governing-result" class="span-small" role="status"></output></div>';
}
export function bindGoverningControls(host,a,view,getVibration){
 const $=s=>host.querySelector(s),select=$('#span-governing-kind'),svg=$('.pipe-span-physical-drawing svg'),out=$('#span-governing-result'),chain=$('#span-inspect-chainage');
 if(!select||!svg||!out)return;
 const ns='http://www.w3.org/2000/svg';
 const add=(group,name,attrs,text)=>{const el=svg.ownerDocument.createElementNS(ns,name);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));if(text!=null)el.textContent=text;group.append(el);return el;};
 const refresh=inspect=>{
  svg.querySelector('[data-span-governing-marker]')?.remove();view.governingKind=select.value;
  if(!select.value){out.textContent='';return;}
  const v=['FIT','MODE1'].includes(select.value)?getVibration():null,r=governingLocation(a,select.value,v),end=Number(svg.dataset.beamEndMm),left=Number(svg.dataset.beamLeft),right=Number(svg.dataset.beamRight);
  if(!r||!(end>0)||!finite(left)||!finite(right)){out.textContent='Selected quantity is not calculated.';return;}
  const x=t=>left+(right-left)*t/end,g=add(svg,'g',{'data-span-governing-marker':select.value,'data-chainage-mm':r.stationMm,'pointer-events':'none'});
  if(r.range)add(g,'line',{x1:x(r.range[0]),x2:x(r.range[1]),y1:118,y2:118,stroke:'#f59e0b','stroke-width':9,opacity:.45});
  const xx=x(r.stationMm);add(g,'line',{x1:xx,x2:xx,y1:48,y2:158,stroke:'#f59e0b','stroke-width':2,'stroke-dasharray':'4 3'});
  add(g,'circle',{cx:xx,cy:120,r:6,fill:'#f59e0b',stroke:'#7c2d12','stroke-width':1.5});
  const m=(r.stationMm/1000).toFixed(3);add(g,'title',{},r.label+' @ '+m+' m');
  out.textContent=r.label+': '+Number(r.value.toFixed(4))+' @ '+m+' m'+(r.range?' (interval '+r.range.map(t=>(t/1000).toFixed(3)).join('–')+' m)':'');
  if(inspect&&chain){chain.value=String(r.stationMm/1000);chain.dispatchEvent(new Event('input'));}
 };
 select.value=view.governingKind??'';select.addEventListener('change',()=>refresh(true));refresh(false);
}
