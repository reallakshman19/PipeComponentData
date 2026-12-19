import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { fromIsoUxmlXml, isoDocToPipingAdapterGraph, parseIsoUxmlGraph, toIsoPipingAdapterUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { isoTableEditTargets, isoTableFillDraft, planIsoTableEdit } from '../src/iso3d/isoModelTableEdit.js';
import { createEmptyIsoDoc, extricateRouteFromNode, undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { isoLineNo, isoPieceRating, planIsoDesignations } from '../src/iso3d/isoDesignations.js';
import { isoModelTableRows } from '../pipetools/js/iso3d/isoModelTableRows.js';
import { bindIsoDesignationControls, renderIsoLineProperties } from '../pipetools/js/iso3d/isoDesignationControls.js';

const wt = fs.readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8');
const source = parseIsoUxmlGraph(wt);
const bySeg = (doc,id)=>doc.segments.find(s=>s.id===id);

test('unsaved Rating and Line No survive a catalogue re-render without editing the model',()=>{
  const doc=extricateRouteFromNode(createEmptyIsoDoc(),{axis:'+X',lengthMm:500});
  const state={iso3d:{doc,editMode:true}};
  const actions=new Map();
  const form={dataset:{isoLineProperties:'S1'},addEventListener:(name,fn)=>actions.set(name,fn)};
  bindIsoDesignationControls({querySelector:selector=>selector==='[data-iso-line-properties]'?form:null},state,doc.segments[0],()=>{},()=>{});
  actions.get('input')({target:{name:'rating',value:'CL 600'}});
  actions.get('input')({target:{name:'lineNo',value:'12-P-100'}});
  const markup=renderIsoLineProperties(state.iso3d,doc.segments[0]);
  assert.match(markup,/data-iso-line-rating value="CL 600"/);
  assert.match(markup,/data-iso-line-no maxlength="100" value="12-P-100"/);
  assert.equal(state.iso3d.doc,doc);
  assert.doesNotMatch(renderIsoLineProperties({...state.iso3d,doc:{...doc,segments:[...doc.segments]}},doc.segments[0]),/12-P-100/);
});

test('line ratings and numbers cascade downstream within the line and respect manual locks and catalogue ratings',()=>{
  let doc=createEmptyIsoDoc();
  for (let i=0;i<6;i++) doc=extricateRouteFromNode(doc,{axis:'+X',lengthMm:500,type:i===1?'VALVE':'PIPE'});
  doc.segments=doc.segments.map(seg=>({...seg,meta:{...seg.meta,lineNo:seg.id==='S6'?'OTHER':'OLD',
    ...(seg.id==='S2'?{classRating:'300'}:{}),...(seg.id==='S4'?{manualLock:true}:{})}}));
  const result=planIsoDesignations(doc,{ids:['S1'],cascade:true,values:{rating:'CL 600',lineNo:'NEW-100'}});
  assert.ok(result.ok,result.error);
  assert.deepEqual(result.targets.map(seg=>seg.id),['S1','S2','S3']);
  assert.deepEqual(result.doc.segments.map(isoLineNo),['NEW-100','NEW-100','NEW-100','OLD','OLD','OTHER']);
  assert.deepEqual(result.doc.segments.map(isoPieceRating),['600','300','600','','','']);
  assert.deepEqual(undoIsoDoc(result.doc).segments,doc.segments);
  assert.equal(planIsoDesignations(doc,{ids:['S2'],values:{rating:'600'}}).ok,false);
  assert.equal(planIsoDesignations(doc,{ids:['S1'],values:{rating:'Sch 80',lineNo:'NEW'}}).ok,false);
  const unlocked={...doc,segments:doc.segments.map(seg=>({...seg,meta:{...seg.meta,manualLock:false}}))};
  const sameLine=planIsoDesignations(unlocked,{ids:['S1'],cascade:true,values:{rating:'900'}});
  assert.equal(isoPieceRating(bySeg(sameLine.doc,'S5')),'900');
  assert.equal(isoPieceRating(bySeg(sameLine.doc,'S6')),'');
  const extended=extricateRouteFromNode(result.doc,{fromNodeId:'N4',axis:'+Y',lengthMm:500});
  assert.equal(isoPieceRating(extended.segments.at(-1)),'600');
});

test('WT01 designation and node name edits round-trip without changing source identities or geometry',()=>{
  const doc=fromIsoUxmlXml(wt);
  const line=planIsoTableEdit(doc,{ids:['S1'],kind:'designation',values:{rating:'600',lineNo:'LOCAL-12'}});
  assert.ok(line.ok,line.error);
  const named=planIsoTableEdit(line.doc,{ids:['N1'],kind:'nodeName',values:{nodeName:'Header & tie-in'}});
  assert.ok(named.ok,named.error);
  const graph=isoDocToPipingAdapterGraph(named.doc);
  const edited=bySeg(doc,'S1').meta.sourceComponentId;
  const original=source.components.find(c=>c.id===edited), component=graph.components.find(c=>c.id===edited);
  assert.equal(component.rawAttributes.RATING,'600');
  assert.equal(component.rawAttributes['PIPETOOLS-LINE-NO'],'LOCAL-12');
  assert.equal(component.pipelineRef,original.pipelineRef);
  assert.deepEqual(graph.components.filter(c=>c.id!==edited),source.components.filter(c=>c.id!==edited));
  assert.deepEqual(graph.segments,source.segments);
  assert.deepEqual(graph.anchors.map(a=>a.point),source.anchors.map(a=>a.point));
  const reopened=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(named.doc));
  const rows=isoModelTableRows({doc:reopened,drawingUpAxis:'Z'});
  assert.deepEqual([rows.pieces[0].rating,rows.pieces[0].lineNo,rows.nodes[0].nodeName],['600','LOCAL-12','Header & tie-in']);
  assert.deepEqual(undoIsoDoc(named.doc).nodes,line.doc.nodes);
  assert.equal(planIsoTableEdit(doc,{ids:['N1'],kind:'nodeName',values:{nodeName:'Bad\nname'}}).ok,false);
});

test('model table applies process, wall and service as one Undo and keeps WT01 source neighbours',()=>{
  const doc=fromIsoUxmlXml(wt);
  const result=planIsoTableEdit(doc,{ids:['S1'],kind:'process',values:{
    tOperate:'392', internalMPa:'0', corrosionMm:'1.4', service:'Condensate', axialBasis:'OPEN_END',
  }});
  assert.ok(result.ok,result.error);
  assert.equal(result.doc.history.past.length,1);
  const edited=bySeg(result.doc,'S1'), original=bySeg(doc,'S1');
  assert.deepEqual([edited.meta.tOperate,edited.meta.internalMPa,edited.meta.corrosionMm],[392,0,1.4]);
  assert.deepEqual(undoIsoDoc(result.doc).segments,doc.segments);
  assert.deepEqual(result.doc.activeDefaults,doc.activeDefaults);
  const graph=isoDocToPipingAdapterGraph(result.doc);
  const c=graph.components.find(item=>item.id===original.meta.sourceComponentId);
  const originalNeighbours=source.components.filter(item=>item.id!==c.id);
  assert.equal(graph.header.axes.version,'uxml-axes/1');
  assert.deepEqual(graph.components.filter(item=>item.id!==c.id),originalNeighbours);
  assert.deepEqual(graph.anchors,source.anchors);
  assert.deepEqual(graph.supports,source.supports);
  assert.equal(c.rawAttributes['TEMPERATURE-1'],200);
  assert.equal(c.rawAttributes['PRESSURE-1'],0);
  assert.equal(c.rawAttributes.SERVICE,'Condensate');
  const reopened=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(result.doc));
  const re=bySeg(reopened,'S1').meta;
  assert.deepEqual([re.tOperate,re.internalMPa,re.corrosionMm,re.service,re.axialBasis],[392,0,1.4,'Condensate','OPEN_END']);
  const clear=planIsoTableEdit(reopened,{ ids:['S1'],kind:'process',values:{internalMPa:''} });
  assert.ok(clear.ok);
  assert.equal(bySeg(fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(clear.doc)),'S1').meta.internalMPa,undefined);
});

test('manual section round-trips measured dimensions, exact material text and a single physical pipe',()=>{
  const doc=fromIsoUxmlXml(wt);
  const result=planIsoTableEdit(doc,{ids:['S1'],kind:'section',values:{odMm:'220',wallMm:'8.5',schedule:'40S',material:'A312 TP316'}});
  assert.ok(result.ok,result.error);
  const graph=isoDocToPipingAdapterGraph(result.doc);
  const edited=bySeg(doc,'S1').meta.sourceComponentId;
  assert.deepEqual(graph.components.filter(c=>c.id!==edited),source.components.filter(c=>c.id!==edited));
  assert.deepEqual(graph.segments,source.segments);
  const re=bySeg(fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(result.doc)),'S1');
  assert.deepEqual([re.diameter,re.thickness,re.meta.schedule,re.material],[220,8.5,'40S','A312 TP316']);
});

test('batch edit includes shared source spans and rejects invalid fields atomically',()=>{
  const doc=fromIsoUxmlXml(wt);
  const shared=doc.segments.find(seg=>seg.meta?.sourceComponentId && doc.segments.filter(s=>s.meta?.sourceComponentId===seg.meta.sourceComponentId).length>1);
  assert.ok(shared);
  const siblings=isoTableEditTargets(doc,[shared.id]);
  assert.ok(siblings.length>1);
  const result=planIsoTableEdit(doc,{ids:[shared.id,'S1'],kind:'process',values:{insulationMm:'21'}});
  assert.ok(result.ok,result.error);
  assert.equal(result.doc.history.past.length,1);
  for(const seg of siblings) assert.equal(bySeg(result.doc,seg.id).meta.insulationMm,21);
  assert.equal(bySeg(result.doc,'S1').meta.insulationMm,21);
  assert.deepEqual(undoIsoDoc(result.doc).segments,doc.segments);
  const input={ ids:['S1','S2'],kind:'process' };
  for(const values of [{corrosionMm:'-1'},{millTolerance:'99',corrosionMm:'1.2'},{internalMPa:'1e999'}, {bogus:1}])
    assert.equal(planIsoTableEdit(doc,{...input,values}).ok,false);
  assert.equal(planIsoTableEdit(doc,{ids:['S1'],kind:'section',values:{wallMm:'400'}}).ok,false);
  assert.equal(doc.history.past.length,0);
});

test('table projects drawing axes and unresolved restraints from source',()=>{
  const doc=fromIsoUxmlXml(wt);
  const z=isoModelTableRows({doc,drawingUpAxis:'Z'}),y=isoModelTableRows({doc,drawingUpAxis:'Y'});
  assert.equal(z.pieces.length,39);
  assert.equal(z.nodes.length,40);
  assert.ok(z.restraints.some(r=>r.status==='Stiffness unset'));
  const nz=z.nodes.find(node=>node.z!==0 || node.y!==0),ny=y.nodes.find(node=>node.id===nz.id);
  assert.deepEqual([ny.x,ny.y,ny.z],[nz.x,nz.z,-nz.y]);
});

test('fill down uses visible sorted rows on the same line and keeps physical WT01 pieces uniform',()=>{
  const wtDoc=fromIsoUxmlXml(wt);
  const seed=planIsoTableEdit(wtDoc,{ids:['S3'],kind:'process',values:{internalMPa:0}});
  assert.ok(seed.ok,seed.error);
  const { doc }=seed, elbow=doc.segments.find(s=>s.type==='ELBOW' && s.meta.sourceLineRef==='WT01-A');
  const otherLine=doc.segments.find(s=>s.meta.sourceLineRef!=='WT01-A');
  const rows=[bySeg(doc,'S1'),bySeg(doc,'S3'),bySeg(doc,'S29'),bySeg(doc,'S2'),otherLine,elbow].map(seg=>({id:seg.id,seg}));
  const fill=isoTableFillDraft(doc,rows,'S3','process','internalMPa');
  assert.deepEqual(fill.ids,['S2',elbow.id]);
  assert.deepEqual(fill.targets.map(s=>s.id),['S2','S28',elbow.id]);
  const result=planIsoTableEdit(doc,fill);
  assert.ok(result.ok,result.error);
  assert.equal(result.doc.history.past.length,doc.history.past.length+1);
  assert.deepEqual(undoIsoDoc(result.doc).segments,doc.segments);
  const reopened=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(result.doc));
  for (const target of fill.targets) assert.equal(bySeg(reopened,target.id).meta.internalMPa,0);
  assert.deepEqual(bySeg(reopened,elbow.id).meta.bendPressureCorrection,elbow.meta.bendPressureCorrection);
  assert.deepEqual(bySeg(result.doc,'S1'),bySeg(doc,'S1'));
  assert.deepEqual(bySeg(result.doc,otherLine.id),otherLine);
  assert.equal(isoTableFillDraft(doc,rows,elbow.id,'process','internalMPa'),null);
  assert.equal(isoTableFillDraft(doc,rows,'S3','process','effectiveWall'),null);
  assert.equal(isoTableFillDraft(doc,rows,'S3','section','mass'),null);
});

test('section and wall fill down validate all targets before any edit',()=>{
  const doc=fromIsoUxmlXml(wt);
  const rows=['S6','S7','S1','S36'].map(id=>({id,seg:bySeg(doc,id)}));
  const section=isoTableFillDraft(doc,rows,'S6','section','odMm');
  assert.deepEqual(section.ids,['S7','S1']);
  const sectionResult=planIsoTableEdit(doc,section);
  assert.ok(sectionResult.ok,sectionResult.error);
  assert.equal(bySeg(sectionResult.doc,'S1').diameter,168.3);
  assert.equal(bySeg(sectionResult.doc,'S1').thickness,8.18);
  assert.deepEqual(bySeg(sectionResult.doc,'S36'),bySeg(doc,'S36'));
  const edited=planIsoTableEdit(doc,{ids:['S1'],kind:'process',values:{corrosionMm:7.2}});
  assert.ok(edited.ok,edited.error);
  const unsafeRows=['S1','S2','S6'].map(id=>({id,seg:bySeg(edited.doc,id)}));
  const unsafe=isoTableFillDraft(edited.doc,unsafeRows,'S1','process','corrosionMm');
  assert.match(planIsoTableEdit(edited.doc,unsafe).error,/effective wall/);
  assert.equal(bySeg(edited.doc,'S2').meta.corrosionMm,1.5);
});
