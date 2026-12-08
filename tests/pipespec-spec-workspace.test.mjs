import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {componentIdentityFacts,componentPropertyFacts} from '../pipetools/js/componentSpecFacts.js';
import {renderSpecDockHtml} from '../pipetools/js/valveCanvasPolicy.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const index=read('pipetools/data/db-index.json');
const valueOf=v=>v&&typeof v==='object'&&'value'in v?v.value:v;
for(const family of index.families)test('source properties and identity: '+family.family,()=>{
 const rows=new Map();
 for(const path of family.repositoryPaths){const data=read(path);for(const row of (Array.isArray(data)?data:data.rows))rows.set(row.id,row);}
 assert.equal(rows.size,family.rowCount);
 for(const row of rows.values()){
  const facts=componentPropertyFacts(row);
  assert.ok(componentIdentityFacts(row).length,row.id+' identity');
  for(const group of ['dimensions','weights','dimensionValues','bolting'])for(const [key,raw] of Object.entries(row[group]||{})){
   const value=valueOf(raw);if(value==null||!['number','string','boolean'].includes(typeof value))continue;
   const p=group+'.'+key;
   const fact=facts.find(x=>x.path===p)||facts.find(x=>x.path.split('.').at(-1)===key&&x.value===value);
   assert.ok(fact,row.id+' '+p);
   if(typeof value==='number')assert.ok(Math.abs(fact.value-value)<=.000501,row.id+' '+p+' numeric value');else assert.equal(fact.value,value,row.id+' '+p);
  }
 }
});
test('native figure-eight dimensions follow measured source geometry',()=>{
 const s=read('pipetools/symbols/dxf/slots/Blnu1.json').slots;
 assert.equal(s['Center to Center'].target.valueAnchor.y,9849);
 assert.equal(s.Thickness.target.valueAnchor.x,15203);
 assert.equal(s['Inner Dia'].target.valueAnchor.y,14864);
 assert.equal(s['Outer Dia upper left'].target.valueAnchor.y,14185);
 assert.equal(s['Web thickness'].preferredValueKeys.includes('dimensions.webThicknessMm'),true);
});
test('gasket missing thickness remains null, not a fabricated value',()=>{
 const row=read('data/normalized/gaskets-expanded.json').rows.find(r=>r.subtype==='FLAT_RING'&&String(r.classRating)==='150'&&r.dn===15&&r.facing==='RF');
 assert.ok(row);const facts=componentPropertyFacts(row);
 assert.equal(facts.find(f=>f.path==='dimensions.thicknessMm').value,null);
 assert.match(renderSpecDockHtml(row),/Unavailable/);
});
