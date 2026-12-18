import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
import {displaySourceText} from '../pipetools/js/engineeringProperty.js';
import {selectDxfSymbol} from '../pipetools/js/svg/dxfManifestLookup.js';
import {factForSlot,factList} from '../pipetools/js/svg/svgSlotMatcher.js';
import {validateSvgSlotBinding} from '../pipetools/js/svg/svgSlotBindingNormalize.js';
import {projectReducerMatrixRow} from '../src/db/reducerMatrixDimensions.js';
import {renderSectionDrawing} from '../pipetools/js/svg/sectionDrawing.js';
import {butterflyWaferDimensions} from '../pipetools/js/svg/butterflyWaferDimensions.js';
import {paddleReferenceFacts} from '../pipetools/js/svg/paddleReferenceDimensions.js';
import {swageReferenceFacts} from '../pipetools/js/svg/swageReferenceDimensions.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const manifest=read('pipetools/symbols/dxf/dxf-symbol-manifest.json');
const index=read('pipetools/data/db-index.json');
const toolbarMarkup=[...readFileSync(new URL('../pipetools/index.html',import.meta.url),'utf8').matchAll(/<label class="native-text-control"[\s\S]*?<\/label>/g)].map(m=>m[0]).join('');
export function visualDefects(m){return [...(m.collisions.length?['collision']:[]),...(m.clipped.length?['clipping']:[]),...(m.hiddenBodyLines?['hidden body']:[])];}
function cases(){
 const rows=new Map();for(const family of index.families)for(const p of family.repositoryPaths)for(const row of read(p).rows)rows.set(row.id,projectReducerMatrixRow(row));
 const byCode=new Map(),unmapped={};
 const binds=new Map(manifest.symbols.map(s=>{if(s.referenceOnly)return [s.sourceCode,{}];const v=validateSvgSlotBinding(read('pipetools/symbols/dxf/slots/'+s.sourceCode+'.json'));assert.ok(v.ok,s.sourceCode+': '+v.errors.join('; '));return [s.sourceCode,v.binding.slots];}));
 for(const row of rows.values()){
  const code=selectDxfSymbol(manifest,row)?.sourceCode;
  if(!code){const family=row.componentType||row.componentFamily;unmapped[family]=(unmapped[family]||0)+1;continue;}
  const slots=binds.get(code),facts=factList(row);
  const expected=['Pipe1','Gflt1'].includes(code)?renderSectionDrawing(row,code).slotPopulation.slots.filter(s=>s.status==='populated').map(s=>({slot:s.slot,path:s.factPath})):Object.entries(slots).flatMap(([k,v])=>{const f=factForSlot(facts,k,v,row);return f?[{slot:k,path:f.path}]:[];});
  expected.push(...butterflyWaferDimensions(row,code).map(w=>({slot:w.slot,path:w.fact.path})));
  expected.push(...paddleReferenceFacts(row,code).map(w=>({slot:w.slot,path:w.path})));
  expected.push(...swageReferenceFacts(row,code).map(w=>({slot:w.slot,path:w.path})));
  const count=expected.length;
  const group=byCode.get(code)||[];group.push({row,count,expected});byCode.set(code,group);
 }
 const selected=[];
 for(const [code,group] of byCode){
  group.sort((a,b)=>b.count-a.count);
  selected.push({code,variant:'most-source-facts',...group[0]});
  if(group.length>1){const low=group.at(-1);selected.push({code,variant:low.count<group[0].count?'least-source-facts':'second-real-record',...low});}
  if(group.length>2)selected.push({code,variant:'middle-source-facts',...group[Math.floor(group.length/2)]});
 }
 return {selected,unmapped,rows:rows.size,unrepresented:manifest.symbols.map(s=>s.sourceCode).filter(c=>!byCode.has(c))};
}
export async function runSymbolMatrix(browser,origin,out){
 const {selected,unmapped,rows,unrepresented}=cases(),measurements=[],failures=[];
 const context=await browser.newContext();
 const page=await context.newPage();
 try{
  for(const width of [1440,1024,320,375,390,430]){
   await page.setViewportSize({width,height:width<=768?844:900});
   await page.goto(origin+'/tests/pipespec-symbol-matrix.html');
   await page.locator('[data-matrix-toolbar]').evaluate((n,markup)=>n.innerHTML=markup,toolbarMarkup);
   for(const item of selected){
    const r=await page.evaluate(async({row,code})=>{
     const {mountDxfSymbolSvg}=await import(new URL('js/svg/dxfSymbolEngine.js',document.baseURI).href);
     const {refreshNativeDimensionLayout,glyphScreenHeight}=await import(new URL('js/svg/nativeDimensionLayout.js',document.baseURI).href);
     const panel=document.querySelector('#source-svg-panel');
     const host=panel.querySelector('[data-pipespec-source-svg-host]');
     host.replaceChildren();panel.querySelector('.source-data-overlay')?.remove();
     panel.style.removeProperty('--source-svg-scale');panel.style.removeProperty('--source-svg-pan-x');panel.style.removeProperty('--source-svg-pan-y');
     delete panel.dataset.svgViewMode;
     const result=await mountDxfSymbolSvg(row,host);
     const hud=document.querySelector('#callout-panel');
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
     await new Promise(r=>setTimeout(r,140));
     const before=refreshNativeDimensionLayout(host);
     const control=panel.querySelector('[data-native-dimension-size]');
     control.value=innerWidth<=768?'uniform':'auto';
     const signature=()=>[...host.querySelectorAll('svg path,svg line,svg polygon,svg polyline,svg circle,svg ellipse,svg rect,svg text,svg tspan')].filter(n=>!n.closest('[data-selected-drawing-identity], [data-label-spread-layer]')).map(n=>[n.tagName,...['d','points','x','y','x1','y1','x2','y2','dx','dy','r','rx','ry','cx','cy','width','height','transform','text-anchor','data-pipetools-fact-path'].map(k=>n.getAttribute(k)),n.matches('text,tspan')?n.textContent:null]);
     const geometryBefore=JSON.stringify(signature());
     const typography=refreshNativeDimensionLayout(host);
     const unchangedGeometry=geometryBefore===JSON.stringify(signature());
     const svg=host.querySelector('[data-dxf-symbol-svg]');
     const smallOdHud=hud?.querySelector('[data-fact-path="dimensions.smallEndOdMm"]');
     const smallOdEvidence=smallOdHud?{text:smallOdHud.textContent,title:smallOdHud.title,tag:smallOdHud.dataset.specKind}:null;
     const reducerGeometry=['Ftbw9','Ftbw10'].includes(code)?{
      groups:[...svg.querySelectorAll('[data-source-dimension-geometry]')].map(n=>({key:n.getAttribute('data-source-dimension-geometry'),witnesses:[...n.querySelectorAll('[data-source-witness]')].map(l=>['x1','y1','x2','y2'].map(k=>Number(l.getAttribute(k))))})),
      replaced:svg.querySelectorAll('[data-replaced-source-offset="true"][display="none"]').length,
      hiddenProfile:[...svg.querySelectorAll('line[stroke="rgb(15,15,15)"],line[stroke="rgb(0,255,255)"]')].filter(n=>getComputedStyle(n).display==='none').length
     }:null;
     const gasketEvidence=code==='Gspr1'?{labels:[...svg.querySelectorAll('[data-pipetools-source-backed="true"]')].map(n=>({path:n.getAttribute('data-pipetools-fact-path'),text:n.textContent})),hiddenProfile:[...svg.querySelectorAll('line[stroke="rgb(15,15,15)"]')].filter(n=>getComputedStyle(n).display==='none').length}:null;
     const boostPt=Number(panel.querySelector('[data-native-dimension-boost]').value);
     const toolbarPx=parseFloat(getComputedStyle(control).fontSize)+boostPt*4/3;
     const rect=node=>node?.getBoundingClientRect().toJSON()||null;
     const labels=[...(svg?.querySelectorAll('[data-pipetools-source-backed="true"]')||[])].filter(n=>n.tagName.toLowerCase()==='text'&&getComputedStyle(n).display!=='none').map(n=>({text:n.textContent,slot:n.getAttribute('data-pipetools-slot')||n.dataset.sectionFact,path:n.getAttribute('data-pipetools-fact-path'),rect:rect(n),glyphPx:glyphScreenHeight(n),fontPx:parseFloat(getComputedStyle(n).fontSize)*Math.hypot(n.getScreenCTM().c,n.getScreenCTM().d),fontFamily:getComputedStyle(n).fontFamily,fontWeight:getComputedStyle(n).fontWeight}));
     const hits=[];for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){const a=labels[i].rect,b=labels[j].rect;if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)hits.push([labels[i].slot,labels[j].slot]);}
     const h=rect(host),d=rect(hud);
     const clipped=labels.filter(l=>h&&(l.rect.left<h.left-2||l.rect.right>h.right+2||l.rect.top<h.top-2||l.rect.bottom>h.bottom+2)).map(l=>l.slot);
     const smallestTextPx=labels.length?Math.min(...labels.map(l=>l.glyphPx)):null;
     const sourceBody=svg?.querySelector('[data-source-body]');
     const bodyLines=sourceBody?.querySelectorAll('line').length??null;
     const hiddenBodyLines=sourceBody?[...sourceBody.querySelectorAll('line')].filter(n=>getComputedStyle(n).display==='none').length:null;
     const overlap=!!(h&&d&&Math.min(h.right,d.right)-Math.max(h.left,d.left)>1&&Math.min(h.bottom,d.bottom)-Math.max(h.top,d.top)>1);
     const pathValue=p=>{let v=p?.split('.').reduce((o,k)=>o?.[k],row);return v&&typeof v==='object'?v.value:v;};
     return {before,typography,unchangedGeometry,toolbarPx,smallOdEvidence,reducerGeometry,gasketEvidence,status:result.status,sourceCode:result.sourceCode,hasSvg:!!svg,labels,collisions:hits,clipped,smallestTextPx,bodyLines,hiddenBodyLines,overlap,unbound:host.querySelectorAll('.dimension-callout-layer').length,slots:result.slotPopulation?.slots?.map(s=>({slot:s.slot,status:s.status,path:s.factPath,value:s.displayValue,raw:pathValue(s.factPath)}))||[]};
    },{row:item.row,code:item.code});
    const key=width+':'+item.code+':'+item.variant;
    const missingExpected=item.expected.filter(e=>!r.slots.some(s=>s.slot===e.slot&&s.path===e.path&&s.status==='populated'));
    r.missingExpected=missingExpected;
    if(missingExpected.length)failures.push(key+':missing mapped source slots');
    measurements.push({key,rowId:item.row.id,...r});
    const small=item.row.dimensions?.smallEndOdMm;
    if(small?.value!=null){
     // Older imported facts store source location on the canonical row, not the leaf.
     // Independently reconcile actual source and row, rather than expecting "CSV row undefined".
     const source=small.source??item.row.source??item.row.provenance?.source;
     const sourceRow=Object.hasOwn(small,'sourceRowNumber')?small.sourceRowNumber:item.row.sourceRowNumber??item.row.sourceRow??item.row.provenance?.sourceRowNumber??item.row.provenance?.sourceRow;
     const shown=Math.round((small.value+Number.EPSILON*Math.sign(small.value))*1000)/1000;
     const witness=(/\.csv$/i.test(source??'')?'CSV row ':'Source row ')+sourceRow;
     if(sourceRow==null||!source||!r.smallOdEvidence?.text.includes(String(shown)+' mm')||!r.smallOdEvidence?.title.includes(displaySourceText(source))||/pipedata/i.test(r.smallOdEvidence?.title??'')||!r.smallOdEvidence?.title.includes(witness))failures.push(key+':small OD source HUD mismatch');
     if(item.code==='FtbwReducerReference'&&r.smallOdEvidence?.tag!=='DB')failures.push(key+':unresolved reducer must keep small OD in DB');
     if(item.code==='FswaReference'&&(r.smallOdEvidence?.tag!=='SVG'||!r.labels.some(l=>l.path==='dimensions.smallEndOdMm'&&l.slot==='Small OD ref.'&&l.text.includes(String(shown)+' mm'))))failures.push(key+':verified swage small OD witness missing');
    }
    if(r.gasketEvidence){
     for(const name of ['landingIdMm','landingOdMm'])if(!r.gasketEvidence.labels.some(l=>l.path==='dimensions.'+name&&l.text.includes(String(item.row.dimensions[name].value))))failures.push(key+':gasket landing witness '+name);
     if(r.gasketEvidence.hiddenProfile)failures.push(key+':gasket profile hidden');
    }
    if(r.reducerGeometry){
     const large=item.row.dimensions.largeEndOdMm?.value;
     const expectedWitnesses=[...(large!=null?['Large OD']:[]),...(small?.value!=null?['Small OD']:[])].map(l=>item.code+':'+l);
     if(JSON.stringify(r.reducerGeometry.groups.map(g=>g.key))!==JSON.stringify(expectedWitnesses))failures.push(key+':native reducer witness mismatch');
     if(small?.value!=null&&r.smallOdEvidence?.tag!=='SVG')failures.push(key+':small OD not native');
     if(item.code==='Ftbw10'&&r.reducerGeometry.replaced!==10)failures.push(key+':incorrect original offset cleanup');
     if(r.reducerGeometry.hiddenProfile)failures.push(key+':reducer source body hidden');
    }
    if(!r.unchangedGeometry)failures.push(key+':typography altered drawing geometry');
    if(r.typography?.targetPx!==r.toolbarPx)failures.push(key+':toolbar target mismatch');
    for(const defect of visualDefects(r))failures.push(key+':'+defect);
    if(r.labels.length&&r.typography?.mode!=='original'){
     const px=r.labels.map(l=>l.fontPx);
     if(Math.max(...px)-Math.min(...px)>.15)failures.push(key+':dimension font sizes diverged');
     if(new Set(r.labels.map(l=>l.fontFamily+'|'+l.fontWeight)).size>1)failures.push(key+':dimension font face/weight diverged');
    }
    if(r.labels.some(l=>/\b(?:kg|lb)(?:\/m|\/ft)?\s*$/i.test(l.text)))failures.push(key+':weight in dimension field');
    if(r.status!=='OK'||r.sourceCode!==item.code||!r.hasSvg||r.overlap||r.unbound||r.slots.some(s=>s.status==='populated'&&(s.raw===null||s.raw===undefined)))failures.push(key);
    if(r.collisions.length||r.clipped.length||r.hiddenBodyLines||missingExpected.length||failures.includes(key))await page.screenshot({path:path.join(out,'matrix-'+key.replace(/:/g,'-')+'.png')});
   }
  }
 }finally{
  await writeFile(path.join(out,'native-symbol-matrix.json'),JSON.stringify({rows,unmapped,unrepresented,selected:selected.length,measurements,failures},null,2));
  await context.close();
 }
 console.log('R04B_LINE_CLEARANCE',JSON.stringify({measured:measurements.filter(m=>m.typography?.lineSegments>0).length,increases:measurements.filter(m=>m.typography?.afterLineInk>m.typography?.beforeLineInk+.5).length,positiveGrowthOverBudget:measurements.filter(m=>m.typography?.newLineInk>.500001).length,staticMeasured:measurements.filter(m=>m.typography?.staticCount>0).length}));
 console.log('R05B_FIXED_READABILITY',JSON.stringify([320,375,390,430].map(w=>{const cases=measurements.filter(m=>m.key.startsWith(w+':'));return {width:w,cases:cases.length,under10:cases.filter(m=>m.smallestTextPx!=null&&m.smallestTextPx<9.99).length,under12:cases.filter(m=>m.smallestTextPx!=null&&m.smallestTextPx<11.99).length,sourceFaceFallback:cases.reduce((n,m)=>n+(m.typography?.sourceFontFallback??0),0)};})));
 console.log('R02_UNIFORM',JSON.stringify([320,375,390,430].map(w=>{const cases=measurements.filter(m=>m.key.startsWith(w+':'));return {width:w,cases:cases.length,limited:cases.filter(m=>m.typography?.limited).length,minGlyph:Math.min(...cases.flatMap(m=>m.labels.map(l=>l.glyphPx))),geometryPreserved:cases.filter(m=>m.unchangedGeometry).length};})));
 const collisions=measurements.filter(m=>m.collisions.length);
 const seed=measurements.find(m=>m.labels.length>=2&&m.bodyLines>0);
 assert.ok(seed,'real observation available for checker negative controls');
 assert.deepEqual(visualDefects({...seed,collisions:[[seed.labels[0].slot,seed.labels[1].slot]],clipped:[],hiddenBodyLines:0}),['collision']);
 assert.deepEqual(visualDefects({...seed,collisions:[],clipped:[seed.labels[0].slot],hiddenBodyLines:0}),['clipping']);
 assert.deepEqual(visualDefects({...seed,collisions:[],clipped:[],hiddenBodyLines:1}),['hidden body']);
 console.log('VISUAL_NEGATIVE_CONTROLS',3,'adaptiveCases',measurements.filter(m=>m.typography?.improved>0).length,'limitedCases',measurements.filter(m=>m.typography?.limited>0).length);
 console.log('MOBILE_TYPOGRAPHY',JSON.stringify({targets:[...new Set(measurements.map(m=>m.toolbarPx))],limited:measurements.filter(m=>m.key.startsWith('390:')&&m.typography?.limited>0).map(m=>({key:m.key,minimum:m.smallestTextPx,limited:m.typography.limited}))}));
 console.log('REDUCER_BROWSER_WITNESSES',JSON.stringify(measurements.filter(m=>m.reducerGeometry).map(m=>({key:m.key,groups:m.reducerGeometry.groups.map(g=>g.key),replaced:m.reducerGeometry.replaced,hiddenProfile:m.reducerGeometry.hiddenProfile}))));
 console.log('NATIVE_MATRIX',JSON.stringify({rows,unrepresented,unmapped,cases:measurements.length,failures:failures.length,collisions:collisions.length,clipped:measurements.filter(m=>m.clipped.length).length,hiddenBody:measurements.filter(m=>m.hiddenBodyLines).length,smallestTextPx:Math.min(...measurements.map(m=>m.smallestTextPx).filter(v=>v!=null))}));
 assert.deepEqual(failures,[],'native source mapping / HUD / missing source invariants');
 return {cases:measurements.length,collisions:collisions.length,unrepresented};
}
