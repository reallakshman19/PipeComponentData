import {createEngineeringProject} from '../../../src/engine/project/engineeringProject.js';
import {openPortableProject} from './portableProject.js';
const clone=v=>JSON.parse(JSON.stringify(v));
/** Capture the actual independent static input, not reconstructed scalar results. */
export function displayedEngineeringProject({id,details,spec}){
 const {geometry,workspace,sourceId,selectedCaseId}=details;
 if(geometry?.unit!=='mm'||!geometry.segments?.length)throw Error('No solved canonical geometry available.');
 if(!spec?.cases?.length)throw Error('No resolved static cases available.');
 const base=spec.baseSettings??{},rows=base.componentRows??[],{componentRows,...baseSettings}=base;
 const cases=spec.cases.map(c=>{const {componentRows,...settings}=c.settings??{};return {...c,settings:{...settings,...(Array.isArray(componentRows)&&JSON.stringify(componentRows)!==JSON.stringify(rows)?{componentRows}:{})}};});
 const datumIds=[...new Set([...(details.inputs?.datumIds??[]),...(geometry.nodes??[]).filter(n=>n.meta?.analysisDatum===true).map(n=>n.id)])],g=clone(geometry);
 for(const n of g.nodes)if(datumIds.includes(n.id))n.meta={...n.meta,analysisDatum:true};
 return createEngineeringProject({id,name:workspace+' '+(sourceId??'model'),geometry:g,source:{workspace,sourceId:sourceId??null,revision:details.projectRevision??null,datumIds,contract:'candidate-network/v1'},settings:{candidateNetwork:{solverId:baseSettings.staticAnalysisMethod==='physical-flexibility-cases'||['PHYSICAL_FORCE_FLEXIBILITY_3D','PHYSICAL_FORCE_FLEXIBILITY_CASES','RACK_MULTI_BAY_PHYSICAL_FLEXIBILITY'].includes(details.result?.methodId)?'physical-flexibility-cases':'piping-load-cases',frameSettings:baseSettings,projectCatalogRows:rows,projectCaseSpec:{cases,ranges:spec.ranges??[]},displayCaseId:selectedCaseId??cases[0].id}},edits:{}});
}
export function displayedCaseSpec(details,sourceSpec){
 const result=details.result,records=result?.results?.cases;
 if(records){const originals=new Map((sourceSpec?.cases??[]).map(c=>[c.id,c]));const cases=Object.values(records).filter(c=>c.frame&&c.effectiveSettings).map(c=>({...originals.get(c.id),id:c.id,category:c.category,settingsBasis:'RESOLVED',settings:c.effectiveSettings}));return {baseSettings:sourceSpec?.baseSettings??{},cases,ranges:sourceSpec?.ranges??[]};}
 const settings=sourceSpec?.baseSettings??details.inputs?.frameSettings;if(!settings||!result?.results?.nodeResults)return null;
 return {baseSettings:settings,cases:[{id:details.selectedCaseId??'BASE',category:details.workspace==='STANDALONE_SIMPLIFIED'?'OPERATING':sourceSpec?.cases?.[0]?.category??'OPERATING',settingsBasis:'RESOLVED',settings}],ranges:[]};
}
export function bindDisplayedHandoff(host,getDetails,actions){
 const b=host.querySelector('[data-engineering-project-handoff]');if(!b)return;
 if(!actions?.updateNetwork3d){b.hidden=true;return;}
 b.addEventListener('click',()=>{try{const {details,projectSpec}=getDetails(),spec=displayedCaseSpec(details,projectSpec);
  const p=displayedEngineeringProject({id:'P-'+globalThis.crypto.randomUUID(),details,spec});
  actions.updateNetwork3d(openPortableProject(p));actions.setModule?.('3D Stress & Network');
 }catch(e){const status=host.querySelector('[data-engineering-project-status]');if(status)status.textContent=e.message+'; existing project and source retained.';}});
}
