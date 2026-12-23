import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createEmptyIsoDoc, extricateRouteFromNode } from '../src/iso3d/isoRouteModel.js';
import { renderIso3dStripHtml } from '../pipetools/js/iso3d/isoCommandBar.js';
import { disposeIsoPdfExport, invalidateIsoPdfExport, renderIsoPdfNotice,
  toggleIsoPdfExport, validIsoPdfResult } from '../pipetools/js/iso3d/isoPdfExport.js';
import { pdfSettingsOverrides } from '../pipetools/js/iso3d/isoPdfSettings.js';
import { renderIsoPdfSettings } from '../pipetools/js/iso3d/isoPdfSettingsDialog.js';

const binary=new TextEncoder().encode('%PDF-1.4\n');
const receipt={pages:6,layoutClashes:0,qaFindings:8};

function fixture() {
  const doc=extricateRouteFromNode(createEmptyIsoDoc(),{axis:'+X',lengthMm:1000});
  const state={activeModule:'3D Iso Draw',iso3d:{doc,editMode:false}};
  const workers=[], downloads=[];
  const toggle=settings=>toggleIsoPdfExport(state,()=>{},{
    settings, download:url=>downloads.push(url),
    workerFactory:()=>{
      const worker={messages:[],postMessage(message){this.messages.push(message);},terminate(){this.ended=true;}};
      workers.push(worker);
      return worker;
    }
  });
  return {state,doc,workers,downloads,toggle};
}

test('Packaged extractor is the pinned review source archive and the button needs only a sketch',()=>{
  const archive=readFileSync(new URL('../pipetools/data/iso-pdf/uxml-iso-5.0.1.zip',import.meta.url));
  assert.equal(createHash('sha256').update(archive).digest('hex'),
    'debd095ede1988a17fd5a670fd5134130fde21af490c95023401f2531cf11b07');
  assert.match(renderIso3dStripHtml({doc:createEmptyIsoDoc()}),/data-iso-action="export-pdf"[^>]+disabled/);
  const {state}=fixture();
  assert.match(renderIso3dStripHtml(state.iso3d),/data-iso-action="export-pdf" aria-label="Export Isometric PDF"/);
  assert.match(renderIso3dStripHtml(state.iso3d),/aria-haspopup="dialog"/);
});

test('The export dialog exposes typed PDF style controls and builds only preset overrides',()=>{
  const dialog=renderIsoPdfSettings();
  for (const name of ['paper','quadrant','text.scale','dims.arrow_style','symbols.restraint_scale','solver.max_sheets']) {
    assert.ok(dialog.includes(`name="${name}"`),name);
  }
  const a3={width:16.5,height:11.7};
  assert.deepEqual(pdfSettingsOverrides(a3),{});
  assert.deepEqual(pdfSettingsOverrides({width:23.39,height:16.54,quadrant:'NW','text.scale':1.5,
    'dims.arrow_style':'|-|','symbols.restraint_scale':2,'solver.allow_multipage_split':false}),{
    sheet_size_in:[23.39,16.54],quadrant:'NW',text:{scale:1.5},dims:{arrow_style:'|-|'},
    symbols:{restraint_scale:2},solver:{allow_multipage_split:false}
  });
  assert.throws(()=>pdfSettingsOverrides({width:18,height:20}),/landscape sheet/);
  assert.throws(()=>pdfSettingsOverrides({...a3,'solver.max_sheets':2.5}),/Maximum sheets/);
  assert.throws(()=>pdfSettingsOverrides({...a3,'text.scale':Infinity}),/Text scale/);
  assert.throws(()=>pdfSettingsOverrides({...a3,quadrant:'<script>'}),/Isometric view/);
});

test('Vector PDF export uses the current UXML, progress, receipt and manual download link',async ()=>{
  const {state,doc,workers,downloads,toggle}=fixture();
  const settings={quadrant:'NW',text:{scale:1.5},solver:{max_sheets:4}};
  toggle(settings);
  const worker=workers[0], request=worker.messages[0];
  assert.match(request.xml,/schemaVersion="uxml-topology-v1"/);
  assert.deepEqual(request.settings,settings);
  assert.match(renderIso3dStripHtml(state.iso3d),/Cancel PDF export/);
  worker.onmessage({data:{id:request.id,phase:'Laying out isometric sheets…'}});
  assert.match(renderIsoPdfNotice(state.iso3d.pdfExport),/Laying out/);
  worker.onmessage({data:{id:request.id,receipt,bytes:binary}});
  assert.equal(downloads.length,1);
  const file=await fetch(downloads[0]);
  assert.equal(file.headers.get('Content-Type'),'application/pdf');
  assert.deepEqual(new Uint8Array(await file.arrayBuffer()),binary);
  const notice=renderIsoPdfNotice(state.iso3d.pdfExport);
  assert.match(notice,/6 sheets · 0 layout clashes · 8 QA findings/);
  assert.match(notice,/download="pipetools-isometric.pdf"/);
  assert.equal(state.iso3d.doc,doc);
  toggle();
  assert.equal(workers.length,1);
  assert.equal(worker.messages.length,2);
  assert.deepEqual(worker.messages[1].settings,{});
  disposeIsoPdfExport(state);
  assert.equal(worker.ended,true);
});

test('An invalid PDF, cancelled request or changed sketch never downloads a stale export',()=>{
  const {state,doc,workers,downloads,toggle}=fixture();
  assert.equal(validIsoPdfResult(binary,{...receipt,pages:0}),false);
  assert.equal(validIsoPdfResult(new TextEncoder().encode('not pdf'),receipt),false);
  toggle();
  const first=workers[0];
  first.onmessage({data:{id:first.messages[0].id,bytes:new Uint8Array(12),receipt}});
  assert.match(renderIsoPdfNotice(state.iso3d.pdfExport),/invalid PDF/);
  assert.equal(first.ended,true);

  toggle();
  const second=workers[1];
  toggle();
  second.onmessage({data:{id:second.messages[0].id,bytes:binary,receipt}});
  assert.match(renderIsoPdfNotice(state.iso3d.pdfExport),/cancelled/);
  assert.equal(second.ended,true);

  toggle();
  const third=workers[2];
  const next=extricateRouteFromNode(doc,{axis:'+Y',lengthMm:500});
  invalidateIsoPdfExport(state,next);
  third.onmessage({data:{id:third.messages[0].id,bytes:binary,receipt}});
  assert.equal(third.ended,true);
  assert.equal(state.iso3d.pdfExport,null);
  assert.deepEqual(downloads,[]);
});
