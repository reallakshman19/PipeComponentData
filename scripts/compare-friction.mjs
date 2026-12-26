import fs from 'node:fs';
import assert from 'node:assert/strict';
const [dir,folder,name,countText]=process.argv.slice(2);
const count=Number(countText);
const read=file=>JSON.parse(fs.readFileSync(dir+'/'+file+'.json'));
const run=read(folder+'/'+name+'-refined'),deck=read(name+'-deck'),ref=read(name+'-reference-'+count);
assert.ok(run.complete);
assert.ok(Number.isInteger(count)&&count>=8&&count%8===0);
assert.ok(ref.every(s=>s.backward<=1e-6&&s.physical<=1e-6&&s.residual<=1e-6),'Unverified reference');
const base=read(name+'-schedule');
assert.equal(ref.length,base.length+4*count);
assert.equal(run.steps.length,base.length+32);
const index=new Map(deck.nodes.map(([id],i)=>[id,i]));
const specs=new Map(deck.contacts.map(c=>[c.id,c]));
const rows=[],local=[];
const norm=v=>Math.hypot(...v);
function metric(list){
 const abs=norm(list.map(v=>v.diff)),scale=norm(list.map(v=>v.mag));
 const worst=list.reduce((a,b)=>a.diff>b.diff?a:b);
 return [scale?100*abs/scale:abs?'undefined':0,worst.id,worst.diff];
}
for(const [i,step] of run.steps.entries()){
 const target=ref[i<base.length?i:base.length-1+(i-base.length+1)*count/8];
 assert.ok(Math.abs(step.m-target.m)+Math.abs(step.t-target.t)<1e-10);
 function compare(id,kind,v,u){
   const diff=norm(v.map((x,j)=>x-u[j])),mag=norm(u);
   assert.ok(Number.isFinite(diff+mag));
   local.push([step.id,id,kind,diff,mag,mag?100*diff/mag:diff?'undefined':0,...v,...u]);
   return {id,diff,mag};
 }
 const motion=Object.entries(step.displacements).map(([id,v])=>compare(id,'mm',v,target.displacement[index.get(id)]));
 assert.equal(motion.length,deck.nodes.length);
 assert.ok((step.substeps??[step]).every(s=>s.converged&&s.iterations<=run.settings.contactMaxIterations));
 assert.equal(step.supports.length,Object.keys(target.contacts).length);
 const normal=step.supports.map(q=>compare(q.id,'normalN',[q.normalN,0,0],[target.contacts[q.id][0],0,0]));
 const friction=step.supports.map(q=>compare(q.id,'frictionN',q.forceN,target.contacts[q.id].slice(1)));
 const grouped=new Map();
 for(const q of step.supports){
   const {nodeId,normal:n}=specs.get(q.id),ref=target.contacts[q.id];
   if(!grouped.has(nodeId))grouped.set(nodeId,[[0,0,0],[0,0,0]]);
   const [a,b]=grouped.get(nodeId);
   n.forEach((v,k)=>{a[k]+=q.normalN*v+q.forceN[k];b[k]+=ref[0]*v+ref[k+1];});
 }
 const totals=[...grouped].map(([id,[a,b]])=>compare(id,'resultantN',a,b));
 rows.push([step.id,...metric(motion),...metric(normal),...metric(friction),Math.max(...(step.substeps??[step]).map(x=>x.iterations)),...metric(totals)]);
}
const save=(suffix,data)=>fs.writeFileSync(dir+'/'+name+'-'+count+'-'+suffix+'.csv',data.map(row=>row.map(v=>
 typeof v==='string'?'"'+v.replaceAll('"','""')+'"':v).join(',')).join('\n')+'\n');
save('local',[['step','id','field','error','referenceMagnitude','relativePct','PTS_X','PTS_Y','PTS_Z','ref_X','ref_Y','ref_Z'],...local]);
save('summary',[['step','motionPct','node','maxMm','normalPct','normalSupport','maxN','frictionPct','frictionSupport','maxFrictionN','peakIterations','resultantPct','resultantNode','maxResultantN'],...rows]);
console.log(name,count,'maxima',rows[0].map((_,i)=>[1,3,4,6,7,9,10].includes(i)?Math.max(...rows.map(r=>r[i])):'').filter(x=>x!==''),'nodes',Object.keys(run.steps[0].displacements).length,'of',index.size,'backward',Math.max(...ref.map(r=>r.backward)));
console.log(rows.filter(r=>!r[0].includes('@')).map(r=>[r[0],r[7],r[8],r[9]]));
