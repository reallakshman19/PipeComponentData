// Preview geometry is view-only. No solver call until a single committed edit.
export function renderSupportMovePreview(svg,model,siteId,chainageMm){
  clearSupportMovePreview(svg);
  const support=model.supports.find(s=>s.siteId===siteId);
  if(svg.dataset.geometryScaled==='false'||!(model.endMm>0)||!support||!Number.isFinite(chainageMm)||chainageMm<0||chainageMm>model.endMm)return;
  const x=mm=>Number(svg.dataset.beamLeft)+(Number(svg.dataset.beamRight)-Number(svg.dataset.beamLeft))*mm/model.endMm;
  const old=x(support.chainageMm),next=x(chainageMm),doc=svg.ownerDocument;
  const make=(name,attrs,txt)=>{const e=doc.createElementNS('http://www.w3.org/2000/svg',name);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(txt)e.textContent=txt;return e;};
  const group=make('g',{'data-span-move-preview':'true','pointer-events':'none','aria-label':'Support move preview'});
  const line=(x1,y1,x2,y2,stroke)=>make('line',{x1,y1,x2,y2,stroke,'stroke-dasharray':'4 3','stroke-width':1.5});
  const color='#f59e0b';
  group.append(line(old,124,old,226,'#94a3b8'),line(next,124,next,226,color),line(old,169,next,169,color),make('path',{d:'M '+(next-10)+' 142 L '+next+' 124 L '+(next+10)+' 142 Z',stroke:color,fill:'none','stroke-width':2}),make('text',{x:next,y:162,fill:color,'font-size':11,'text-anchor':'middle'},'Target '+(chainageMm/1000).toFixed(3)+' m'));
  const ordered=model.supports.filter(s=>s.siteId!==siteId).map(s=>s.chainageMm);
  for(const [a,b] of [[Math.max(...ordered.filter(n=>n<chainageMm),0),chainageMm],[chainageMm,Math.min(...ordered.filter(n=>n>chainageMm),model.endMm)]]){
    if(b>a)group.append(line(x(a),216,x(b),216,color),make('text',{x:(x(a)+x(b))/2,y:212,fill:color,'font-size':10,'text-anchor':'middle'},((b-a)/1000).toFixed(3)+' m'));
  }
  svg.append(group);
}
export function clearSupportMovePreview(svg){svg?.querySelectorAll('[data-span-move-preview]').forEach(e=>e.remove());}
