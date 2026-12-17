/** Reproduce exact WT01 exchange inputs and outputs using the real production codec. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fromIsoUxmlXml,parseIsoUxmlGraph,toIsoUxmlXml} from '../src/iso3d/isoUxmlCodec.js';
import {extricateRouteFromNode,splitSegmentAtFraction} from '../src/iso3d/isoRouteModel.js';
import {applyNodeSupport,applySegmentProcessProperties} from '../src/iso3d/isoProcessAndSupportModel.js';
import {moveIsoNodeRigid} from '../src/iso3d/isoGeometryActions.js';
const folder=process.argv[2]??'iso-draw-replay';fs.mkdirSync(folder,{recursive:true});
const input=fs.readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8');
const load=()=>fromIsoUxmlXml(input);
const save=d=>toIsoUxmlXml(d,{format:'piping-adapter/v1',now:'2026-12-17T00:00:00Z'});
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const summary=(name,xml)=>{
 const g=parseIsoUxmlGraph(xml),d=fromIsoUxmlXml(xml),lines={};
 for(const c of g.components)lines[c.pipelineRef]=(lines[c.pipelineRef]??0)+1;
 return {name,sha256:sha(xml),components:g.components.length,anchors:g.anchors.length,ports:g.ports.length,segments:g.segments.length,supports:g.supports.length,lines,editorNodes:d.nodes.length,editorSpans:d.segments.length,lossContract:g.lossContract,importWarnings:d.importWarnings};
};
const rows=[summary('source',input)];let xml=input;
function record(name,xml){fs.writeFileSync(path.join(folder,name+'.uxml'),xml);rows.push(summary(name,xml));}
for(let i=1;i<=2;i++){xml=save(fromIsoUxmlXml(xml));record('WT01-reopen-'+i,xml);}
record('WT01-branch-append',save(extricateRouteFromNode(load(),{fromNodeId:'N26',axis:'+X',lengthMm:1700,type:'PIPE'})));
record('WT01-B2-length-edit',save(moveIsoNodeRigid(load(),'N26',[-300,6000,4000]).doc));
record('WT01-process-edit',save(applySegmentProcessProperties(load(),'S1',{tOperate:392},{cascade:false}).doc));
record('WT01-physical-split',save(splitSegmentAtFraction(load(),'S1',.5).doc));
const split=splitSegmentAtFraction(load(),'S1',.5,{virtualStation:true});
record('WT01-virtual-guide',save(applyNodeSupport(split.doc,split.splitNodeId,{preset:'GUIDE'}).doc));
fs.writeFileSync(path.join(folder,'replay-receipt.json'),JSON.stringify(rows,null,2));
console.log(JSON.stringify(rows,null,2));
