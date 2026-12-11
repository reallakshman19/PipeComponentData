import test from 'node:test';
import assert from 'node:assert/strict';
import {minimumOpeningPositions} from '../pipetools/js/bundle/rackTargetedSpacing.js';
import {refineDisplacedInterval} from '../src/engine/rack/displacedRefinement.js';
import {resolveCodeAllowable,evaluateB313Member,B313_2022} from '../src/engine/frame/codeStress.js';
import {parseRackCoupling} from '../src/engine/rack/rackCompatibility.js';
import {jsonChunks} from '../pipetools/js/network3d/resultSerialization.js';
test('D32 C1 exact surplus use, bounded infeasibility and tie-break',()=>{
 const rows=[{id:'A',x_mm:0},{id:'B',x_mm:100},{id:'C',x_mm:300}],bounds={B:{lo:100,hi:150}},g=[{leftId:'A',rightId:'B',spacing:100},{leftId:'B',rightId:'C',spacing:150}];
 const x=minimumOpeningPositions(rows,'A','B',50,bounds,g);assert.deepEqual(x.positions,{A:0,B:150,C:300});assert.equal(x.totalMovementMm,50);assert.deepEqual(x.moved,['B']);
 assert.equal(minimumOpeningPositions(rows,'A','B',60,bounds,g),null);
 const tie=minimumOpeningPositions(rows.slice(0,2),'A','B',20,{A:{lo:-20,hi:0},B:{lo:100,hi:120}},[g[0]]);assert.equal(tie.totalMovementMm,20);assert.equal(tie.moved.length,1);
});
test('D32 C2 independently enumerated 324 bounded openings',()=>{
 for(let s1=0;s1<=2;s1++)for(let s2=0;s2<=2;s2++)for(let s3=0;s3<=2;s3++)for(let ext=1;ext<=4;ext++){
 const rs=[{id:'A',x_mm:0},{id:'B',x_mm:5},{id:'C',x_mm:10}],bounds={A:{lo:-2,hi:2},B:{lo:3,hi:7},C:{lo:8,hi:12}},gs=[{leftId:'A',rightId:'B',spacing:5-s1},{leftId:'B',rightId:'C',spacing:5-s2},{leftId:'A',rightId:'C',spacing:10-s3}];
 for(const [a,z] of [['A','B'],['B','C'],['A','C']]){
  const got=minimumOpeningPositions(rs,a,z,ext,bounds,gs),ia=rs.findIndex(x=>x.id===a),iz=rs.findIndex(x=>x.id===z);let best=null;
  for(let x=-2;x<=2;x++)for(let y=3;y<=7;y++)for(let zz=8;zz<=12;zz++){const ps=[x,y,zz];if(y-x<5-s1||zz-y<5-s2||zz-x<10-s3||ps[iz]-ps[ia]<rs[iz].x_mm-rs[ia].x_mm+ext)continue;const ds=ps.map((v,k)=>Math.abs(v-rs[k].x_mm)),score=[ds.reduce((a,b)=>a+b,0),ds.filter(Boolean).length];if(!best||score[0]<best[0]||score[0]===best[0]&&score[1]<best[1])best=score}
  assert.deepEqual(got?[got.totalMovementMm,got.moved.length]:null,best);
 }
 }
});
test('D32 C3 intermediate displaced valley and missing interior',()=>{
 const curve=t=>[100*t,256*(t-1/16)**2,0],r=refineDisplacedInterval(curve,0,1/8,50,8);
 assert.ok(r.cuts.includes(1/16));assert.equal(Math.min(...r.cuts.map(t=>r.at(t)[1])),0);assert.equal(refineDisplacedInterval(t=>t===.5?null:[t,0,0],0,1,50,8),null);
 assert.deepEqual(refineDisplacedInterval(t=>[100*t,0,0],0,1,50,8).cuts,[0,1]);
});
test('D33 G1 code allowable category and material change retain arithmetic',()=>{
 const edition=B313_2022,spec={edition,material:'A',allowableSource:'Explicit analytical reference',rangeAllowableMPa:100,sustainedAllowableMPa:100,referenceModulusMPa:200000};
 assert.equal(resolveCodeAllowable({spec,material:'A',edition,temperatureF:70,category:'OPERATING'}).valueMPa,null);
 const member={type:'PIPE',lengthMm:1000,E_MPa:200000,propertyTrace:{material:'A',operatingF:70},recoverySection:{odMm:100,nominalWallMm:5},localEndForces:[-1000,0,0,0,0,0,1000,0,0,0,0,0],distributedLoad:[0,0,0]};
 const input={member,source:{type:'PIPE',material:'A',meta:{codeProperties:spec}},settings:{codeEdition:edition},category:'DISPLACEMENT_RANGE',displacementOnly:true};
 // Actual shared member recovery from independently specified signed end forces.
 const same=evaluateB313Member({...input,coldMember:member}),different=evaluateB313Member({...input,coldMember:{...member,propertyTrace:{material:'B'}}});
 const expected=1000/(Math.PI*(100**2-90**2)/4);assert.ok(Math.abs(same.ratio-expected/100)<1e-12);assert.equal(different.ratio,null);assert.ok(Math.abs(different.stressMPa-expected)<1e-12);assert.equal(different.loadBasisComplete,false);
});
test('D34 G2 declared coupling source and exact scalar/native archive semantics',()=>{
 const port={groupId:'G',axis:'x',stiffnessNPerMm:100,source:'Owner explicit source',sourceRevision:'R1'};
 assert.deepEqual(parseRackCoupling([port]),[port]);assert.equal(parseRackCoupling([{groupId:'G',axis:'x',stiffnessNPerMm:0}])[0].source,undefined);
 const vals=[{x:-1000,y:0,z:NaN,unused:undefined},{nested:[1,2]}, {get x(){return 4}}, {toJSON(){return {signed:-5}}},Object.assign(Object.create(null),{x:-2}),{a:'µ',b:'雪'}];
 for(const v of vals)assert.equal([...jsonChunks(v,7)].join(''),JSON.stringify(v));
});

test('D32 represented polynomial clearance hull bounds twelve distinct 3D curves',()=>{
 for(let i=1;i<=12;i++){
  const at=t=>[1000*t+7*i*t*t,(i%2?1:-1)*i*12*t*t*(1-t)**2,i*(t**3-t)],r=refineDisplacedInterval(at,0,1,50,8,true);
  assert.ok(r.intervals.length);
  for(const v of r.intervals){const a=at(v.lo),b=at(v.hi);for(let j=0;j<=200;j++){const t=j/200,p=at(v.lo+t*(v.hi-v.lo));assert.ok(Math.hypot(...p.map((x,k)=>x-a[k]-t*(b[k]-a[k])))<=v.errorBoundMm+1e-9);}}
 }
 const curve=t=>[100*t,256*(t-1/16)**2,0],valley=refineDisplacedInterval(curve,0,1/8,50,8,true);
 assert.ok(Math.min(...valley.intervals.map(x=>Math.min(curve(x.lo)[1],curve(x.hi)[1])-x.errorBoundMm))+99.5-100<=-.5);
 const straight=refineDisplacedInterval(t=>[100*t,0,0],0,1,50,8,true);assert.equal(straight.intervals.length,1);assert.ok(straight.intervals[0].errorBoundMm<1e-9);
});

// UI projection must distinguish model accuracy from component completeness and
// preserve source provenance in both rendered results and exported records.
test('D34-V actual rack results expose geometry and stiffness provenance',async()=>{
 const {renderRackResults,rackExportData}=await import('../pipetools/js/common/rackResultsView.js');
 const {fixture}=await import('./e7-rack-fixture.mjs');
 const {solveSectionStructural3d}=await import('../pipetools/js/sectionDesigner/structuralFrameView.js');
 const sd=fixture(),assets={pipeRows:[],flangeRows:[]},base=solveSectionStructural3d(sd,assets),group=Object.keys(base.results.supportGroups)[2];
 sd.globalSettings.rackCouplingJson=JSON.stringify([{groupId:group,axis:'z',stiffnessNPerMm:10000,source:'Analytical witness source',sourceRevision:'D34-V'}]);
 const out=solveSectionStructural3d(sd,assets),html=renderRackResults(out),archive=JSON.parse(rackExportData(out,'json').content);
 assert.match(html,/Geometry accuracy/);assert.match(html,/Analytical witness source/);assert.match(html,/D34-V/);assert.equal(archive.coupling.BASE.rows[0].source,'Analytical witness source');assert.ok(archive.clearances[0].geometryAccuracy);
});
