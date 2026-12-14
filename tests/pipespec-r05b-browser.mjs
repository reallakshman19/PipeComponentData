import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
import {projectReducerMatrixRow} from '../src/db/reducerMatrixDimensions.js';
const rows=p=>JSON.parse(readFileSync(new URL('../data/normalized/'+p,import.meta.url),'utf8')).rows;
const ball=rows('valves-ball-expanded.json').filter(r=>r.endType==='BUTTWELD');
const psv=rows('valves-psv-expanded.json'),supports=rows('supports.json');
const paddles=rows('lineblanks-paddle-expanded.json');
const fittings=rows('fittings-swage-nipple-expanded.json');
const bushings=rows('fittings-forged-named-expanded.json').filter(r=>r.subtype==='FLUSH_BUSHING');
const latrolets=rows('olets-branch-expanded.json').filter(r=>r.oletType==='LATROLET');
const reducers=rows('reducers-sch80-wave1.json').filter(r=>r.reducerType==='UNKNOWN').map(projectReducerMatrixRow);
const remaining=[...bushings,...latrolets,...reducers];
const remainingPaths=r=>r.subtype==='FLUSH_BUSHING'?['dimensions.sourceThreadLength1Mm','dimensions.sourceThreadLength2Mm','dimensions.sourceThreadLength3Mm','weights.weightKg']:r.oletType==='LATROLET'?['dimensions.heightAMm','dimensions.odMm','dimensions.holeMm','dimensions.socketBoreMm','dimensions.socketDepthMm','weights.weightKg']:r.reducerType==='UNKNOWN'?['dimensions.largeEndOdMm','dimensions.smallEndOdMm','dimensions.overallLengthMm','weights.weightKg']:null;
const expected=r=>Object.fromEntries((remainingPaths(r)??(r.valveType==='BALL'?
 ['dimensions.buttWeldLengthMm','dimensions.shortPatternBwMm']:r.valveType==='PRESSURE_SAFETY'?
 ['dimensions.outletDimensionAMm','dimensions.inletDimensionBMm','dimensions.sourceDimensionCMm','dimensions.sourceClearanceMm','weights.weightKg']:
 r.componentType==='LINE_BLANK'?['dimensions.webWidthMm','dimensions.webThicknessMm',...(r.subtype==='PADDLE_SPACER'?['dimensions.sourceOpeningReferenceMm']:[])]:r.subtype==='SWAGE_NIPPLE'?['dimensions.largeEndOdMm','dimensions.smallEndOdMm','dimensions.overallLengthMm']:r.subtype==='NIPPLE'?['dimensions.closedLengthMm','dimensions.shortLengthMm','dimensions.minLongLengthMm','dimensions.maxLongLengthMm','weights.weightKgPerM']:Object.keys(r.dimensionValues).map(k=>'dimensionValues.'+k))).flatMap(p=>{
  const f=p.split('.').reduce((o,k)=>o?.[k],r);
  return f?.value!=null?[[p,f.value]]:remainingPaths(r)?[[p,null]]:[];
 }));
export async function runR05bBrowser(browser,origin,out){
 const ctx=await browser.newContext({viewport:{width:1440,height:900}}),page=await ctx.newPage(),evidence=[],failures=[];
 const all=[...ball,...psv,...supports,...paddles,...fittings,...remaining];
 const small=[ball.find(r=>r.nps==='8'&&r.classRating==='300')??ball[0],ball[0],psv[0],psv.at(-1),...supports,paddles.find(r=>r.subtype==='PADDLE_BLANK'),paddles.find(r=>r.subtype==='PADDLE_SPACER'),fittings.find(r=>r.subtype==='SWAGE_NIPPLE'),fittings.find(r=>r.subtype==='NIPPLE'),bushings[0],latrolets.find(r=>r.id==='OLET|LATROLET|NPS10|3000'),reducers[0]];
 try{
  for(const width of [1440,390]){
   await page.setViewportSize({width,height:width===390?844:900});
   await page.goto(origin+'/tests/pipespec-symbol-matrix.html');
   for(const row of width===1440?all:small){
    const observed=await page.evaluate(async({row})=>{
     const {mountDxfSymbolSvg}=await import(new URL('js/svg/dxfSymbolEngine.js',document.baseURI).href);
     const panel=document.querySelector('#source-svg-panel'),host=panel.querySelector('[data-pipespec-source-svg-host]');
     host.replaceChildren();panel.querySelector('.source-data-overlay')?.remove();
     for(const key of ['--source-svg-scale','--source-svg-pan-x','--source-svg-pan-y'])panel.style.removeProperty(key);
     delete panel.dataset.svgViewMode;
     const r=await mountDxfSymbolSvg(row,host);
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     const svg=host.querySelector('svg'),b=host.getBoundingClientRect();
     if(!svg)return {status:r.status,svg:false};
     const facts=[...svg.querySelectorAll('[data-pattern-alternative],[data-source-sheet-fact],[data-source-dimension-geometry^="Blnu2"] [data-pipetools-source-backed],[data-source-dimension-geometry^="Fswa1"] [data-pipetools-source-backed],[data-reference-fact-path]')].map(n=>({path:n.dataset.pipetoolsFactPath??n.dataset.sourceSheetFact??n.dataset.referenceFactPath,text:n.matches('[data-reference-fact-path]')?n.querySelector('text:last-child').textContent:n.textContent,box:n.getBoundingClientRect().toJSON()}));
     const colliding=facts.some((a,i)=>facts.slice(i+1).some(c=>Math.min(a.box.right,c.box.right)-Math.max(a.box.left,c.box.left)>1&&Math.min(a.box.bottom,c.box.bottom)-Math.max(a.box.top,c.box.top)>1));
     const clipped=facts.some(({box:x})=>x.left<b.left-2||x.right>b.right+2||x.top<b.top-2||x.bottom>b.bottom+2);
     const g=svg.querySelector('[data-source-body]');
     const geometry=n=>[...n.querySelectorAll('line')].map(l=>['x1','y1','x2','y2','stroke'].map(k=>l.getAttribute(k)));
     let originalPreserved=null;
     if(g&&r.svgUrl){
      const original=new DOMParser().parseFromString(await(await fetch(r.svgUrl)).text(),'image/svg+xml').querySelector('[data-source-body]');
      originalPreserved=!!original&&JSON.stringify(geometry(original))===JSON.stringify(geometry(g))&&[...g.querySelectorAll('line')].every(n=>getComputedStyle(n).display!=='none');
     }
     return {status:r.status,svg:true,rowId:svg.dataset.selectedRowId,facts,colliding,clipped,originalPreserved,profile:!!g,psv:svg.hasAttribute('data-psv-source-sheet'),support:svg.hasAttribute('data-support-source-sheet'),identity:svg.querySelector('[data-selected-drawing-identity]')?.textContent??'',meta:host.dataset.sourceDrawingDescription??'',sourceMode:svg.querySelector('[data-selected-drawing-identity]')?.dataset.sourceMode??'',activeProfile:host.dataset.activeDrawingProfile??''};
    },{row});
    const errors=[],want=expected(row);
    if(!observed.svg||observed.rowId!==row.id)errors.push('selected identity');
    if(!observed.meta||!observed.sourceMode||!observed.activeProfile)errors.push('mounted provenance');
    if(observed.colliding||observed.clipped)errors.push('facts overlap or clip');
    const seen=new Set(observed.facts?.map(f=>f.path));
    if(seen.size!==Object.keys(want).length)errors.push('fact path count');
    for(const [p,v] of Object.entries(want)){
     const label=observed.facts?.find(f=>f.path===p);
     if(!label||(v===null?label.text!=='Unavailable':!label.text.includes(String(Math.round(v*1000)/1000))))errors.push('source value '+p);
    }
    if(row.valveType==='BALL'&&(observed.status!=='OK'||!observed.originalPreserved||!observed.meta.includes('reference drawing')))errors.push('original BW profile');
    if(row.valveType==='PRESSURE_SAFETY'&&(!observed.psv||observed.profile||observed.status!=='SOURCE_FACT_SHEET'||!observed.identity.includes('Inlet NPS')||!observed.identity.includes('Outlet NPS')))errors.push('PSV source sheet / port identity');
    if(row.componentType==='LINE_BLANK'&&(observed.status!=='OK'||!observed.originalPreserved||!observed.meta.includes('reference drawing')))errors.push('original paddle profile');
    if(row.componentType==='FITTING'&&(observed.status!=='OK'||!observed.originalPreserved||!observed.meta.includes('reference drawing')))errors.push('original fitting profile');
    if(remainingPaths(row)&&(observed.status!=='OK'||!observed.originalPreserved||!observed.meta.includes('reference drawing')))errors.push('original unresolved reference profile');
    if(row.supportKind&&(!observed.support||observed.profile||observed.status!=='SOURCE_FACT_SHEET'||!observed.meta.includes('no original geometry')))errors.push('support project provenance');
    evidence.push({width,rowId:row.id,...observed,errors});
    if(errors.length){failures.push({width,rowId:row.id,errors});await page.screenshot({path:path.join(out,'r05b-'+width+'-'+evidence.length+'.png')});}
   }
  }
 }finally{await writeFile(path.join(out,'r05bcd2-browser-evidence.json'),JSON.stringify({evidence,failures},null,2));await ctx.close();}
 console.log('R05BCD2_BROWSER',JSON.stringify({desktop:all.length,mobile:small.length,paddleRows:paddles.length,fittingRows:fittings.length,remainingRows:remaining.length,total:evidence.length,failures:failures.length,details:failures.slice(0,10)}));
 assert.deepEqual(failures,[],'R05B/C/D real browser reconciliation');
}
