export function curvedBranchedModel(n){
 if(!Number.isInteger(n)||n%10)throw Error('Member count must be a multiple of ten');
 const nodes=[],segments=[],tips=[],add=(id,x,y,restraint='FREE')=>{nodes.push({id,x,y,z:0,restraint});return id;},seg=(a,b,arc)=>segments.push({id:'M'+segments.length,type:arc?'ELBOW':'PIPE',startNodeId:a,endNodeId:b,diameter:100,thickness:5,material:'Explicit',meta:arc?{arc,arcMaxAngleDeg:15}:{}});
 let last=add('N0',0,0,'ANCHOR');
 for(let k=0;k<n/10;k++){
  for(let j=1;j<=7;j++){const x=(k*7+j)*1000,id=add('N'+(k*7+j),x,0,j===7?'ANCHOR':'FREE');seg(last,id);last=id;if(j===3){
   const a=add('A'+k,x,1000),b=add('B'+k,x+200,1200),t=add('T'+k,x+1000,1200);
   seg(id,a);seg(a,b,{centerMm:[x+200,1000,0],normal:[0,0,1],sweepRad:-Math.PI/2});seg(b,t);tips.push(t);
  }}
 }
 return {geometry:{unit:'mm',nodes,segments},tips};
}
