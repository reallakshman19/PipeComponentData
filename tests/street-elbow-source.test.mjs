import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseFtscCsv} from '../src/db/forgedFittingAndBlankCatalog.js';
import {dimensionFacts} from '../pipetools/js/dimensionDisplay.js';
import {componentPropertyFacts} from '../pipetools/js/componentSpecFacts.js';
import {factForSlot,factList} from '../pipetools/js/svg/svgSlotMatcher.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const json=p=>JSON.parse(read(p));
const pack=json('data/normalized/fittings-forged-expanded.json').rows;
const rows=pack.filter(r=>r.subtype==='STREET_ELBOW_90');
const slots=json('pipetools/symbols/dxf/slots/Ftsc5.json').slots;
const bySource=new Map();
for(const r of rows){const list=bySource.get(r.source)||[];list.push(r);bySource.set(r.source,list);}
test('18 real street elbows reproduce both distinct CSV dimensions and unchanged identity/weight',()=>{
 assert.equal(rows.length,18);assert.equal(bySource.size,2);
 let unequal=0;
 for(const [source,group] of bySource){
  const raw=read(source),csv=raw.trim().split(/\r?\n/).map(s=>s.split(','));
  const header=csv[1],fc=header.find(x=>x.includes('FMCtrToEnd')),mc=header.find(x=>x==='MCtrToEnd'||x==='J - MCtrToEnd');
  const parsed=parseFtscCsv(raw,source);assert.deepEqual(parsed,group,source);
  for(const row of group){
   const cells=csv[row.sourceRowNumber-1];assert.equal(row.nps,cells[0]);assert.equal(row.dn,+cells[1]);assert.equal(row.weights.weightKg.value,+cells[4]);
   assert.equal(row.dimensions.femaleCenterToEndMm.sourceColumn,fc);assert.equal(row.dimensions.maleCenterToEndMm.sourceColumn,mc);
   assert.equal(row.dimensions.femaleCenterToEndMm.value,+cells[header.indexOf(fc)]);assert.equal(row.dimensions.maleCenterToEndMm.value,+cells[header.indexOf(mc)]);
   assert.equal(row.dimensions.centerToEndMm,undefined);assert.equal(row.dimensions.odMm,undefined);
   if(+cells[2]!==+cells[3])unequal++;
  }
 }
 assert.equal(unequal,18);
});
test('street elbow source-specific values cannot be swapped or replaced by generic C-E',()=>{
 for(const r of rows){
  const facts=factList(r);
  for(const [label,key] of [['Female C-E','femaleCenterToEndMm'],['Male C-E','maleCenterToEndMm']]){
   const path='dimensions.'+key,correct=factForSlot(facts,label,slots[label],r);assert.equal(correct.path,path);assert.equal(correct.value,r.dimensions[key].value);
   const other=key==='femaleCenterToEndMm'?'maleCenterToEndMm':'femaleCenterToEndMm';
   const swapped=factForSlot(facts,label,{...slots[label],preferredValueKeys:['dimensions.'+other]},r);
   assert.ok(swapped);assert.notEqual(swapped.value,correct.value);
   const missing=structuredClone(r);delete missing.dimensions[key];assert.equal(factForSlot(factList(missing),label,slots[label],missing),null);
  }
 }
});
// Independent raw group-code scan. Source arrow tips project onto unequal male/female axes.
function entities(raw){
 const s=raw.split(/\r?\n/),map=new Map();let e=null,inEnt=false;
 for(let i=0;i+1<s.length;i+=2){const k=s[i].trim(),v=s[i+1].trim();
  if(k==='0'){if(e&&inEnt&&e.type==='LINE')map.set(e['5'],e);if(v==='SECTION')inEnt=s[i+3]?.trim()==='ENTITIES';if(v==='ENDSEC')inEnt=false;e={type:v};}
  else if(e)e[k]=v;
 }return map;
}
test('source green arrows match street elbow centerlines, physical end witnesses and separate bound axes',()=>{
 const src=entities(read('docs/Pipedata/Database/Ftsc/Ftsc5.dxf'));
 const line=id=>[10,20,11,21].map(k=>Number(src.get(id)[k]));
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1.1,a+' != '+b);
 const horizontal=slots['Male C-E'],vertical=slots['Female C-E'];
 const centerX=line('105')[0],centerY=line('15C')[1];
 near(line('2AE')[0],centerX);near(line('2B1')[0],line('283')[0]);
 near(line('2B4')[1],centerY);near(line('2B7')[1],line('24C')[1]);
 assert.ok(horizontal.target.valueAnchor.x>centerX&&horizontal.target.valueAnchor.x<line('283')[0]);
 assert.ok(vertical.target.valueAnchor.y<-centerY&&vertical.target.valueAnchor.y>-line('24C')[1]);
 assert.equal(horizontal.preferredValueKeys[0],'dimensions.maleCenterToEndMm');assert.equal(vertical.preferredValueKeys[0],'dimensions.femaleCenterToEndMm');
 const svg=read('pipetools/symbols/dxf/symbols/Ftsc5.svg');
 assert.ok(svg.includes('data-native-scaffold="Male C-E"')&&svg.includes('data-native-scaffold="Female C-E"'));
});
test('252 socket-weld source diameter records expose socket dia instead of body OD, retain original path',()=>{
 const socket=pack.filter(r=>r.endType==='SOCKET_WELD');assert.equal(socket.length,252);
 for(const r of socket){
  assert.equal(r.dimensions.odMm.sourceColumn,'SocketDia');
  const fact=dimensionFacts(r).find(f=>f.path==='dimensions.odMm');assert.equal(fact.label,'Socket dia');assert.equal(fact.value,r.dimensions.odMm.value);
  assert.equal(componentPropertyFacts(r).find(f=>f.path==='dimensions.odMm').label,'Socket dia');
 }
 console.log('STREET_ELBOW_SOURCE',rows.length,'unequal',18,'SOCKET_DIA_PRESENTATION',socket.length);
});
