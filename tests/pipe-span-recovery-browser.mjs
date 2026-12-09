import assert from 'node:assert/strict';
import path from 'node:path';
import {writeFile,readFile} from 'node:fs/promises';
import {createSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
const near=(a,b,t=1e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
export async function exerciseRecoveryParity(page,workspace){
 const $=s=>page.locator(s),drawing=$('.pipe-span-physical-drawing svg'),oldViewport=page.viewportSize();
 const q=9.81*Math.PI*(.05*.95*7850+.9**2*1000/4)*.4**2/1000,h=-.75,L=6000,F=q*L*(1+h+h*h/3),J=q*L*L*(.5+2*h/3+h*h/4),extra=-F/L;
 const input={...handSamples[2].input,continuousSpansCsv:'6',overhangM:0,supportPositionsCsv:'0,6',supportLayoutMode:'EXPLICIT',supportOverrides:{'S1 (Anchor)':{twoWay:true},S2:{twoWay:true}},componentLoads:[],pointLoads:[],distributedLoads:[],youngsModulusNmm2:200000,modulusBasis:'USER_ENTERED',thermalAxialMode:'OFF',frequencyElementsPerSpan:8,sectionOverrides:[{kind:'REDUCER',physicalUid:'taper',startM:0,endM:6,odMm:400,wallMm:20,endOdMm:100,endWallMm:5,divisions:1}]};
 const save=async(id,name)=>{if(id!=='#span-export-svg'){const menu=$('#span-export-menu');if(!(await menu.evaluate(e=>e.open)))await menu.locator('summary').click();}const dl=page.waitForEvent('download');await $(id).click();const file=path.join(workspace,name);await (await dl).saveAs(file);return readFile(file,'utf8');};
 const load=async(i,name)=>{const file=path.join(workspace,name+'.project.json');await writeFile(file,JSON.stringify(createSpanProject(i,{}, {name})));await $('#span-project-file').setInputFiles(file);await page.waitForFunction(n=>document.querySelector('#span-project-name')?.value===n,name);await $('[data-span-mode="analysis"]').click();await page.waitForFunction(()=>document.querySelector('.pipe-span-physical-drawing svg')?.dataset.solution==='CALCULATED');};
 const extrema=async()=>drawing.locator('[data-extreme]').evaluateAll(es=>es.map(e=>({side:e.dataset.extreme,key:e.dataset.series,value:+e.dataset.value,x:+e.dataset.chainageMm})));
 const readExtrema=svg=>[...svg.matchAll(/data-extreme="([^"]+)" data-series="([^"]+)" data-value="([^"]+)" data-chainage-mm="([^"]+)"/g)].map(m=>({side:m[1],key:m[2],value:+m[3],x:+m[4]}));
 const compare=(actual,expected)=>{assert.equal(actual.length,expected.length);for(const x of expected){const a=actual.find(v=>v.key===x.key&&v.side===x.side);assert.ok(a);near(a.value,x.value);near(a.x,x.x);}};
 await load(input,'IR C05 taper parity');const r=JSON.parse(await save('#span-export-results','recovery-taper.json')),p=await extrema();
 near(r.result.maxMoment.momentNmm,5472047.674680969);near(r.result.maxDisplacement.displacementMm,-2.462686174210337);near(p.find(v=>v.key==='momentNmm'&&v.side==='max').value,r.result.maxMoment.momentNmm);near(p.find(v=>v.key==='displacementMm'&&v.side==='min').value,r.result.maxDisplacement.displacementMm);
 compare(readExtrema(await save('#span-export-svg','recovery-taper.svg')),p);compare(readExtrema(await save('#span-export-report','recovery-taper.html')),p);
 await load({...input,distributedLoads:[{physicalUid:'external',startM:0,endM:6,caseName:'ALL',ownership:'EXTERNAL_FORCE',forceNPerM:extra*1000}]},'IR C05 signed loading');
 const signed=JSON.parse(await save('#span-export-results','recovery-signed.json')),v=await extrema(),RA=F+extra*L-(J+extra*L*L/2)/L,x=L*(Math.sqrt(-extra/q)-1)/h,V=RA-q*(x+h*x*x/L+h*h*x**3/(3*L*L))-extra*x;
 near(signed.result.totalForceN,0,1e-5);near(v.find(e=>e.key==='shearN'&&e.side==='min').value,V);near(v.find(e=>e.key==='shearN'&&e.side==='min').x,x);
 const bands=await drawing.locator('[data-load-band]').evaluateAll(es=>es.map(e=>({sign:+e.dataset.loadSign,force:+e.dataset.loadForceN,first:+e.dataset.loadFirstMomentNmm})));assert.ok(bands.some(b=>b.sign===1)&&bands.some(b=>b.sign===-1));near(bands.reduce((a,b)=>a+b.force,0),0,1e-5);near(bands.reduce((a,b)=>a+b.first,0),J+extra*L*L/2);
 const csv=await save('#span-export-csv','recovery-signed.csv'),shear=csv.split(/\r?\n/).filter(s=>s.startsWith('"STATION",')).map(s=>s.split('","')).filter(r=>r[5]==='Shear').map(r=>Number(r[6]));near(Math.min(...shear),V);
 compare(readExtrema(await save('#span-export-svg','recovery-signed.svg')),v);compare(readExtrema(await save('#span-export-report','recovery-signed.html')),v);
 const viewportProof=[];for(const width of [360,420,768,1280,1920]){await page.setViewportSize({width,height:900});await drawing.waitFor({state:'visible'});compare(await extrema(),v);assert.equal(await drawing.locator('[data-load-band]').count(),bands.length);await page.screenshot({path:path.join(workspace,'recovery-signed-'+width+'.png')});viewportProof.push(width);}
 if(oldViewport)await page.setViewportSize(oldViewport);
 console.log('RECOVERY_BROWSER_PROOF '+JSON.stringify({viewports:viewportProof,formats:4,bandCount:bands.length,zeroResultant:signed.result.totalForceN,shearN:V,chainageMm:x,momentNmm:r.result.maxMoment.momentNmm,deflectionMm:r.result.maxDisplacement.displacementMm}));
}
