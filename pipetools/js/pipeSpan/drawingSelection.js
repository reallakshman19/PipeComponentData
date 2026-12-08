// SVG semantic entities route to the existing editor and result ownership.
export function resolveDrawingFocus(data,model){
  const kind=data.spanTarget,record=data.recordIndex,section=record!=null&&record!=='base'&&/^\d+$/.test(record)?Number(record):null;
  const resolved=model.sections.find(s=>s.recordIndex===section);
  const field=(name,base)=>{if(section===null)return '#span-'+base;const db=resolved?.geometryBasis==='DB_ENDPOINTS'||resolved?.geometryBasis==='DB';const k=db&&name==='endOdMm'?'endNps':db&&['odMm','wallMm'].includes(name)?'nps':name;return '[data-section-index="'+section+'"][data-section-field="'+k+'"]';};
  switch(kind){
    case 'span':return {editor:'supports',selector:'[data-span-bay-index="'+Number(data.bayIndex)+'"]'};
    case 'overhang':return {editor:'supports',selector:'#span-actual-right-overhang'};
    case 'left-overhang':return {editor:'supports',support:model.supports[0]?.siteId,selector:'#span-support-positions'};
    case 'support':return {editor:'supports',support:data.siteId,selector:'#span-support-positions'};
    case 'reaction':return {result:'bearing',support:data.siteId,selector:'#span-result-bearing'};
    case 'section':case 'od':return {editor:'pipe',selector:field('odMm','odMm')};
    case 'wall':case 'bore':return {editor:'pipe',selector:field('wallMm','thicknessMm')};
    case 'reducer':return {editor:'pipe',selector:field('endOdMm','odMm')};
    case 'insulation':return {editor:'pipe',selector:field('insulationMm','insulationThicknessMm')};
    case 'distributed':return {editor:'pipe',selector:field('service','service'),station:Number(data.chainageMm)};
    case 'component':return {editor:'loads',selector:'[data-component-index="'+Number(record)+'"][data-component-field="chainageM"]'};
    case 'point':return {editor:'loads',selector:'[data-point-index="'+Number(record)+'"][data-point-field="forceN"]'};
    case 'curve':return {selector:'#span-inspect-chainage'};
    case 'extreme':return {result:'stress',selector:'#span-inspect-chainage',station:Number(data.chainageMm)};
    default:return null;
  }
}
export function bindDrawingSelection(svg,model,{revealEditor,revealResult,syncSupport,inspect,root}){
  if(!svg)return;
  const focus=el=>{
    if(!el)return;
    const a=resolveDrawingFocus(el.dataset,model);if(!a)return;
    svg.querySelectorAll('.span-entity-selected').forEach(e=>e.classList.remove('span-entity-selected'));
    el.classList.add('span-entity-selected');
    if(a.support)syncSupport(a.support,false);
    if(a.editor)revealEditor(a.editor);
    if(a.result)revealResult(a.result);
    if(Number.isFinite(a.station))inspect(a.station);
    const input=root.querySelector(a.selector)??(el.dataset.recordIndex!=null?root.querySelector('[data-section-record="'+Number(el.dataset.recordIndex)+'"]'):null);
    if(input){for(let p=input.parentElement;p&&p!==root;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;input.scrollIntoView?.({block:'nearest',inline:'nearest'});if(!input.matches('input,select,button'))input.tabIndex=-1;input.focus?.({preventScroll:true});input.classList.add('span-focus-field');input.addEventListener('blur',()=>input.classList.remove('span-focus-field'),{once:true});}
  };
  svg.addEventListener('span-entity-focus',e=>focus(e.detail?.entity));
  svg.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const el=e.target.closest('[data-span-target]');if(el){e.preventDefault();focus(el);}});
}
