import test from 'node:test';
import assert from 'node:assert/strict';
import {fromIsoUxmlXml,parseIsoUxmlGraph} from '../src/iso3d/isoUxmlParser.js';
import {serializeIsoUxmlGraph,toIsoPipingAdapterUxmlXml} from '../src/iso3d/isoUxmlCodec.js';

function fixture(){
 const g={schemaVersion:'uxml-topology-v1',profile:'UXML-TOPOLOGY-FULL',
  header:{axes:{version:'uxml-axes/1',stored:{id:'PSI116_XYZ_MM',up:'+Z',unit:'mm'},source:{format:'CAESAR_ACCDB',up:'+Y',map:'X,-Z,Y',plantNorth:null}}},
  units:{coordinates:'MM',temperature:'C',pressure:'kPa'},adapter:{},sources:[],mappings:[],pipelines:[],components:[],anchors:[],ports:[],segments:[],supports:[],topologyHints:[],rayEvidence:[],lossContract:[],diagnostics:[]};
 const component=(id,type,t,points,raw={})=>{
  const anchorIds=Object.entries(points).map(([role,point])=>{const aid=id+':'+role;g.anchors.push({id:aid,componentId:id,role,point});return aid;});
  g.components.push({id,type,anchorIds,rawAttributes:{'ENGINEERING-TOPOLOGY':JSON.stringify({schema:'uxml-source-node-ids/v1',...t}),MATERIAL:'A106 Grade B','TEMPERATURE-1':'120 C','PRESSURE-1':'1000 KPA','CORROSION-ALLOWANCE':'1 MM',...raw},derived:{engineeringGeometry:{odMm:114.3,wallThicknessMm:6}}});
 };
 component('A','PIPE',{kind:'SPAN',i:'10',j:'20'},{EP1:[0,0,0],EP2:[152,0,0]});
 component('B','PIPE',{kind:'SPAN',i:'20',j:'30'},{EP1:[152,0,0],EP2:[152,304,0]});
 component('C','PIPE',{kind:'SPAN',i:'30',j:'40'},{EP1:[152,304,0],EP2:[304,304,0]});
 // Unrelated, coincident source ID must not be joined to node 10.
 component('D','PIPE',{kind:'SPAN',i:'99',j:'100'},{EP1:[0,0,0],EP2:[0,0,100]});
 component('B1','ELBOW',{kind:'ELBOW',at:'20'},{CP:[152,0,0],EP1:[.02,0,0],EP2:[152,151.98,0]});
 component('B2','ELBOW',{kind:'ELBOW',at:'30'},{CP:[152,304,0],EP1:[152,152.02,0],EP2:[303.98,304,0]});
 component('SUP','SUPPORT',{kind:'SUPPORT',at:'99'},{SUPPORT_POINT:[0,0,0]});
 g.supports.push({id:'SUP:record',componentId:'SUP',supportKind:'ANCHOR',hostCandidates:[{componentId:'D',stationMm:0,confidence:'EXACT_SOURCE'}],restraint:{kind:'ANCHOR',frame:'GLOBAL',direction:null,unilateral:false}});
 return g;
}
const read=g=>fromIsoUxmlXml(serializeIsoUxmlGraph(g));

test('component-only explicit source topology preserves IDs, adjacent short tangent legs and exact support host',()=>{
 const g=fixture(),doc=read(g);
 assert.equal(doc.segments.length,6);
 assert.equal(doc.segments.filter(s=>s.type==='ELBOW'&&s.meta.arc).length,2);
 const a=doc.nodes.find(n=>n.meta.sourceNodeId==='10'),b=doc.nodes.find(n=>n.meta.sourceNodeId==='99');
 assert.notEqual(a.id,b.id);assert.equal(a.meta.isoSupport,undefined);assert.equal(b.meta.isoSupport.preset,'ANCHOR');
 const pipe=doc.segments.find(s=>s.meta.sourceComponentId==='A');
 assert.equal(pipe.meta.tOperate,248);assert.equal(pipe.meta.internalMPa,1);assert.equal(pipe.meta.corrosionMm,1);
 assert.equal(doc.sourceMap.graph.segments.length,0);
 assert.deepEqual(doc.sourceMap.graph.components,g.components);
 const roundtrip=read(parseIsoUxmlGraph(toIsoPipingAdapterUxmlXml(doc)));
 assert.deepEqual(roundtrip.segments,doc.segments);
});

test('relative restraint is not converted into an absolute anchor',()=>{
 const g=fixture();g.components.at(-1).rawAttributes['ACCDB-RESTRAINT-RECORDS']=JSON.stringify([{CNODE:10}]);
 const doc=read(g);assert.equal(doc.nodes.find(n=>n.meta.sourceNodeId==='99').meta.isoSupport,undefined);
 assert.match(doc.exchangeRestraintIssues.join(' '),/relative CNODE/);
});

test('negative fixtures: conflicting source identity, wrong support host, missing tangent anchor, mixed and zero-length records',()=>{
 let g=fixture();g.anchors.find(a=>a.id==='B:EP1').point=[151,0,0];assert.throws(()=>read(g),/conflicting coordinates for source node 20/);
 g=fixture();g.supports[0].hostCandidates[0].componentId='A';assert.throws(()=>read(g),/conflicting source host station/);
 g=fixture();g.components.find(c=>c.id==='B1').anchorIds.pop();assert.throws(()=>read(g),/requires one owned EP2/);
 g=fixture();g.segments.push({id:'mixed'});assert.throws(()=>read(g),/mixed explicit/);
 g=fixture();g.anchors.find(a=>a.id==='D:EP2').point=[0,0,0];assert.throws(()=>read(g),/zero 3D length/);
});
