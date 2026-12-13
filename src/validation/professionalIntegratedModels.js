// Explicit analytical fixtures. No production solver imports.
function buildIntegratedCases(){
 const keys=['x','y','z','rx','ry','rz'],E=200000,G=80000,rho=7850,eps=.0006;
 const make=(id,title,build,numCases)=>{
  const nodes=[],segments=[],byId=new Map();
  const node=(id,x,y,z,restraint='FREE',meta={})=>{const n={id,x,y,z,restraint,meta};nodes.push(n);byId.set(id,n);return id;};
  const pipe=(a,b,D=114.3,t=6.02)=>{const id='P'+segments.length;segments.push({id,startNodeId:a,endNodeId:b,type:'PIPE',diameter:D,thickness:t,material:'Explicit',meta:{modulusMPa:E,shearModulusMPa:G,poisson:.25,explicitModulusOverride:true,explicitStrainOverride:true,thermalStrain:eps,densityKgM3:rho,fluidDensityKgM3:0,insulationMm:0,insulationDensityKgM3:0}});};
  const sample=build(node,pipe,byId);
  const geometry={unit:'mm',nodes,segments};
  const baseSettings={modulusMPa:E,shearModulusMPa:G,poisson:.25,thermalEnabled:false,includeMovements:true,accelerationMmS2:[0,0,0],linearSolver:'sparse',componentRows:[],densityKgM3:rho,fluidDensityKgM3:0,insulationMm:0,insulationDensityKgM3:0,pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME'};
  const loads=Object.fromEntries(sample.loadNodes.map((n,i)=>[n,{loads:{x:300*(i+1),y:(i%2?-1:1)*600,z:-900,rx:10000,ry:-20000,rz:30000}}]));
  const movement={[sample.moveNode]:{movement:{y:1.5,z:-.75}}};
  const defs=[['BENCH','Gravity',{accelerationMmS2:[0,0,-9810]}],['LATERAL','Signed forces and moments',{nodeOverrides:loads}],['THERMAL','Uniform free thermal strain',{thermalEnabled:true}],['COMBINED','Gravity + thermal + signed forces',{accelerationMmS2:[0,0,-9810],thermalEnabled:true,nodeOverrides:loads}]];
  if(numCases===5)defs.splice(3,0,['MOVEMENT','Imposed terminal displacement',{nodeOverrides:movement}]);
  return {id,title,geometry,baseSettings,caseDefinitions:defs.map(([id,label,s])=>({id,label,category:'OPERATING',settingsBasis:'RESOLVED',settings:{...baseSettings,...s}})),rangeDefinitions:[],sample,keys,scope:'Explicit analytical system geometry, straight prismatic elastic members only; no elbow/tee SIF, vendor/code, rack steel coupling or prior BM identity claim.'};
 };
 const rack=make('SB-28','Six-line pipe rack — shared bent load aggregation',(node,pipe)=>{
  const loadNodes=[];for(let l=0;l<6;l++){const ids=[];for(let i=0;i<=8;i++)ids.push(node('L'+l+'N'+i,i*1500,l*850,4500+Math.floor(l/3)*700,i===0||i===8?'ANCHOR':i%2===0?'VERTICAL':'FREE',{rackGroup:'BENT-'+i,lineId:'L'+l}));for(let i=0;i<8;i++)pipe(ids[i],ids[i+1],[114.3,168.3,219.1][l%3],[6.02,7.11,8.18][l%3]);loadNodes.push(ids[3]);}return {loadNodes,moveNode:'L0N8',witnessNodes:['L0N0','L0N3','L0N4','L5N8'],witnessMembers:['P0','P3','P47']};
 },4);
 const process=make('SB-29','63-member branched 3D process route',(node,pipe,byId)=>{
  let a=node('H0',0,0,3000,'ANCHOR');for(let i=1;i<=21;i++){const b=node('H'+i,i*500,0,3000,i===21?'ANCHOR':i%7===0?'VERTICAL':'FREE');pipe(a,b,168.3,7.11);a=b;}
  for(let k=0;k<2;k++){let a='H'+(7+7*k),origin=byId.get(a);for(let i=1;i<=21;i++){const b=node('B'+k+'N'+i,origin.x+(i>14?(i-14)*250:0),origin.y+(k? -1:1)*Math.min(i,14)*400,origin.z+Math.max(0,i-7)*180,i===21?'ANCHOR':i%7===0?'VERTICAL':'FREE');pipe(a,b,k?88.9:114.3,k?5.49:6.02);a=b;}}
  return {loadNodes:['H10','B0N9','B1N18'],moveNode:'B1N21',witnessNodes:['H0','H7','H14','B0N9','B1N21'],witnessMembers:['P0','P21','P42','P62']};
 },5);
 const headers=make('SB-30','207-member coupled headers — four cross-links and two loops',(node,pipe,byId)=>{
  for(let h=0;h<3;h++){let a=node('H'+h+'N0',0,h*1600,3500+h*300,'ANCHOR');for(let i=1;i<=61;i++){const b=node('H'+h+'N'+i,i*400,h*1600,3500+h*300,i===61?'ANCHOR':i%10===0?'VERTICAL':'FREE');pipe(a,b,[168.3,219.1,114.3][h],[7.11,8.18,6.02][h]);a=b;}}
  for(const [k,ha,hb,i,j] of [[0,0,1,15,15],[1,0,1,45,45],[2,1,2,20,20],[3,1,2,50,50]]){let a='H'+ha+'N'+i,end='H'+hb+'N'+j,A=byId.get(a),B=byId.get(end);for(let n=1;n<=6;n++){const f=n/6,b=n===6?end:node('C'+k+'N'+n,A.x+180*Math.sin(Math.PI*f),A.y+(B.y-A.y)*f,A.z+(B.z-A.z)*f);pipe(a,b,88.9,5.49);a=b;}}
  return {loadNodes:['H0N30','H1N30','H2N35','C2N3'],moveNode:'H2N61',witnessNodes:['H0N0','H0N15','H1N20','C2N3','H2N61'],witnessMembers:['P0','P90','P183','P206']};
 },5);
 return [rack,process,headers];
}
export const integratedCases=buildIntegratedCases();
