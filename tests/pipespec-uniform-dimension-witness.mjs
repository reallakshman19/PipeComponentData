import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
const id='FLANGE|WN|NPS3|CL600|METRIC';
const json=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const index=json('pipetools/data/db-index.json');
const row=index.families.find(f=>f.family==='FLANGE').repositoryPaths.flatMap(p=>json(p).rows).find(r=>r.id===id);
const markup=[...readFileSync(new URL('../pipetools/index.html',import.meta.url),'utf8').matchAll(/<label class="native-text-control"[\s\S]*?<\/label>/g)].map(m=>m[0]).join('');
const expected={flangeOdMm:210,flangeThicknessMm:31.8,rfDiaMm:127,rfHeightMm:7,pcdMm:168.3,boltCount:8,isoBoltSizeMm:20,hubXMm:117,weldDiaMm:88.9,wnLengthMm:83};
export async function runUniformDimensionWitness(browser,origin,out){
 assert.ok(row);assert.equal(row.weightKg,10.5);for(const [k,v] of Object.entries(expected))assert.equal(row[k],v,k);
 const evidence=[],failures=[];
 for(const width of [320,390,768,1440]){
  const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();
  try{
   await page.goto(origin+'/tests/pipespec-symbol-matrix.html');
   await page.locator('[data-matrix-toolbar]').evaluate((n,m)=>n.innerHTML=m,markup);
   const receipt=await page.evaluate(async row=>{
    const {mountDxfSymbolSvg}=await import(new URL('js/svg/dxfSymbolEngine.js',document.baseURI).href);
    const {refreshNativeDimensionLayout}=await import(new URL('js/svg/nativeDimensionLayout.js',document.baseURI).href);
    const host=document.querySelector('[data-pipespec-source-svg-host]'),panel=host.closest('#source-svg-panel');
    const result=await mountDxfSymbolSvg(row,host);
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const svg=host.querySelector('[data-dxf-symbol-svg]');
    const geometry=()=>JSON.stringify([...svg.querySelectorAll('path,line,circle,ellipse,rect,polygon,polyline')].filter(n=>!n.closest('[data-label-spread-layer]')).map(n=>[n.tagName,...['d','points','x','y','x1','y1','x2','y2','r','cx','cy','transform','display'].map(k=>n.getAttribute(k))]));
    const g=geometry(),snapshots=[];
    const labels=()=>[...svg.querySelectorAll('text[data-pipetools-source-backed="true"],text[data-pipetools-native-static-label="true"]')].filter(n=>n.textContent.trim()&&getComputedStyle(n).display!=='none'&&getComputedStyle(n).opacity!=='0').map(n=>({text:n.textContent,path:n.dataset.pipetoolsFactPath??null,px:parseFloat(getComputedStyle(n).fontSize)*Math.hypot(n.getScreenCTM().c,n.getScreenCTM().d),family:getComputedStyle(n).fontFamily,weight:getComputedStyle(n).fontWeight}));
    for(const mode of ['auto','uniform','12','16','20','original','auto']){
     panel.querySelector('[data-native-dimension-size]').value=mode;
     const layout=refreshNativeDimensionLayout(host);
     snapshots.push({mode,labels:labels(),layout});
    }
    const heading=[...svg.querySelectorAll('[data-selected-drawing-weight]')].map(n=>n.textContent).join(' ').trim();
    const otherWeight=[...svg.querySelectorAll('text')].filter(n=>!n.closest('[data-selected-drawing-identity]')&&/\b10\.5\s*kg\b/.test(n.textContent)).length;
    return {status:result.status,code:result.sourceCode,heading,otherWeight,geometryUnchanged:g===geometry(),snapshots,weightSlot:result.slotPopulation?.slots?.find(s=>s.factPath==='weightKg'),serialized:!/<text[^>]*>10\.5 kg<\/text>/.test(new XMLSerializer().serializeToString(svg))};
   },row);
   // Capture actual rendering even when a later assertion fails.
   evidence.push({width,...receipt});
   await page.screenshot({path:path.join(out,'R79-WN3-CL600-'+width+'.png')});
   assert.equal(receipt.status,'OK');assert.match(receipt.heading,/Weight: 10\.5 kg/);assert.equal(receipt.otherWeight,0);assert.equal(receipt.serialized,true);assert.equal(receipt.geometryUnchanged,true);assert.equal(receipt.weightSlot?.presentation,'identity');
   for(const sample of receipt.snapshots.filter(s=>s.mode!=='original')){
    assert.ok(sample.labels.length>=10);
    const values=sample.labels.map(l=>l.px);assert.ok(Math.max(...values)-Math.min(...values)<.15,'Common screen font at '+width+' '+sample.mode);
    assert.equal(new Set(sample.labels.map(l=>l.family+'|'+l.weight)).size,1);
    assert.ok(sample.layout.commonFontPx>0);
    const facts=new Map(sample.labels.filter(l=>l.path).map(l=>[l.path,l.text]));
    for(const [k,v] of Object.entries(expected))assert.ok(facts.get(k)?.includes(String(v)),'Source value '+k+' '+v+' at '+width);
   }
   const first=receipt.snapshots[0].labels,last=receipt.snapshots.at(-1).labels;
   assert.deepEqual(first.map(({px,...label})=>label),last.map(({px,...label})=>label),'Repeat Auto preserves exact source identity and font face/weight');
   assert.ok(first.every((label,i)=>Math.abs(label.px-last[i].px)<=.01),'Repeat Auto rendered em within 0.01 CSS px');
   evidence.at(-1).passed=true;
  }catch(error){failures.push({width,error:String(error)});console.error('R80_WN_WIDTH_FAILURE',width,error);}
  finally{await context.close();await writeFile(path.join(out,'R79-WN3-CL600-typography.json'),JSON.stringify(evidence,null,2));}
 }
 assert.equal(evidence.length,4,'All four actual viewports recorded');
 console.log('R79_WN_TYPOGRAPHY',JSON.stringify(evidence.map(e=>({width:e.width,weight:e.heading,duplicates:e.otherWeight,geometryUnchanged:e.geometryUnchanged,sizes:e.snapshots.map(s=>({mode:s.mode,min:Math.min(...s.labels.map(l=>l.px)),max:Math.max(...s.labels.map(l=>l.px))}))}))));
 assert.deepEqual(failures,[],'Actual WN typography and weight scenarios');
}
