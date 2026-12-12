// A plotted curve belongs to the same solved node geometry and displacement as its endpoints.
// No approximation is silently substituted for an unavailable recovered curve.
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
export function checkedDeformation(member,byId,frame,scale,path){
 const r=frame?.results,ends=[member.startNodeId,member.endNodeId];
 const declared=ends.map(id=>byId.get(id)),solved=ends.map(id=>r?.nodeResults?.[id]);
 if(declared.some(n=>!n)||solved.some(n=>!vec(n?.pointMm)||!vec(n?.displacement?.slice(0,3))))return {status:'RESULT_UNAVAILABLE',points:[]};
 const cold=declared.map(n=>[n.x,n.y,n.z]);
 if(cold.some((p,i)=>!vec(p)||distance(p,solved[i].pointMm)>1e-6))return {status:'GEOMETRY_MISMATCH',points:[]};
 const expected=cold.map((p,i)=>p.map((x,k)=>x+scale*solved[i].displacement[k]));
 if(!Array.isArray(path)||path.length<2||path.some(p=>!vec(p)))return {status:'RECOVERY_UNAVAILABLE',points:[],expected};
 const tolerance=1e-5+Math.max(...expected.map(p=>distance(p,[0,0,0])))*1e-9;
 if(distance(path[0],expected[0])>tolerance||distance(path.at(-1),expected[1])>tolerance)return {status:'RECOVERY_ENDPOINT_MISMATCH',points:[],expected};
 return {status:'RECOVERED',points:path,expected};
}
