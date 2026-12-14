// View-only projection of actual achieved modal nodal vectors. No static-deformation or reference substitution.
const finite=Number.isFinite;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const projections={XY:p=>[p[0],-p[1]],XZ:p=>[p[0],-p[2]],YZ:p=>[p[1],-p[2]],ISO:p=>[(p[0]-p[1])*.866,(p[0]+p[1])*.43-p[2]*.85]};
export function modalPlotData(geometry,mode,projection,amplitudeMm){
 if(!mode||!projections[projection]||!finite(amplitudeMm)||amplitudeMm<0)return null;
 const project=projections[projection],nodes=new Map((geometry?.nodes??[]).map(n=>[n.id,n]));
 const records=[],missing=[];
 for(const s of geometry?.segments??[]){
  const a=nodes.get(s.startNodeId),b=nodes.get(s.endNodeId);
  const ends=[a,b].map(n=>{const p=n&&[n.x,n.y,n.z],d=n&&mode.shape?.[n.id]?.slice(0,3);return p?.every(finite)&&d?.length===3&&d.every(finite)?{nodeId:n.id,base:project(p),shifted:project(p.map((v,i)=>v+d[i]*amplitudeMm))}:null;});
  if(ends.some(x=>!x)){missing.push(s.id);continue;}
  records.push({id:s.id,ends});
 }
 return {mode:mode.mode,projection,amplitudeMm,records,missing};
}
export function modalPlotSvg(data){
 if(!data?.records.length)return '<p role="status">No complete achieved modal endpoints available.</p>';
 const points=data.records.flatMap(r=>r.ends.flatMap(e=>[e.base,e.shifted]));
 let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
 for(const [x,y] of points){xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);}
 const w=Math.max(xmax-xmin,1),h=Math.max(ymax-ymin,1),scale=Math.min(700/w,240/h),ox=380-(xmin+xmax)*scale/2,oy=150-(ymin+ymax)*scale/2;
 const p=v=>[v[0]*scale+ox,v[1]*scale+oy].map(x=>x.toFixed(7)).join(',');
 const lines=data.records.map(r=>'<polyline fill="none" stroke="#8896a7" stroke-width="1.5" stroke-dasharray="5 4" points="'+r.ends.map(e=>p(e.base)).join(' ')+'"/><polyline data-modal-member="'+esc(r.id)+'" data-modal-start="'+esc(r.ends[0].nodeId)+'" data-modal-end="'+esc(r.ends[1].nodeId)+'" fill="none" stroke="#39b9ff" stroke-width="2.5" points="'+r.ends.map(e=>p(e.shifted)).join(' ')+'"/>').join('');
 return '<svg data-modal-plot data-mode="'+esc(data.mode)+'" data-projection="'+esc(data.projection)+'" data-amplitude-mm="'+data.amplitudeMm+'" data-scale="'+scale+'" data-offset-x="'+ox+'" data-offset-y="'+oy+'" viewBox="0 0 760 300" width="100%" role="img" aria-label="Normalized modal nodal shape">'+lines+'</svg><p class="muted">Dashed: undeformed geometry. Blue: achieved modal nodes joined by straight chords; no recovered within-element curve claimed. Missing members: '+esc(data.missing.join(', ')||'none')+'.</p>';
}
export function renderModalPlotPanel(geometry,modal){
 const modes=modal?.modes??[];if(!modes.length)return '';
 return '<details class="bundle-card" data-n3-section="modal-plot"><summary><strong>Modal shape — achieved nodal geometry</strong></summary><p class="muted">Select a mode and projection. Enter a display amplitude in mm; eigenvectors have arbitrary sign and scale, not physical operating displacement.</p><div class="bundle-form-grid"><label>Mode <select data-modal-mode>'+modes.map(m=>'<option value="'+esc(m.mode)+'">'+esc(m.mode)+' — '+esc(m.frequencyHz?.toPrecision(8))+' Hz</option>').join('')+'</select></label><label>Projection <select data-modal-projection>'+Object.keys(projections).map(v=>'<option>'+v+'</option>').join('')+'</select></label><label>Display amplitude mm <input type="number" min="0" step="any" data-modal-amplitude placeholder="Enter amplitude"></label></div><div data-modal-drawing style="background:#020617;border-radius:8px"></div></details>';
}
export function bindModalPlotPanel(host,geometry,modal){
 const panel=host.querySelector('[data-n3-section="modal-plot"]');if(!panel)return;
 const mode=panel.querySelector('[data-modal-mode]'),projection=panel.querySelector('[data-modal-projection]'),amplitude=panel.querySelector('[data-modal-amplitude]'),target=panel.querySelector('[data-modal-drawing]');
 const draw=()=>{if(!panel.open)return;const selected=modal?.modes?.find(m=>String(m.mode)===mode.value);if(amplitude.value===''||!finite(Number(amplitude.value))||Number(amplitude.value)<0){target.innerHTML='<p role="status">Enter a nonnegative display amplitude to draw the achieved shape.</p>';return;}target.innerHTML=modalPlotSvg(modalPlotData(geometry,selected,projection.value,Number(amplitude.value)));};
 for(const control of [mode,projection,amplitude])control.addEventListener('change',draw);panel.addEventListener('toggle',draw);draw();
}
