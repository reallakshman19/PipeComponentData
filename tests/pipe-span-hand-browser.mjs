import assert from 'node:assert/strict';
import {writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
import {handSamples,expectedChecks,handSolution} from './pipe-span-hand-fixtures.mjs';
import {createSpanProject} from '../pipetools/js/pipeSpan/project.js';
const close=(a,e,u)=>{const t=u==='N mm'?1e-3:u==='N'?1e-6:u==='mm'?1e-7:1e-6;assert.ok(Number.isFinite(a)&&Math.abs(a-e)<=t+Math.abs(e)*1e-9,`${a} != ${e} ${u}`);};
export async function proveFiveSamples(page,workspace){
  const summaries=[];
  await page.locator('[data-span-mode="analysis"]').click();await page.locator('[data-span-diagram="all"]').click();
  for(const s of handSamples){
    const project=createSpanProject(s.input,s.assets,{name:s.id+' '+s.name,reference:'Independent hand calculation'});
    const projectFile=path.join(workspace,s.id+'.project.json');
    await writeFile(projectFile,JSON.stringify(project,null,2));
    await page.locator('#span-project-file').setInputFiles(projectFile);
    await page.waitForFunction(id=>document.querySelector('#span-project-name')?.value.startsWith(id+' ')&&!!document.querySelector('.pipe-span-physical-drawing svg'),s.id);
    const drawing=page.locator('.pipe-span-physical-drawing svg');
    const download=async(id,name)=>{if(id!=='#span-export-svg'){const menu=page.locator('#span-export-menu');if(!(await menu.evaluate(n=>n.open)))await menu.locator('summary').click();}const pending=page.waitForEvent('download');await page.locator(id).click();const file=path.join(workspace,name);await (await pending).saveAs(file);return file;};
    const jsonFile=await download('#span-export-results',s.id+'.results.json');
    const report=JSON.parse(await readFile(jsonFile,'utf8'));
    assert.equal(report.status,'CALCULATED');
    const actual=[report.result.totalForceN,...await drawing.locator('[data-support-id]').evaluateAll(els=>els.map(x=>Number(x.dataset.reactionN)))];
    for(const k of ['shearN','momentNmm','displacementMm','stressMPa'])for(const side of ['min','max'])actual.push(Number(await drawing.locator('[data-series="'+k+'"][data-extreme="'+side+'"]').getAttribute('data-value')));
    const checks=expectedChecks(s).map((c,i)=>({...c,actual:actual[i],error:actual[i]-c.expected}));
    for(const c of checks)close(c.actual,c.expected,c.unit);
    const base=s.parts[0].s,q=base.w/1000;
    const Lstress=Math.sqrt(8*40*base.Z/q)/1000,Ldef=(384*base.EI*10/(5*q))**.25/1000;
    const bearing=67*(100+16.5*base.D/1067)*base.te**2/(.644*base.w*Math.sqrt(base.D*base.te/2));
    assert.ok(Math.abs(report.basis.spacingM-Math.min(Lstress,Ldef,bearing))<=.00050001);
    if(s.id==='HC05'){
      assert.ok(report.stress.peakUtilization.utilization>1);assert.ok(Math.abs(report.result.maxDisplacement.displacementMm)>10);
      assert.equal(await page.locator('#span-diagnostic-shortcut').getAttribute('data-limits-exceeded'),'true');
      assert.match(await page.locator('.span-limit-strip').innerText(),/Selected bending \/ deflection \/ combined stress limit exceeded/);
    }
    assert.equal(report.supports.length,s.reactions.length);
    report.supports.forEach((p,i)=>close(p.reactionN,s.reactions[i],'N'));
    await drawing.screenshot({path:path.join(workspace,s.id+'.png')});
    await download('#span-export-svg',s.id+'.svg');await download('#span-export-report',s.id+'.html');
    summaries.push({id:s.id,name:s.name,formula:s.formula,checks});
    console.log('BROWSER_HAND_PROOF '+JSON.stringify({id:s.id,checks}));
  }
  await writeFile(path.join(workspace,'five-hand-calculation-comparison.json'),JSON.stringify(summaries,null,2));
  return summaries;
}
