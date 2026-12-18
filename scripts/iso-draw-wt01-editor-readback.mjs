/** Run the originating CAD reader and editable hydrator on an actual WT01 download. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [editor,original,exported] = process.argv.slice(2);
assert.ok(editor && original && exported,'Supply editor checkout, original UXML and edited export.');
const moduleUrl = name => pathToFileURL(resolve(editor,'formats/uxml',name)).href;
const {uxmlToCeg} = await import(moduleUrl('ceg-uxml-bridge.js'));
const {hydrateEditableUxml} = await import(moduleUrl('editable-uxml-import.js'));
async function open(file) {
  const parsed = uxmlToCeg(await readFile(file,'utf8'),{skipCatalogueEnrichment:true});
  return hydrateEditableUxml(parsed,file,{takeOwnership:true});
}
const target = 'route:0811cb79-bca8-44fb-979d-3164df78e379:seg:d1018202-d2a9-4cb9-ba27-229d9233bd93';
const route = model => model.routes.find(r=>r.segments.some(s=>s.uxmlSourceId===target));
const length = ({nodes:[a,b]})=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
const originalRead = await open(original), editedRead = await open(exported);
const before = originalRead.project.model, after = editedRead.project.model;
const near = (value,expected) => assert.ok(Math.abs(value-expected)<1e-6,`${value} != ${expected}`);
near(length(route(before)),750.8);
near(length(route(after)),1000.125);
assert.deepEqual(route(after).nodes[1],route(before).nodes[1]);
assert.deepEqual(after.connections,before.connections);
assert.deepEqual(after.uxmlSource.managedLinks,before.uxmlSource.managedLinks);
const links = after.connections.filter(c=>[c.a.routeId,c.b.routeId].includes(route(after).id));
const ports = after.components.flatMap(c=>Object.values(c.metadata?.portRefs??{}).filter(p=>p.routeId===route(after).id));
const supportHosts = model=>model.routes.flatMap(r=>(r.engineering??[]).filter(e=>e.type==='SUPPORT').map(e=>[r.id,e.id,e.anchor]));
assert.deepEqual(supportHosts(after),supportHosts(before));
assert.ok(links.length+ports.length>0,'Expected an editable neighbour of the resized pipe');
console.log(JSON.stringify({lengthMm:length(route(after)),routeCount:after.routes.length,links:links.length,portReferences:ports.length,hostedSupports:supportHosts(after).length,warnings:editedRead.warnings},null,2));
