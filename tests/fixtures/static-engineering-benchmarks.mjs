import {benchmarks,node,member,g,base} from '../../src/validation/staticBenchmarkReferences.js';
export {benchmarks,node,member};
export function benchmarkSpec(b){
 if(b.caseDefinitions)return {geometry:b.geometry,baseSettings:b.baseSettings,cases:b.caseDefinitions,ranges:b.rangeDefinitions??[]};
 const cases=[{id:'BENCH',category:'OPERATING',settingsBasis:'RESOLVED',settings:b.baseSettings}];
 if(b.id==='B1')for(const [id,F] of [['COLD',-1000],['HOT',-1200]])cases.push({id,category:'OPERATING',settingsBasis:'RESOLVED',settings:{...b.baseSettings,nodeOverrides:{B:{loads:{z:F},springs:{z:100}}}}});
 return {geometry:b.geometry,baseSettings:b.baseSettings,cases,ranges:[]};
}
export function benchmarkProject(b){const spec=benchmarkSpec(b),{componentRows,...settings}=spec.baseSettings;return structuredClone({schema:'pipe-component-data.engineering-project',version:1,id:'IR-'+b.id,name:'Independent '+b.id,revision:0,geometry:b.geometry,source:{contract:'candidate-network/v1',workspace:'IR_BENCHMARK'},settings:{candidateNetwork:{solverId:'piping-load-cases',executionMode:'worker',frameSettings:settings,projectCatalogRows:componentRows,projectCaseSpec:{cases:spec.cases,ranges:spec.ranges},displayCaseId:'BENCH'}},edits:{},stressDraft:{}});}
export function anchoredSpans(count){const nodes=Array.from({length:count+1},(_,i)=>node('N'+i,i*1000,0,0,{restraint:i%10===0?'ANCHOR':'FREE'})),segments=Array.from({length:count},(_,i)=>member('M'+i,'N'+i,'N'+(i+1),100,5,'PIPE',{fluidDensityKgM3:0}));return {geometry:g(nodes,segments),settings:{...base,accelerationMmS2:[0,0,-10000],thermalEnabled:false},expected:{mass:Math.PI/4*(100**2-90**2)*1000*7850e-9*count,mid:-((Math.PI/4*(100**2-90**2)*7850e-9*10)*10000**4)/(384*200000*Math.PI/64*(100**4-90**4))}};}
