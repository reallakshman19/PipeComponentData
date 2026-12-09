// SVG semantic entities route to the existing editor and result ownership.
export function resolveDrawingFocus(data,model){
  const kind=data.spanTarget,record=data.recordIndex,section=record!=null&&record!=='base'&&/^\d+$/.test(record)?Number(record):null;
  const resolved=(model.drawingSections??model.sections).find(s=>s.recordIndex===section);
  const field=(name,base)=>{if(section===null)return '#span-'+base;const db=['DB_ENDPOINTS','pipedata-db'].includes(resolved?.geometryBasis);const k=db&&name==='endOdMm'?'endNps':db&&['odMm','wallMm'].includes(name)?'nps':name;return '[data-section-index="'+section+'"][data-section-field="'+k+'"]';};
  switch(kind){
    case 'span':return {editor:'supports',selector:'[data-span-bay-index="'+Number(data.bayIndex)+'"]'};
    case 'overhang':return {editor:'supports',selector:'#span-actual-right-overhang'};
    case 'left-overhang':return {editor:'supports',support:model.supports[0]?.siteId,selector:'[data-span-support-position="0"]'};
    case 'support':return {editor:'supports',support:data.siteId,selector:'[data-span-support-position="'+model.supports.findIndex(s=>s.siteId===data.siteId)+'"]'};
    case 'reaction':return {result:'reactions',support:data.siteId,selector:'[data-span-reaction-index="'+model.supports.findIndex(s=>s.siteId===data.siteId)+'"]'};
    case 'section':case 'od':return {editor:'pipe',selector:field('odMm','odMm')};
    case 'wall':case 'bore':return {editor:'pipe',selector:field('wallMm','thicknessMm')};
    case 'reducer':return {editor:'pipe',selector:field('endOdMm','odMm')};
    case 'insulation':return {editor:'pipe',selector:field('insulationMm','insulationThicknessMm')};
    case 'distributed':{
      let uids=[];try{uids=JSON.parse(data.loadUids??'[]');}catch{}
      const indices=(model.distributedLoads??[]).flatMap((r,i)=>uids.includes(r.physicalUid)?[i]:[]);
      if(indices.length===1)return {editor:'loads',selector:'[data-distributed-index="'+indices[0]+'"][data-distributed-field="forceNPerM"]',station:Number(data.chainageMm),loadIndices:indices};
      if(indices.length>1)return {editor:'loads',selector:'#span-distributed-add',station:Number(data.chainageMm),loadIndices:indices};
      return {editor:'pipe',selector:field('service','service'),station:Number(data.chainageMm)};
    }
    case 'component':return {editor:'loads',selector:'[data-component-index="'+Number(record)+'"][data-component-field="chainageM"]'};
    case 'point-moment':return {editor:'loads',selector:'[data-point-index="'+Number(record)+'"][data-point-field="momentNmm"]'};
    case 'point':return {editor:'loads',selector:'[data-point-index="'+Number(record)+'"][data-point-field="forceN"]'};
    case 'curve':return {selector:'#span-inspect-chainage'};
    case 'extreme':return {result:'stress',selector:'#span-inspect-chainage',station:Number(data.chainageMm)};
    default:return null;
  }
}
export function bindDrawingSelection(svg,model,{revealEditor,revealResult,syncSupport,inspect,root,view}){
  if(!svg)return;
  const identity=el=>['spanTarget','recordIndex','bayIndex','siteId','startMm','endMm','curve','chainageMm','extreme','element','loadStartMm','loadEndMm','loadUids'].map(k=>el.dataset[k]??'').join('|');
  const highlight=el=>{svg.querySelectorAll('.span-entity-selected').forEach(e=>e.classList.remove('span-entity-selected'));if(el)el.classList.add('span-entity-selected');if(view)view.entity=el?identity(el):null;};
  if(view?.entity){const el=[...svg.querySelectorAll('[data-span-target]')].find(e=>identity(e)===view.entity);highlight(el);}
  const focus=el=>{
    if(!el)return;
    const a=resolveDrawingFocus(el.dataset,model);if(!a)return;
    highlight(el);
    if(a.support)syncSupport(a.support,false);
    if(a.editor)revealEditor(a.editor);
    if(a.result)revealResult(a.result);
    root.querySelectorAll('[data-distributed-record].span-focus-field').forEach(e=>e.classList.remove('span-focus-field'));
    if(a.loadIndices?.length>1){const message=root.querySelector('#span-drawing-message');if(message)message.textContent='Overlapping load contributors: regions '+a.loadIndices.map(i=>i+1).join(', ')+'. Select the intended region in Loads.';for(const i of a.loadIndices)root.querySelector('[data-distributed-record="'+i+'"]')?.classList.add('span-focus-field');}
    if(Number.isFinite(a.station))inspect(a.station);
    const input=root.querySelector(a.selector)??(el.dataset.recordIndex!=null?root.querySelector('[data-section-record="'+Number(el.dataset.recordIndex)+'"]'):null);
    if(input){for(let p=input.parentElement;p&&p!==root;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;input.scrollIntoView?.({block:'nearest',inline:'nearest'});if(!input.matches('input,select,button'))input.tabIndex=-1;input.focus?.({preventScroll:true});input.classList.add('span-focus-field');input.addEventListener('blur',()=>input.classList.remove('span-focus-field'),{once:true});}
  };
  root.addEventListener('focusin',e=>{if(!e.target.matches('input,select')||svg.contains(e.target))return;const chosen=[...svg.querySelectorAll('[data-span-target]')].filter(el=>{const route=resolveDrawingFocus(el.dataset,model);return route&&root.querySelector(route.selector)===e.target;});if(chosen.length&&!chosen.some(el=>el.classList.contains('span-entity-selected')))highlight(chosen[0]);});
  svg.addEventListener('span-entity-focus',e=>focus(e.detail?.entity));
  svg.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const el=e.target.closest('[data-span-target]');if(el){e.preventDefault();focus(el);}});
}
