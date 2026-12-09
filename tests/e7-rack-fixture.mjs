import {industrialSample} from '../pipetools/js/network3d/industrialSamples.js';
export function fixture(){
 const p=industrialSample('rack','rack-reference'),base=p.settings.candidateNetwork.frameSettings;
 const lines=['L1','L2'].map((id,i)=>{const nodes=p.geometry.nodes.filter(n=>n.meta.lineId===id),segments=p.geometry.segments.filter(s=>s.id.startsWith(id));return {id,sizeNps:i?6:8,schedule:'40',odMm:segments[0].diameter,wallMm:segments[0].thickness,material:'Analytical benchmark',loopOverrides:{H_ft:0,W_ft:4},physicalRoute:{schema:'rack-physical-route/v1',geometry:{unit:'mm',nodes,segments},settings:{...base,nozzleDefinitions:[]}}};});
 return {lines,selectedLineId:'L1',globalSettings:{frameSettings:{...base,nozzleDefinitions:[]},bays:[{id:'B1',spanFt:6000/304.8},{id:'B2',spanFt:6000/304.8}],rackCases:[{id:'FILLED',category:'SUSTAINED',settings:{fluidDensityKgM3:1000}},{id:'UP',category:'OPERATING',settings:{accelerationMmS2:[0,0,9806.65]}}]},structuralSettings:{numTiers:1,rackSpacingMargin:75}};
}
