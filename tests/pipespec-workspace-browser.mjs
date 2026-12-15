import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {runSymbolMatrix} from './pipespec-symbol-matrix.mjs';
import {runR05bBrowser} from './pipespec-r05b-browser.mjs';
import {runMobileTouch} from './pipespec-mobile-touch.mjs';
import {runOwnerUiReview} from './pipespec-owner-ui.mjs';
import {runMountedProfileReview} from './pipespec-mounted-profile-review.mjs';
import {runProductionProfileReview,runRetryReview,runReadableDrawingReview} from './pipespec-profile-production.mjs';
import {runRackPresetTrace} from './section-designer-preset-trace.mjs';
import {runUniformDimensionWitness} from './pipespec-uniform-dimension-witness.mjs';
import {runReleaseConsistencyReview} from './pipespec-release-consistency.mjs';
import {runUiActionReview} from './pipespec-ui-action-review.mjs';
import {runCrossFamilyExportReview} from './pipespec-cross-family-export-review.mjs';
import {runStudioActionReview,runBundleLifecycleReview} from './pipetools-workspace-action-review.mjs';
import {runBundleToolbarReview} from './pipetools-bundle-toolbar-review.mjs';
import {runSpanSectionControlReview} from './pipetools-span-section-control-review.mjs';
import {runResponsiveCatalogReview} from './pipetools-responsive-catalog-review.mjs';
import {runAuditRemainderReview} from './pipetools-audit-remainder-review.mjs';
import {runPairedEngineeringReview} from './pipetools-paired-engineering-review.mjs';
import {runPreviewOnlyReview} from './preview-only-review.mjs';
import {runOwnerDefaultReview} from './pipespec-owner-default-review.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const siteRoot=path.resolve(root,process.env.PIPESPEC_SITE_ROOT||'.');
const mount=process.env.PIPESPEC_SITE_ROOT?'/PipeComponentData':'';
const failedRequests=[];
const out=process.env.PIPESPEC_TEST_DIR || path.join(root,'artifacts','pipespec-workspace');
await mkdir(out,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.css':'text/css','.png':'image/png'};
const server=createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://localhost');
  if(mount&&!u.pathname.startsWith(mount+'/'))throw Error('outside project mount');
  // The test harness is the sole checkout-only URL; runtime dependencies always come from the artifact.
  if(mount&&u.pathname===mount+'/tests/pipespec-symbol-matrix.html'){
   const bytes=await readFile(path.join(root,'tests/pipespec-symbol-matrix.html'));res.writeHead(200,{'Content-Type':'text/html'});res.end(bytes);return;
  }
  let file=path.resolve(siteRoot,'.'+decodeURIComponent(u.pathname.slice(mount.length)));
  if(file!==siteRoot&&!file.startsWith(siteRoot+path.sep))throw Error('invalid path');
  if(u.pathname.endsWith('/'))file=path.join(file,'index.html');
  const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(bytes);
 }catch{failedRequests.push(req.url);res.writeHead(404);res.end('Not Found');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true});
const results=[],browserErrors=[];
const origin='http://127.0.0.1:'+server.address().port+mount;
function intersects(a,b){return Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>1&&Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>1;}
async function checkSeparation(page,context){
 const host=page.locator('[data-pipespec-source-svg-host]');
 const hud=page.locator('#callout-panel');
 await host.waitFor({state:'visible'});
 if(!await hud.isVisible()&&await page.locator('[data-inspector-toggle]').isVisible())await page.locator('[data-inspector-toggle]').click();
 await hud.waitFor({state:'visible'});
 await page.waitForTimeout(250);
 const a=await host.boundingBox(),b=await hud.boundingBox();
 assert.ok(a&&b&&a.width>1&&a.height>1,context+' drawing bounds');
 assert.ok(!intersects(a,b),context+' drawing and HUD intersect');
 assert.equal(await host.evaluate(el=>getComputedStyle(el).overflow),'hidden');
 results.push({context,host:a,hud:b});
}
try{
 const context=await browser.newContext({viewport:{width:1440,height:900}});
 const page=await context.newPage();
 const pageErrors=[];
 page.on('pageerror',error=>pageErrors.push(error.message));
 await page.goto(origin+'/pipetools/index.html');
 if(mount){
  for(const asset of ['/src/db/reducerMatrixDimensions.js','/src/db/reducerMatrixOd.generated.js','/favicon.svg']){
   const response=await context.request.get(origin+asset);assert.equal(response.status(),200,asset);
  }
 }
 await page.locator('[data-pipespec-source-svg-host]').waitFor();
 assert.equal(await page.locator('#inspector-body .detail-provenance').count(),0,'default hidden');
 await page.locator('[data-module="Settings"]').click();
 await page.locator('[data-setting-field="showSourceEngineeringStatus"]').selectOption('true');
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('pipetools.ui.settings.v1'))?.showSourceEngineeringStatus===true);
 await page.locator('[data-module="PipeSpec DB"]').click();
 await page.locator('#inspector-body .detail-provenance').waitFor({state:'attached'});
 assert.equal(await page.locator('#inspector-panel').isVisible(),false,'Inspector default hidden');
 await page.locator('[data-inspector-toggle]').click();
 await page.locator('#inspector-body .detail-provenance').waitFor();
 // Exercise the actual global search and manual-filter path against the packaged site.
 const search=async(query,count)=>{
  await page.locator('#global-search').fill(query);
  await page.locator('#global-search').press('Enter');
  try {
   await page.waitForFunction(({query,count})=>{
    const pill=document.querySelector('.search-query-pill'),table=document.querySelector('#table-count');
    const visible=document.querySelectorAll('#table-frame tr[data-row-id]').length;
    // The table extends its initial 160-row window to keep a retained selection
    // visible. Assert both exact total and exact rendered count, not an arbitrary cap.
    const expected=visible<count?visible+'/'+count:count+' rows';
    return pill?.textContent.includes('"'+query+'"')&&pill.textContent.includes('· '+count+' match')&&
      table?.textContent.startsWith(expected)&&visible>=Math.min(count,160)&&visible<=count;
   },{query,count});
  }catch(error){
   console.error('SEARCH_WITNESS',JSON.stringify(await page.evaluate(()=>({
    pill:document.querySelector('.search-query-pill')?.textContent,
    table:document.querySelector('#table-count')?.textContent,
    rendered:document.querySelectorAll('#table-frame tr[data-row-id]').length,
    selected:document.querySelector('#table-frame tr.selected')?.dataset.rowId
   }))));
   throw error;
  }
 };
 await search('PIPE DN 15',18);
 await search('PIPE DN150',18);
 await search('QZXUNKNOWN',0);
 await search('HALF COUPLING',60);
 await search('SPECTACLE BLIND',222);
 await search('FITTING BW',4991);
 await search('SWAGE NIPPLE',508);
 await page.waitForFunction(()=>document.querySelector('#source-svg-body [data-original-dxf="FswaReference"] [data-original-source="Fswa2"]'));
 assert.equal(await page.locator('#source-svg-body [data-original-source]').count(),2);
 await search('FITTING NIPPLE',60);
 await page.waitForFunction(()=>document.querySelector('#source-svg-body [data-original-dxf="Fswa3"]'));
 await search('STUB END',126);
 await search('SHORT RADIUS ELBOW',311);
 await search('LONG RADIUS RETURN',345);
 const verifyIdentity=async(expected)=>{
  const group=page.locator('#source-svg-body svg [data-selected-drawing-identity]');
  await page.waitForFunction(()=>{const selected=document.querySelector('#table-frame tr.selected'),g=document.querySelector('#source-svg-body svg [data-selected-drawing-identity]');return selected&&g&&g.dataset.rowId===selected.dataset.rowId;});
  for(const fragment of expected)assert.ok((await group.textContent()).includes(fragment),fragment);
  const geometry=await group.evaluate(g=>{
   const svg=g.ownerSVGElement,b=g.getBBox(),v=svg.viewBox.baseVal,original=svg.dataset.selectedDrawingOriginalViewBox.split(' ').map(Number);
   return {within:b.x>=v.x-.01&&b.x+b.width<=v.x+v.width+.01&&b.y>=v.y-.01&&b.y+b.height<=v.y+v.height+.01,above:b.y+b.height<=original[1]+.01};
  });
  assert.ok(geometry.within&&geometry.above,'identity must not clip or cover original drawing');
 };
 const witness=page.locator('#table-frame tr[data-row-id="FITTING|RETURN_180_LR|NPS0+1/2|SCH10|METRIC"]');
 await witness.click();
 await page.waitForFunction(()=>document.querySelector('#source-svg-body [data-original-dxf="Ftbw3"] [data-pipetools-fact-path="dimensions.sourceTotalMm"]'));
 for(const [path,value] of [['centerToEndMm','38 mm'],['flatToBackMm','48 mm'],['sourceTotalMm','76 mm']]){
  const label=page.locator('#source-svg-body [data-pipetools-fact-path="dimensions.'+path+'"]').first();
  assert.ok((await label.textContent()).includes(value),path);
 }
 await verifyIdentity(['RETURN 180 LR','NPS 1/2','SCH 10','BUTTWELD']);
 assert.ok((await page.locator('#inspector-body').textContent()).includes('RETURN_180_LR'));
 assert.ok((await page.locator('#db-health-chip').textContent()).includes('DXF 13472/13512'));
 assert.ok((await page.locator('[data-db-coverage-scope]').textContent()).includes('not all original source combinations or engineering completeness'));
 await page.locator('#inspector-body .detail-provenance summary').click();
 const overlaps=await page.locator('#inspector-body .detail-row').evaluateAll(nodes=>{const visible=nodes.filter(n=>n.getClientRects().length&&n.getBoundingClientRect().height>0);return visible.slice(1).filter((n,i)=>n.getBoundingClientRect().top<visible[i].getBoundingClientRect().bottom-1).length;});
 assert.equal(overlaps,0,'inspector warning rows must not overlap');
 await page.locator('#inspector-body .detail-provenance summary').click();
 await search('SHORT RADIUS RETURN',311);
 const returnSelection=await page.locator('#table-frame tr.selected').getAttribute('data-row-id');
 assert.ok(returnSelection?.includes('RETURN_180_SR'));
 await search('RETURN',656);
 assert.equal(await page.locator('#table-frame tr.selected').getAttribute('data-row-id'),returnSelection,'aggregate search retains existing valid selected return');
 await search('SHORT STUB END SCH 40S',21);
 await search('LONG STUB END SCH 40S',21);
 await search('SQUARE HEAD PLUG',24);
 await page.waitForFunction(()=>document.querySelector('#source-svg-body [data-original-dxf="Ftsc9"] [data-pipetools-fact-path="dimensions.headWidthMm"]'));
 await search('HEX HEAD BUSHING',24);
 await page.waitForFunction(()=>document.querySelector('#source-svg-body [data-original-dxf="Ftsc12"] [data-pipetools-fact-path="dimensions.acrossFlatsMm"]'));
 await search('FLUSH BUSHING',24);
 await page.waitForFunction(()=>document.querySelector('#source-svg-body [data-original-dxf="Ftsc13"]'));
 await page.locator('[data-inspector-close]').click();
 await search('BALL 10" FL RF 1500#',1);
 await verifyIdentity(['BALL','NPS 10','Class 1500','Facing RF']);
 const ballList=page.locator('#callout-panel');await ballList.waitFor();
 assert.ok((await ballList.textContent()).includes('991 mm'));assert.ok((await ballList.textContent()).includes('784 kg'));
 const weightText=page.locator('[data-selected-drawing-weight]');await weightText.first().waitFor();
 assert.match((await weightText.allTextContents()).join(' ').replace(/\s+/g,' '),/Weight: 784 kg/);
 assert.equal(await weightText.first().getAttribute('data-weight-raw-value'),'784');
 const type=await page.locator('[data-selected-drawing-identity]').evaluate(g=>JSON.parse(g.dataset.identityTypography));
 assert.ok(type.actualPx>0&&type.family&&type.weight,'measured shared identity typography');
 const identityStyle=await page.locator('[data-selected-drawing-identity] text').first().evaluate(n=>({family:getComputedStyle(n).fontFamily,weight:getComputedStyle(n).fontWeight}));
 const dimensionStyle=await page.locator('#source-svg-body [data-pipetools-fact-path="dimensions.faceToFaceRfMm"]').first().evaluate(n=>({family:getComputedStyle(n).fontFamily,weight:getComputedStyle(n).fontWeight}));
 assert.deepEqual(identityStyle,dimensionStyle,'auto identity uses actual native dimension face and weight');
 const titleBounds=await page.locator('[data-selected-drawing-identity]').evaluate(g=>{const b=g.getBBox(),v=g.ownerSVGElement.viewBox.baseVal,original=g.ownerSVGElement.dataset.selectedDrawingOriginalViewBox.split(' ').map(Number);return {within:b.x>=v.x-.01&&b.x+b.width<=v.x+v.width+.01&&b.y>=v.y-.01&&b.y+b.height<=original[1]+.01};});
 assert.ok(titleBounds.within,'identity and weight stay within dedicated sheet margin');
 assert.equal(await ballList.locator('input,select,[data-spec-browser-tools]').count(),0);
 assert.equal(await page.locator('#inspector-panel').isVisible(),false);
 assert.ok(Math.abs((await ballList.boundingBox()).width-375)<2,'1.5x old Inspector width');
 await page.screenshot({path:path.join(out,'PR42-ball-10-class1500-RF.png')});
 await search('BALL 2" FL RF 300#',1);
 await verifyIdentity(['BALL','NPS 2','Class 300','Facing RF']);
 await search('BALL 2" BW 300#',1);
 await page.waitForFunction(()=>document.querySelector('#source-svg-body [data-original-dxf="Vlbw3"]'));
 assert.ok((await page.locator('[data-pipespec-source-svg-host]').getAttribute('data-source-drawing-description')).includes('reference drawing'));
 await verifyIdentity(['BALL','NPS 2','Class 300','BUTTWELD']);
 assert.match(await page.locator('[data-selected-drawing-identity]').getAttribute('data-source-mode'),/reference drawing/i);
 await search('PSV',38);
 await search('PSV 1x2 150#',1);
 const psvTitle=await page.locator('#source-svg-title').textContent();
 assert.ok(psvTitle.includes('Inlet NPS 1')&&psvTitle.includes('Outlet NPS 2')&&psvTitle.includes('Class 150'));
 await page.waitForFunction(()=>document.querySelector('#source-svg-body [data-psv-source-sheet]'));
 await verifyIdentity(['Inlet NPS 1','Outlet NPS 2','Class 150']);
 assert.match(await page.locator('[data-selected-drawing-identity]').getAttribute('data-source-mode'),/Source facts only/i);
 assert.ok((await page.locator('#inspector-body').textContent()).includes('PSV connection and physical endpoints are not established'));
 assert.ok((await page.locator('#inspector-body').textContent()).includes('Source / runtime status'));
 await search('PADDLE BLANK',110);
 await page.waitForFunction(()=>document.querySelector('#source-svg-body [data-original-dxf="Blnu2Blank"]'));
 await search('PADDLE SPACER',110);
 await page.waitForFunction(()=>document.querySelector('#source-svg-body [data-original-dxf="Blnu2Spacer"]'));
 await search('LATROLET',22);
 await page.waitForFunction(()=>document.querySelector('#source-svg-body [data-original-dxf="Wbol3"]'));
 await search('ELBOLET 6000#',7);
 await search('GATE 22" FL 300#',1);
 await page.waitForFunction(()=>document.querySelector('[data-valve-alternate-review]'));
 const altReview=page.locator('[data-valve-alternate-review]');
 assert.ok((await altReview.textContent()).includes('not active dimensions'));
 assert.ok((await altReview.textContent()).includes('1650 kg'));
 assert.ok((await altReview.textContent()).includes('RF-F/F: 43 (raw source)'));
 await search('GATE 8" FL 300#',1);
 await page.waitForFunction(()=>!document.querySelector('[data-valve-alternate-review]'));
 // Source-backed property paths agree across the real table, inspector, dock and native drawing.
 await search('GATE 1/2" FL 300#',1);
 const gatePath='dimensions.faceToFaceRfMm';
 await page.waitForFunction(p=>document.querySelector('#source-svg-body [data-pipetools-fact-path="'+p+'"]'),gatePath);
 for(const selector of ['#table-frame tr.selected','#inspector-body','#callout-panel']){
  const item=page.locator(selector+' [data-fact-path="'+gatePath+'"]').first();
  assert.ok((await item.textContent()).includes('140 mm'),selector+' RF F2F');
 }
 assert.ok((await page.locator('#inspector-body').textContent()).includes('Alternative construction'));
 await search('BUTTERFLY WAFER',35);
 const butterfly=page.locator('#table-frame tr[data-row-id="VALVE|BUTTERFLY_WAFER|WAFER|NPS20|CL300|NA"]');
 await butterfly.click();
 await verifyIdentity(['BUTTERFLY WAFER','NPS 20','Class 300']);
 await page.waitForFunction(()=>document.querySelector('#source-svg-body [data-source-dimension-geometry="Vlfl7:Body width"]'));
 for(const [fact,value] of [['innerDiaMm','461 mm'],['bodyWidthMm','584 mm'],['faceToFaceMm','159 mm']]){
  assert.ok((await page.locator('#source-svg-body svg [data-pipetools-fact-path="dimensions.'+fact+'"]').first().textContent()).includes(value),fact);
 }
 await search('WAFER CHECK 1 1/2" 150#',1);
 await verifyIdentity(['WAFER CHECK','NPS 1 1/2','Class 150','End WAFER']);
 await page.waitForFunction(()=>document.querySelector('#inspector-body [data-fact-path="dimensions.boltLengthMm"]'));
 for(const [p,v] of [['dimensions.boltLengthMm','127 mm'],['dimensions.boltDiaMm','14 mm'],['dimensions.boltDiaUnc','1/2 in']]){
  for(const selector of ['#inspector-body','#callout-panel'])assert.ok((await page.locator(selector+' [data-fact-path="'+p+'"]').first().textContent()).includes(v));
 }
 assert.equal(await page.locator('#inspector-body [data-fact-path="dimensions.innerDiaMm"] [data-copy-raw]').getAttribute('data-copy-raw'),'48.41875');
 results.push({context:'engineering-property-witnesses',gate:'140 mm',waferBolting:3,rawCopy:'48.41875'});
 await page.locator('.card-btn[data-group="component"][data-card="FLANGE"]').click();
 await page.waitForFunction(()=>document.querySelector('#table-title')?.textContent.includes('Flange'));
 await page.locator('[data-group="facing"][data-card="RF"]').click();
 await page.waitForFunction(()=>document.querySelector('[data-group="facing"][data-card="RF"]')?.classList.contains('active'));
 results.push({context:'engineering-search-and-facing',queries:6,flangeFacing:'RF'});
 // Real owner case: selected WN RF diameter must not change the drawing scale or font.
 await page.locator('[data-group="subtype"][data-card="WN"]').click();
 await page.locator('[data-group="classRating"][data-card="1500"]').click();
 const ownerRow=page.locator('#table-frame tr[data-row-id="FLANGE|WN|NPS0+1/2|CL1500|METRIC"]');
 await ownerRow.click();
 await page.waitForFunction(()=>document.querySelector('#source-svg-panel [data-selected-drawing-identity]')?.dataset.rowId===document.querySelector('#table-frame tr.selected')?.dataset.rowId);
 await page.locator('[data-detail-action="open-drawing-specs"]').click();
 const rf=page.locator('#callout-panel [data-spec-entry]').filter({has:page.locator('.callout-label',{hasText:/^RF dia/})}).first();
 await rf.waitFor();assert.match(await rf.textContent(),/34\.9 mm/);
 await page.locator('[data-drawing-more] summary').click();
 await page.locator('[data-native-dimension-size]').selectOption('auto');
 await page.locator('[data-label-spread-mode]').selectOption('spread');
 await page.locator('[data-drawing-more] summary').click();
 await page.locator('[data-detail-action="svg-fit"]').click();
 const typographySnapshot=()=>page.locator('#source-svg-panel').evaluate(p=>{
  const svg=p.querySelector('[data-dxf-symbol-svg]');
  return {scale:p.dataset.svgScale,viewBox:svg.getAttribute('viewBox'),labels:[...svg.querySelectorAll('text')].filter(n=>getComputedStyle(n).display!=='none'&&getComputedStyle(n).opacity!=='0').map(n=>{const c=getComputedStyle(n),b=n.getBBox(),m=n.getScreenCTM();return [n.textContent,c.fontFamily,c.fontSize,c.fontWeight,c.strokeWidth,b.height*Math.hypot(m.c,m.d)];})};
 });
 await page.waitForTimeout(250);
 const beforeLocate=await typographySnapshot();
 await rf.locator('.callout-label').click();assert.deepEqual(await typographySnapshot(),beforeLocate);
 await rf.locator('[data-focus-fact]').click();assert.deepEqual(await typographySnapshot(),beforeLocate);
 assert.equal(await rf.getAttribute('data-selected-spec'),'true');
 assert.ok(await page.locator('#source-svg-panel text[data-selected-spec="true"]').count()>0);
 await page.screenshot({path:path.join(out,'WN-RF-callout-stable.png')});
 await page.locator('[data-clear-filters]').click();

 assert.ok(await page.locator('#dashboard-zone .card-btn[data-card="SUPPORT"]').isDisabled());
 assert.ok(await page.locator('#db-health-chip [data-card="SUPPORT"]').isDisabled());
 const families=['PIPE','VALVE','FLANGE','FITTING','GASKET','LINE_BLANK','REDUCER','OLET'];
 for(const family of families){
  await page.locator('.card-btn[data-group="component"][data-card="'+family+'"]').click();
  await page.waitForFunction(f=>document.querySelector('.compact-db-summary strong')?.textContent.startsWith(f),family);
  await page.waitForFunction(()=>!!document.querySelector('[data-pipespec-source-svg-host] svg, [data-pipespec-source-svg-host] img, [data-pipespec-source-svg-host] .svg-unavailable'));
  await checkSeparation(page,'desktop:'+family);
  const typeButtons=await page.locator('[data-group="subtype"][data-card]:not([data-card=""])').evaluateAll(nodes=>nodes.map(n=>n.dataset.card));
  assert.ok(typeButtons.length, family+' no subtype buttons');
  for(const type of typeButtons){
   await page.locator('[data-group="subtype"][data-card="'+type+'"]').click();
   await page.waitForFunction(t=>Array.from(document.querySelectorAll('[data-group="subtype"].active')).some(b=>b.dataset.card===t)&&document.querySelectorAll('#table-frame tr[data-row-id]').length>0,type);
  }
  await page.locator('[data-group="subtype"][data-card=""]').click();
  await page.waitForFunction(()=>document.querySelector('[data-group="subtype"][data-card=""].active')&&document.querySelectorAll('#table-frame tr[data-row-id]').length>0);
  results.push({context:'all-subtypes:'+family,types:typeButtons});
  if(family==='FITTING'){
   await page.locator('[data-group="endType"][data-card="BUTTWELD"]').click();
   await page.waitForFunction(()=>document.querySelector('#table-count')?.textContent.startsWith('160/4991'));
   await page.locator('[data-group="subtype"][data-card="TEE_REDUCING"]').click();
   await page.waitForFunction(()=>document.querySelector('#table-count')?.textContent.startsWith('160/2050'));
   await page.locator('select[data-group="nps"]').selectOption('0+1/2x0+1/4');
   await page.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0&&document.querySelector('#table-count')?.textContent.includes('rows'));
   await page.locator('[data-clear-filters]').click();
   await page.waitForFunction(()=>document.querySelector('#table-count')?.textContent.startsWith('160/6165'));
  }
  if(family==='VALVE'){
   await page.locator('[data-group="subtype"][data-card="BUTTERFLY_LUG"]').click();
   await page.locator('[data-group="endType"][data-card="LUG"]').click();
   await page.locator('[data-group="facing"][data-card="RF"]').click();
   await page.waitForFunction(()=>document.querySelector('[data-group="facing"][data-card="RF"].active')&&document.querySelectorAll('#table-frame tr[data-row-id]').length===35);
   await page.locator('[data-clear-filters]').click();
   await page.waitForFunction(()=>document.querySelector('#table-count')?.textContent.startsWith('160/974'));
  }
  if(family==='PIPE'){
   await page.locator('[data-engineering-section="Pipe1"]').waitFor();
   await page.locator('[data-detail-action="svg-fit"]').click();
   const evidence=await page.locator('[data-engineering-section="Pipe1"]').evaluate(svg=>{
    const outer=svg.querySelector('[data-section-outer]'),inner=svg.querySelector('[data-section-inner]');
    const labels=[...svg.querySelectorAll('[data-section-fact]')].map(n=>({fact:n.dataset.sectionFact,text:n.textContent,box:n.getBoundingClientRect().toJSON()}));
    return {outer:outer&&Number(outer.getAttribute('r')),inner:inner&&Number(inner.getAttribute('r')),labels,viewBox:svg.getAttribute('viewBox')};
   });
   assert.ok(evidence.outer===null||evidence.outer>0);
   assert.ok(evidence.labels.length||evidence.outer===null);
   for(let i=0;i<evidence.labels.length;i++)for(let j=i+1;j<evidence.labels.length;j++){
    const a=evidence.labels[i].box,b=evidence.labels[j].box;
    assert.ok(!intersects(a,b),'Pipe dimension texts overlap: '+evidence.labels[i].text+' / '+evidence.labels[j].text);
   }
   const sizeControl=page.locator('[data-native-dimension-size]');
   await page.locator('[data-drawing-more] summary').click();
   await page.locator('[data-detail-action="svg-focus-dimension"]').click();
   assert.equal(await page.locator('#source-svg-panel').getAttribute('data-svg-view-mode'),'manual');
   assert.match(await page.locator('#source-svg-panel [data-detail-status]').textContent(),/Dimension 1\//);
   await page.locator('[data-detail-action="svg-fit"]').click();
   assert.equal(await page.locator('#source-svg-panel').getAttribute('data-svg-view-mode'),'auto');
   const geometrySignature=()=>page.locator('[data-engineering-section="Pipe1"]').evaluate(svg=>({
    body:[...svg.querySelectorAll('circle,line,polygon')].map(n=>[n.tagName,n.getAttribute('x1'),n.getAttribute('y1'),n.getAttribute('x2'),n.getAttribute('y2'),n.getAttribute('cx'),n.getAttribute('cy'),n.getAttribute('r'),n.getAttribute('points')]),
    labels:[...svg.querySelectorAll('text[data-pipetools-source-backed="true"]')].map(n=>[n.textContent,n.getAttribute('x'),n.getAttribute('y'),n.getAttribute('data-pipetools-fact-path')])
   }));
   const geometryBefore=await geometrySignature();
   if(!await page.locator('[data-drawing-more]').evaluate(n=>n.open))await page.locator('[data-drawing-more] > summary').click();
   await sizeControl.selectOption('original');
   await sizeControl.selectOption('20');
   assert.deepEqual(await geometrySignature(),geometryBefore,'font preference must preserve engineering geometry and anchors');
   assert.equal(await page.evaluate(()=>localStorage.getItem('pipetools.nativeDimensionSize.v1')),'20');
   await sizeControl.selectOption('uniform');
   assert.deepEqual(await geometrySignature(),geometryBefore,'uniform typography must preserve geometry and source label identity');
   assert.equal(await page.evaluate(()=>localStorage.getItem('pipetools.nativeDimensionSize.v1')),'uniform');
   await page.locator('[data-native-dimension-family]').selectOption('Verdana');
   await page.locator('[data-native-dimension-weight]').selectOption('400');
   assert.deepEqual(await geometrySignature(),geometryBefore,'font family and weight must preserve geometry');
   assert.equal(await page.evaluate(()=>localStorage.getItem('pipetools.nativeDimensionFamily.v1')),'Verdana');
   assert.equal(await page.evaluate(()=>localStorage.getItem('pipetools.nativeDimensionWeight.v1')),'400');
   await page.locator('[data-native-dimension-family]').selectOption('ui');
   await page.locator('[data-native-dimension-weight]').selectOption('600');
   await sizeControl.selectOption('auto');
   await page.locator('[data-drawing-more] summary').click();
   await page.locator('[data-detail-action="svg-zoom-in"]').click();
   const savedScale=await page.locator('#source-svg-panel').getAttribute('data-svg-scale');
   assert.ok(Number(savedScale)>0);
   const storage=await page.evaluate(()=>{const row=document.querySelector('#source-svg-body svg[data-selected-row-id]').dataset.selectedRowId;return JSON.parse(localStorage.getItem('pipetools.dxf.lastSvgView.v1'))?.views?.['Pipe1|row='+encodeURIComponent(row)];});
   assert.equal(storage?.viewVersion,'source-section-v1');
   assert.equal(String(storage.scale),savedScale);
   await page.locator('[data-detail-action="svg-fit"]').click();
   results.push({context:'pipe-dimension-geometry',...evidence});
   await page.screenshot({path:path.join(out,'PIPE-dimensions-fit.png')});
  }
  if(family==='GASKET'){
   const section=page.locator('[data-engineering-section="Gflt1"]');
   if(await section.count()){
    const labels=await section.locator('[data-section-fact]').allTextContents();
    assert.ok(labels.some(x=>x.startsWith('OD Ø'))&&labels.some(x=>x.startsWith('ID Ø')));
    results.push({context:'flat-gasket-native-dimensions',labels});
   }
  }
  await page.locator('[data-detail-action="svg-zoom-in"]').click();
  await checkSeparation(page,'zoom:'+family);
  await page.screenshot({path:path.join(out,family+'.png')});
 }
 const splitter=page.locator('.pipespec-splitter');
 const table=page.locator('#pipespec-workspace .table-panel');
 const before=await table.boundingBox();
 const bar=await splitter.boundingBox();assert.ok(bar);
 await page.mouse.move(bar.x+bar.width/2,bar.y+bar.height/2);await page.mouse.down();await page.mouse.move(bar.x+65,bar.y+bar.height/2,{steps:5});await page.mouse.up();
 const after=await table.boundingBox();assert.ok(after.width>before.width+15,'drag does not resize table');
 await splitter.focus();await page.keyboard.press('ArrowLeft');
 const keyboard=await table.boundingBox();assert.ok(keyboard.width<after.width,'keyboard resize');
 await page.reload();await page.locator('[data-pipespec-source-svg-host]').waitFor();
 const restored=await table.boundingBox();assert.ok(Math.abs(restored.width-keyboard.width)<5,'split ratio did not persist');
 await page.setViewportSize({width:1024,height:768});await checkSeparation(page,'tablet');
 await page.setViewportSize({width:390,height:844});
 await page.locator('#table-frame tr.selected').click();
 const drawingTab=page.locator('[data-mobile-pane-btn="drawing"]');if(await drawingTab.isVisible())await drawingTab.click();
 await checkSeparation(page,'mobile');
 const mobileHost=page.locator('[data-pipespec-source-svg-host]'),mobileHud=page.locator('#callout-panel');
 const mobilePanel=page.locator('#source-svg-panel');
 await page.locator('[data-detail-action="svg-focus-dimension"]').click();
 assert.equal(await mobilePanel.getAttribute('data-svg-view-mode'),'manual');
 assert.match(await mobilePanel.locator('[data-detail-status]').textContent(),/Dimension [0-9]+\//);
 await page.locator('[data-detail-action="svg-fit"]').click();
 const typography=await mobileHost.locator('[data-dxf-symbol-svg]').evaluate(svg=>JSON.parse(svg.dataset.nativeTextLayout));
 const toolbarPx=await page.locator('[data-native-dimension-size]').evaluate(n=>parseFloat(getComputedStyle(n).fontSize));
 assert.ok(Math.abs(typography.targetPx-(toolbarPx+2*4/3))<.001,'actual mobile toolbar plus 2pt target');
 const openHost=await mobileHost.boundingBox();
 const hudBox=await mobileHud.boundingBox(),panelBox=await mobilePanel.boundingBox();
 assert.ok(hudBox.y>=openHost.y+openHost.height-1,'mobile HUD below drawing');
 assert.ok(hudBox.y>=panelBox.y+panelBox.height-2,'mobile Callouts follow drawing panel');
 await page.locator('[data-detail-action="svg-zoom-in"]').click();
 const manualScale=await mobilePanel.getAttribute('data-svg-scale');
 await page.locator('[data-detail-action="open-drawing-specs"]').click();await page.waitForTimeout(250);
 const closedHost=await mobileHost.boundingBox();
 assert.ok(Math.abs(openHost.height-closedHost.height)<2,'HUD toggle changed mobile drawing height');
 assert.equal(await mobilePanel.getAttribute('data-svg-scale'),manualScale,'HUD toggle reset manual zoom');
 await page.setViewportSize({width:420,height:844});await page.waitForTimeout(250);
 assert.equal(await mobilePanel.getAttribute('data-svg-scale'),manualScale,'resize reset manual zoom');
 await page.locator('[data-detail-action="svg-fit"]').click();
 assert.equal(await mobilePanel.getAttribute('data-svg-view-mode'),'auto');
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);
 assert.equal(await mobilePanel.getAttribute('data-svg-view-mode'),'auto');
 results.push({context:'mobile-adaptive',typography,toolbarPx,openHost,closedHost,manualScale});
 await page.locator('[data-detail-action="open-drawing-specs"]').click();
 await checkSeparation(page,'mobile-restored');
 assert.equal(await splitter.isVisible(),false);
 await page.screenshot({path:path.join(out,'mobile.png'),fullPage:true});
 const mobileSize=page.locator('[data-native-dimension-size]');
 await page.locator('[data-drawing-more] summary').click();await mobileSize.selectOption('uniform');await page.locator('[data-drawing-more] summary').click();
 for(const width of [320,375,390,430]){
  await page.setViewportSize({width,height:844});
  await page.waitForTimeout(250);
  const selection=await page.locator('[data-mobile-selection-summary]').textContent();
  const listTab=page.locator('[data-mobile-pane-btn="list"]'),detailTab=page.locator('[data-mobile-pane-btn="details"]');
  await listTab.click();assert.equal(await listTab.getAttribute('aria-selected'),'true');
  const filter=page.locator('[data-mobile-filters-toggle]');
  await filter.click();assert.equal(await filter.getAttribute('aria-expanded'),'true');
  const sheet=page.locator('.strip.filter-strip');
  assert.ok(await sheet.isVisible(),'mobile filter sheet visible');
  await page.screenshot({path:path.join(out,'mobile-filter-sheet-'+width+'.png')});
  await sheet.locator('[data-mobile-filter-close]').click();
  assert.equal(await filter.getAttribute('aria-expanded'),'false');
  await detailTab.click();assert.equal(await detailTab.getAttribute('aria-selected'),'true');
  await drawingTab.click();assert.equal(await drawingTab.getAttribute('aria-selected'),'true');
  assert.equal(await page.locator('[data-mobile-selection-summary]').textContent(),selection);
  const measurements=await mobileHost.locator('[data-dxf-symbol-svg]').evaluate(svg=>({layout:JSON.parse(svg.dataset.nativeTextLayout||'null'),width:svg.getBoundingClientRect().width}));
  const expanded=page.locator('[data-mobile-expand-drawing]');
  await expanded.click();
  assert.equal(await expanded.getAttribute('aria-pressed'),'true');
  const panelRect=await mobilePanel.boundingBox();assert.ok(panelRect.width>=width-3,'expanded drawing width');
  assert.equal(await mobilePanel.locator('[data-mobile-dimension-reader],[data-drawing-diagnostics],[data-source-svg-coordinates],[data-dimension-reader-mode]').count(),0);
   await mobilePanel.locator('[data-detail-action="svg-focus-dimension"]').click();
   assert.match(await mobilePanel.locator('[data-detail-status]').textContent(),/Dimension [0-9]+\//);
   await page.screenshot({path:path.join(out,'mobile-expanded-'+width+'.png')});
  await page.keyboard.press('Escape');assert.equal(await expanded.getAttribute('aria-pressed'),'false');
  results.push({context:'mobile-uniform',width,...measurements});
  await page.screenshot({path:path.join(out,'mobile-uniform-'+width+'.png'),fullPage:true});
 }
 await page.locator('[data-drawing-more] summary').click();await mobileSize.selectOption('auto');await page.locator('[data-drawing-more] summary').click();
 await page.locator('[data-mobile-pane-btn="list"]').click();
 await page.locator('#dashboard-zone .card-btn[data-group="component"][data-card="FLANGE"]').click();
 const refs=page.locator('[data-catalog-source-references]');
 await refs.locator(':scope > summary').click();
 const selector=refs.locator('[data-reference-table]');
 await selector.selectOption('BS10_D');assert.match(await refs.locator('thead').textContent(),/BS10 Table D/);assert.equal(await refs.locator('tbody tr').count(),48);assert.match(await refs.locator('tbody tr').first().textContent(),/0\.51600378/);
 await selector.selectOption('API6B_2000');assert.match(await refs.locator('thead').textContent(),/API6b 2000psi/);assert.equal(await refs.locator('tbody tr').count(),11);
 await selector.selectOption('FLOM_FLG300');
 assert.ok(await refs.locator('tbody tr').count()===32);
 assert.match(await refs.locator('tbody').textContent(),/56\.54/);
 await page.screenshot({path:path.join(out,'flom-source-reference-mobile.png'),fullPage:true});
 await page.locator('#dashboard-zone .card-btn[data-group="component"][data-card="OLET"]').click();
 const branchRefs=page.locator('[data-catalog-source-references][data-reference-family="OLET"]');
 await branchRefs.locator(':scope > summary').click();
 const branchSelect=branchRefs.locator('[data-reference-table]');
 await branchSelect.waitFor();assert.equal(await branchSelect.locator('option').count(),56);
 await branchSelect.selectOption('Wbol/Elboflange150');assert.match(await branchRefs.locator('tbody').textContent(),/Lth sch 160 - XXS/);
 await branchSelect.selectOption('Wbpi/Wbpi1_STD');assert.match(await branchRefs.locator('tbody').textContent(),/9\.2456/);
 await page.screenshot({path:path.join(out,'branch-source-reference-mobile.png'),fullPage:true});
 assert.deepEqual(pageErrors, [], 'PipeTools runtime exceptions');
 if(mount){
  for(const entry of ['/studio/index.html','/spl2-bundle/spl2_master.html']){
   const probe=await context.newPage(),errors=[];
   probe.on('pageerror',error=>errors.push(error.message));
   const response=await probe.goto(origin+entry);
   assert.equal(response.status(),200,entry);
   if(entry.startsWith('/studio'))await probe.locator('#category-tabs button').first().waitFor({state:'attached'});
   else await probe.waitForFunction(()=>document.readyState==='complete');
   const icon=await probe.locator('link[rel="icon"]').getAttribute('href');
   assert.equal((await context.request.get(new URL(icon,probe.url()).href)).status(),200,entry+' favicon');
   assert.deepEqual(errors,[],entry+' runtime exceptions');
   await probe.close();
  }
 }
 await context.close();
}catch(error){browserErrors.push('workspace: '+error.stack);console.error(error);}
try{
 // Engineering comparison is advisory, not a new release gate.
 try{await runPairedEngineeringReview(browser,origin,out,root);}catch(error){console.error('R07 B5 numerical comparison advisory:',error);}
 try{await runAuditRemainderReview(browser,origin,out);}catch(error){console.error('R07 B6 residual audit advisory:',error);}
 for(const [name,run] of [['Preview-only shared header',runPreviewOnlyReview],['Owner drawing defaults and module order',runOwnerDefaultReview],['R03 drawing action review',runUiActionReview],['R06 cross-family export',runCrossFamilyExportReview],['R04 Studio actions',runStudioActionReview],['R04 Bundle lifecycle',runBundleLifecycleReview],['R07 B2 Bundle toolbar and workspace',runBundleToolbarReview],['R07 B3 Span and Section controls',runSpanSectionControlReview],['R07 B4 responsive catalog',runResponsiveCatalogReview],['packaged release module identity',runReleaseConsistencyReview],['three actual owner typography witnesses',runUniformDimensionWitness],['whole drawing readability',runReadableDrawingReview],['symbol matrix',runSymbolMatrix],['R05b browser',runR05bBrowser],['mobile touch',runMobileTouch],['owner UI review',runOwnerUiReview],['mounted profile review',runMountedProfileReview],['R68 drawing retry',runRetryReview],['R67 production profiles',runProductionProfileReview]]){
  try{await run(browser,origin,out);}catch(error){browserErrors.push(name+': '+error.stack);console.error(error);}
 }
 try{await runRackPresetTrace(browser,origin,out);}catch(error){console.error('R72 rack trace advisory',error);}
 assert.deepEqual(failedRequests, [], 'Unexpected artifact requests: '+failedRequests.join(', '));
 assert.deepEqual(browserErrors,[],'Independent browser scenarios must all complete');
}finally{
 await writeFile(path.join(out,'layout-results.json'),JSON.stringify(results,null,2));
 await browser.close();server.close();
}
