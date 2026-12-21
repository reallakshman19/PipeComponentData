import { createEmptyIsoDoc } from '../src/iso3d/isoRouteModel.js';

export const pipeRows=[
  {id:'P8',componentType:'PIPE',nps:'8',schedule:'40',odMm:219.1,wallMm:8.18},
  {id:'P6',componentType:'PIPE',nps:'6',schedule:'40',odMm:168.3,wallMm:7.11},
];
export const reducingTee={id:'TEE-8x6',componentType:'FITTING',subtype:'TEE_REDUCING',nps:'8x6',
  schedule:'40',centerToEndMm:178,branchCenterToEndMm:143,weightKg:28};
export const equalTee={id:'TEE-8',componentType:'FITTING',subtype:'TEE_EQUAL',nps:'8',
  schedule:'40',centerToEndMm:178,weightKg:30};
export const weldolet={id:'WOL-8x6',componentType:'OLET',oletType:'WELDOLET',headerNps:'8',nps:'6',
  schedule:'40',endType:'BW',heightAMm:62,weightKg:4.25};
const node=(id,[x,y,z],meta={})=>({id,x,y,z,meta});
const pipe=(id,startNodeId,endNodeId,section,lineNo='RUN-A')=>({
  id,startNodeId,endNodeId,type:'PIPE',diameter:section.odMm,thickness:section.wallMm,material:'Carbon Steel',
  meta:{schedule:section.schedule,lineNo,tOperate:220,internalMPa:1.4},
});

export function junctionDoc({reducing=true,branch=true,sameDirection=false}={}) {
  const nodes=[node('N1',[-1000,0,0]),node('N2',[0,0,0]),node('N3',[1800,0,0])];
  if(sameDirection) nodes[0].x=1000;
  const segments=[pipe('S1','N1','N2',pipeRows[0]),pipe('S2','N2','N3',pipeRows[0])];
  if (branch) {
    nodes.push(node('N4',[0,1000,0]));
    segments.push(pipe('S3','N2','N4',pipeRows[reducing?1:0]));
  }
  return {...createEmptyIsoDoc(),nodes,segments,nextNodeSeq:branch?5:4,nextSegSeq:branch?4:3};
}

export function reviewedCornerDoc() {
  const base=junctionDoc({branch:false}), nodes=base.nodes.map(n=>({...n}));
  Object.assign(nodes[2],{x:1200,y:1200});
  nodes[0].restraint='ANCHOR';
  return {...base,nodes,segments:base.segments.map((s,i)=>i?{...s,meta:{...s.meta,lineNo:'RUN-B'}}:s)};
}
