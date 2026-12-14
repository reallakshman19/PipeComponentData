// Capture actual application widgets at matched quantities. No screenshot substitution.
import path from 'node:path';
import {writeFile} from 'node:fs/promises';
import {auditCantileverProjection} from './sb01-live-falsifiers.mjs';
export async function capturePairedEvidence(page,b,dir){
 const evidence=[],id=b.id;
 const capture=async(stage,quantity,locator,context={})=>{
  const name=id+'-'+stage+'-'+quantity.replace(/[^a-zA-Z0-9_-]/g,'_')+'.png';
  let error;
  for(let attempt=0;attempt<3;attempt++)try{await locator.waitFor({state:'visible',timeout:10000});await locator.screenshot({path:path.join(dir,name),timeout:15000});evidence.push({stage,quantity,file:name,...context,status:'CAPTURED',attempt:attempt+1});return;}catch(e){error=e;}
  evidence.push({stage,quantity,...context,status:'NOT_CAPTURED',reason:error.message});
 };
 const note=(stage,quantity,e)=>evidence.push({stage,quantity,status:'NOT_CAPTURED',reason:String(e.message??e)});
 const open=async(p)=>{await p.waitFor({state:'visible',timeout:10000});if(!await p.evaluate(n=>n.open))await p.locator(':scope > summary').click();};
 const panel=page.locator('details[data-record-workspace="NETWORK_3D"]');
 try{
  const projection=/^SB-(07[AB]|08|09|10|18[AB]|19[AB])$/.test(b.id)?'XY':b.id==='SB-11'?'ISO':'XZ';
  const toggle=page.locator('[data-route-deformed]');if(await toggle.isChecked())await toggle.uncheck();
  await page.locator('[data-route-view]').selectOption(projection);
  await page.waitForFunction(p=>document.querySelector('#n3d-svg')?.dataset.routeProjection===p,projection);
  await capture('input','geometry',page.locator('#n3d-svg'),{projection,caseId:'BENCH'});
  const route=page.locator('[data-n3-section="route-editor"]');
  await open(route);
  await capture('input','nodes-and-members',route,{caseId:'BENCH'});
 }catch(e){note('input','route-editor',e);}
 try{
  const components=page.locator('[data-n3-section="components"]');await open(components);
  for(const m of b.geometry.segments){
   const selector=components.locator('[data-n3-setting="selectedComponentId"]');
   if(await selector.inputValue()!==m.id)await selector.selectOption(m.id);
   await page.waitForFunction(()=>document.querySelector('[data-static-execution]')?.dataset.staticPending==='false');
   await open(components);
   const declared=components.locator('[data-n3-declared-member]');
   await declared.locator('h4').filter({hasText:'Declared member inputs — '+m.id}).waitFor({state:'visible'});
   await capture('input','declared-member-'+m.id,declared,{caseId:'BENCH',memberId:m.id});
  }
 }catch(e){note('input','declared-member-basis',e);}
 try{
  const cases=page.locator('[data-n3-section="cases"]');await open(cases);
  await capture('input','captured-case-basis',cases.locator('[data-n3-captured-case-basis]'),{caseId:'BENCH'});
  if(b.geometry.junctions?.length){const advanced=page.locator('[data-n3-section="advanced"]');await open(advanced);await capture('input','junction-input',advanced,{caseId:'BENCH'});}
  if(/^SB-1[2-6]/.test(b.id))await capture('input','declared-supports',cases.locator('[data-n3-declared-supports]'),{caseId:'BENCH'});
 }catch(e){note('input','captured-case-basis',e);}
 try{
  const bc=page.locator('[data-n3-section="boundaries"]');await open(bc);
  for(const n of b.geometry.nodes){
   await bc.locator('[data-n3-boundary-node]').selectOption(n.id);
   await bc.locator('[data-n3-boundary-case]').selectOption('BENCH');
   await page.waitForFunction(node=>document.querySelector('[data-n3-boundary-node]')?.value===node&&document.querySelector('[data-n3-boundary-case]')?.value==='BENCH',n.id);
   await capture('input','boundary-'+n.id,bc.locator('table').first(),{nodeId:n.id,caseId:'BENCH'});
  }
 }catch(e){note('input','boundaries',e);}
 try{
  await open(panel);
  for(const [stage,key] of [['calculation','calc-section'],['calculation','calc-actions'],['calculation','calc-equilibrium'],['calculation','calc-energy'],...(b.id==='SB-06'?[['calculation','calc-nodal-mass']]:[]),...(/^SB-(07[AB]|08|09|10|11)$/.test(b.id)?[['calculation','calc-thermal']]:[]),...(b.baseSettings.contacts?.length?[['calculation','calc-contact']]:[]),...(/^SB-(1[7-9]|20)/.test(b.id)?[['calculation','calc-physical-component'],['calculation','calc-physical-mass']]:[]),...(b.geometry.junctions?.length?[['calculation','calc-junction']]:[]),...(/^SB-21/.test(b.id)?[['calculation','calc-pressure']]:[]),...(/^SB-2[23]/.test(b.id)?[['result','ranges']]:[]),...(/^SB-24/.test(b.id)?[['result','equipment']]:[]),['result','frame-reactions'],['result','frame-motion'],['result','frame-stress']]){
   try{await panel.locator('[data-record-table]').selectOption(key);await panel.locator('[data-record-case]').selectOption('BENCH');await capture(stage,key,panel.locator('[data-record-rows]'),{caseId:'BENCH',table:key});}catch(e){note(stage,key,e);}
  }
 }catch(e){note('calculation','engineering-record',e);}
 try{
  const stations=page.locator('[data-n3-section="station-results"]');await open(stations);
  await stations.locator('[data-station-case]').selectOption('BENCH');
  await stations.locator('[data-station-resolution]').selectOption('16');
  const members=await stations.locator('[data-station-member] option').evaluateAll(a=>a.map(x=>x.value));
  const quantities=(b.id==='SB-01'||/^SB-(1[7-9]|20)/.test(b.id)||/^SB-1[2-6]/.test(b.id)||/^SB-(07[AB]|08|09|10|11)$/.test(b.id))?['axialN','torsionNmm','shearYN','shearZN','bendingYNmm','bendingZNmm']:['shearZN','bendingYNmm'];
  for(const member of members){await stations.locator('[data-station-member]').selectOption(member);
   for(const quantity of quantities){await stations.locator('[data-station-quantity]').selectOption(quantity);
    const figure=stations.locator('[data-station-chart] figure');
    const plot=await figure.evaluate(n=>({basis:n.dataset.plotBasis,lengthMm:Number(n.dataset.plotLengthMm),limit:Number(n.dataset.plotLimit),runs:[...n.querySelectorAll('polyline')].map(p=>Array.from(p.points,v=>({stationMm:(v.x-12)/316*Number(n.dataset.plotLengthMm),value:(85-v.y)/65*Number(n.dataset.plotLimit)})))}));
    // Independent closed-form comparison for the four UDL cases (sagging = negative local My).
    let audit=null;
    if(/^SB-0[2-5]$/.test(b.id)&&quantity==='bendingYNmm'){
     const h=b.hand,segment=b.geometry.segments.find(m=>m.id===member),x0=b.geometry.nodes.find(n=>n.id===segment.startNodeId).x;
     const moment=x=>{
      if(h.spans){let start=0;for(const span of h.spans){if(x<=start+span.L+1e-4){const t=x-start;return -(span.m0+span.rLeft*t-span.q*t*t/2);}start+=span.L;}return NaN;}
      const R=(h.q*h.L+(h.P??0))/2;return (h.H??0)-R*x+h.q*x*x/2+(h.P??0)*Math.max(0,x-h.L/2);
     };
     const rows=plot.runs.flat().map(p=>{const expected=moment(x0+p.stationMm);return {...p,expected,match:Number.isFinite(expected)&&Math.abs(p.value-expected)<=Math.max(.05,Math.abs(expected)*1e-6)};});
     audit={rows,passed:plot.basis==='EVALUATED_RECOVERY_POLYNOMIAL'&&rows.length>=17&&rows.every(r=>r.match)};
    }
    await capture('result',member+'-'+quantity,figure,{caseId:'BENCH',memberId:member,quantity,axes:'local',plot,audit});
   }
  }
  const motion=stations.locator('details').filter({has:page.locator('[data-station-motion]')});if(await motion.count()){await open(motion);await capture('result','node-motion',motion.locator('[data-station-motion]'),{caseId:'BENCH',axes:'global'});}
 }catch(e){note('result','station-diagrams',e);}
 try{
  const controls=page.locator('[data-route-view]');
  const projections=b.id==='SB-01'||b.id==='SB-11'?['XZ','XY']:/^SB-(07[AB]|08|09|10|18[AB]|19[AB])$/.test(b.id)?['XY']:['XZ'];
  for(const projection of projections){
   await controls.selectOption(projection);
   const toggle=page.locator('[data-route-deformed]');if(!await toggle.isChecked())await toggle.check();
   // Use committed view controls; reacquire after each rerender.
   for(const [selector,value] of [['[data-route-deform-scale]','20'],['input[data-route-samples]','16']]){
    const field=page.locator(selector);if(await field.inputValue()!==value){await field.fill(value);await field.press('Tab');}
    await page.waitForFunction(({selector,value})=>document.querySelector(selector)?.value===value,{selector,value});
   }
   await page.waitForFunction(p=>{const svg=document.querySelector('#n3d-svg'),h=document.querySelector('[data-static-execution]');return svg?.dataset.routeProjection===p&&svg.dataset.routeScale==='20'&&svg.dataset.routeResultSamples==='16'&&svg.dataset.routeResultCase==='BENCH'&&svg.dataset.routeResultRevision===h?.dataset.staticProjectRevision&&h?.dataset.staticPending==='false'&&Number(svg.dataset.routeRecoveredCount)>0;},projection);
   const scale=20,paths=await page.locator('#n3d-svg [data-deformed-member]').evaluateAll(nodes=>nodes.map(n=>Array.from(n.points,p=>[p.x,p.y])));
   const audit=b.id==='SB-01'?auditCantileverProjection(b,projection,scale,paths):null;
   await capture('result','deformed-'+projection,page.locator('#n3d-svg'),{caseId:'BENCH',projection,scale,paths,audit});
  }
 }catch(e){note('result','deformed-view',e);}
 await writeFile(path.join(dir,id+'-paired-evidence.json'),JSON.stringify({schema:'benchmark-paired-ui/v1',caseId:id,revision:process.env.GITHUB_SHA??'local',projectCase:'BENCH',evidence},null,2));
 return evidence;
}
