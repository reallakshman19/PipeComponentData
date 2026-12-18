import assert from 'node:assert/strict';
export function assertOnlyAttachmentFractionChanges(actual,source,graph){
 const normalized=structuredClone(actual);
 for(const c of normalized.filter(c=>c.type==='SUPPORT')){
  const orig=source.find(x=>x.id===c.id);
  const h=graph.supports.find(s=>s.componentId===c.id)?.hostCandidates[0];
  const seg=h&&graph.segments.find(s=>s.id===h.segmentId);
  for(const [target,before] of [[c.rawAttributes,orig.rawAttributes],[c.derived?.engineeringAttributes,orig.derived?.engineeringAttributes]]){
   const key='ENGINEERING-ATTACHMENT',old=before?.[key],cur=target?.[key];
   if(old===cur)continue;
   const a=JSON.parse(old),b=JSON.parse(cur);
   assert.ok(Math.abs(b.fraction-h.stationMm/seg.length)<1e-9);
   assert.deepEqual({...b,fraction:a.fraction},a);
   target[key]=old;
  }
 }
 assert.deepEqual(normalized,source);
}
