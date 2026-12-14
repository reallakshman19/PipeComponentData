import {prepareProjectImport,awaitPhysicalProject,calculatePhysicalBenchmark} from './benchmark-physical-workspace.mjs';
import {bendComparison} from './fixtures/eb18-bend-project.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const basis=g=>{const e=g.segments.find(s=>s.id==='E');return {diameter:e.diameter,thickness:e.thickness,arc:e.meta.arc,method:e.meta.bendFactorMethod,correction:e.meta.bendPressureCorrection,option:e.meta.bendFlexibilityOption,end:e.meta.bendRigidCorrection??null,flange:g.segments.some(s=>s.id==='F'&&s.type==='FLANGE'&&s.meta.rigid===true)};};
export async function replayBendProject(page,b,project,dir,open,baseline){
 const physical=b.solverId==='physical-flexibility-cases',result={};
 await prepareProjectImport(page);await open(page.locator('[data-n3-section="portable-project"]'));
 const savePending=page.waitForEvent('download',{timeout:30000});await page.locator('[data-portable-save]').click();const save=await savePending,file=path.join(dir,b.id+'-saved.engineering.json');await save.saveAs(file);
 const saved=JSON.parse(await readFile(file,'utf8')),n=saved.settings.candidateNetwork,expected=project.settings.candidateNetwork;
 result.inputs=same(basis(saved.geometry),basis(project.geometry))&&same(n.projectCaseSpec.cases.find(c=>c.id==='BENCH').settings.pressure,expected.projectCaseSpec.cases.find(c=>c.id==='BENCH').settings.pressure)&&same(n.projectCaseSpec.cases.find(c=>c.id==='BENCH').settings.nodeOverrides,expected.projectCaseSpec.cases.find(c=>c.id==='BENCH').settings.nodeOverrides)&&n.solverId===expected.solverId;
 if(!result.inputs)throw Error('Saved bend input ownership differs');
 const solve=async(file,suffix)=>{
  await prepareProjectImport(page);await page.locator('[data-portable-file]').setInputFiles(file);
  if(physical){await awaitPhysicalProject(page,'Independent '+b.id);await calculatePhysicalBenchmark(page);}
  else await page.waitForFunction(id=>document.querySelector('[data-portable-name]')?.value==='Independent '+id&&document.querySelector('[data-static-execution]')?.dataset.staticExecution==='worker'&&document.querySelector('[data-static-execution]')?.dataset.staticPending==='false',b.id,{timeout:90000});
  const panel=page.locator('[data-n3-section="engineering-record"]');await open(panel);const pending=page.waitForEvent('download',{timeout:30000});await panel.locator('[data-engineering-export="json"]').click();const dl=await pending,p=path.join(dir,b.id+'-'+suffix+'-actual.json');await dl.saveAs(p);
  const record=JSON.parse(await readFile(p,'utf8')),c=record.result.results.cases.BENCH;if(record.sourceId!==project.id||record.selectedCaseId!=='BENCH'||c.frame.methodId!==baseline.methodId)throw Error('Reopened identity mismatch');
  const rows=bendComparison(b,c);return {rows,matched:rows.filter(r=>r.passed).length,total:rows.length,method:c.frame.methodId};
 };
 result.reopen=await solve(file,'reopened');
 if(b.id.includes('FLANGE-P4')){const reordered=structuredClone(saved);reordered.geometry.nodes.reverse();reordered.geometry.segments.reverse();const p=path.join(dir,b.id+'-reordered.engineering.json');await writeFile(p,JSON.stringify(reordered,null,2));result.reorder=await solve(p,'reordered');}
 return result;
}
