// Drive the physical-force application's own Model/Properties/Loads/Results path.
// This is deliberately not the native spatial-frame auto-execution marker.
export async function selectPhysicalTab(page,name){
 const tab=page.locator('[data-flex-tab="'+name+'"]');
 if(await tab.getAttribute('aria-selected')!=='true')await tab.click();
 await page.locator('.physical-flex-shell[data-active-tab="'+name+'"]').waitFor({state:'visible'});
}
export async function prepareProjectImport(page){
 if(await page.locator('.physical-flex-shell').count())await selectPhysicalTab(page,'Model');
}
export async function awaitPhysicalProject(page,name){
 await page.locator('.physical-flex-shell').waitFor({state:'visible'});
 await selectPhysicalTab(page,'Model');
 await page.waitForFunction(name=>document.querySelector('[data-portable-name]')?.value===name,name,{timeout:15000});
}
export async function capturePhysicalInputs(page,b,shot,open,{nozzle=false}={}){
 await selectPhysicalTab(page,'Model');
 await shot('geometry',page.locator('#n3d-svg'));
 const route=page.locator('[data-n3-section="route-editor"]');
 await open(route);await shot('nodes',route.locator('table').first());await shot('members',route.locator('table').nth(1));
 await selectPhysicalTab(page,'Properties');
 const comp=page.locator('[data-n3-section="components"]');
 for(const s of b.geometry.segments){
  await open(comp);const sel=comp.locator('[data-n3-setting="selectedComponentId"]');
  if(await sel.inputValue()!==s.id)await sel.selectOption(s.id);
  await open(comp);
  const declared=comp.locator('[data-n3-declared-member]');
  await declared.getByRole('heading',{name:'Declared member inputs — '+s.id,exact:true}).waitFor({state:'visible',timeout:15000});
  await shot('member-'+s.id,declared);
 }
 if(nozzle)await shot('declared-junction',page.locator('[data-n3-imported-junction="NZ"]'));
 await selectPhysicalTab(page,'Loads');
 const cases=page.locator('[data-n3-section="cases"]');await open(cases);
 await shot('case-input',cases.locator('[data-n3-captured-case-basis]'));
 if(Object.keys(b.baseSettings.nodeOverrides??{}).length)await shot('nodal-input',cases.locator('[data-n3-declared-nodal-actions]'));
 if(nozzle){const noz=cases.locator('[data-network-nozzle-definitions]');await open(noz);await shot('nozzle-input',noz.locator('[data-network-nozzles]'));}
}
export async function calculatePhysicalBenchmark(page){
 await page.locator('[data-flex-calculate]').click();
 await page.locator('.physical-flex-shell[data-active-tab="Results"]').waitFor({state:'visible'});
 await page.waitForFunction(()=>{const e=document.querySelector('[data-flex-record-toggle]');const status=document.querySelector('[data-flex-status]')?.textContent?.trim();return e&&!e.disabled&&status!=='Calculating';},null,{timeout:90000});
 const c=page.locator('[data-flex-case]');if(await c.inputValue()!=='BENCH')await c.selectOption('BENCH');
 const panel=page.locator('[data-n3-section="engineering-record"]');
 if(!await panel.count())await page.locator('[data-flex-record-toggle]').click();
 await panel.waitFor({state:'visible'});
 return panel;
}
