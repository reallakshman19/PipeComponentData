import { runStressCalculation,cancelStressCalculation } from './stressWorkerClient.js';
import { createCalculationRecord,stressRecordCsv,saveCalculationRecord,listCalculationRecords,loadCalculationRecord,downloadCalculationFile } from './calculationArchive.js';
import { solveStressProjectKernel } from '../../../src/engine/frame/stressProject.js';
import {networkEditScope} from './stressScope.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>Number.isFinite(v)?v.toFixed(4):'—';
const select=(name,list,value)=>`<select data-stress-field="${esc(name)}">${list.map(([v,l])=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(l)}</option>`).join('')}</select>`;
const input=(name,value,type='number')=>`<input data-stress-field="${esc(name)}" type="${type}" ${type==='number'?'step="any"':''} value="${esc(value)}">`;
const field=(label,name,value,type)=>`<label>${esc(label)}${input(name,value,type)}</label>`;
const named=(name,label,items,value)=>`<label>${esc(label)}${select(name,items,value)}</label>`;
const ids=['F_r','F_l','F_c','M_r','M_l','M_c'];
const categories=['SUSTAINED','DISPLACEMENT','OCCASIONAL'];
const keys=['axial','inPlane','outOfPlane','torsion'];
const list=x=>x.map(v=>[v,v]);
export function initialStressDraft(){return {enabled:false,profile:{sectionWallBasis:'FRAME_EFFECTIVE'},pressure:{axialBasis:'UNSPECIFIED'},cases:[{id:'S',kind:'SUSTAINED'},{id:'O',kind:'OPERATING'}],combinations:[{id:'SUS',category:'SUSTAINED',caseId:'S'},{id:'EXP',category:'DISPLACEMENT',caseId:'O',referenceCaseId:'S'}],memberProfiles:{},nozzles:[],loadHistory:[]};}
export function getStressDraft(state){return state.network3d?.stressDrafts?.[networkEditScope(state)]??(state.network3d?.sourceMode==='editableRoute'&&Object.keys(state.network3d.portableProject?.stressDraft??{}).length?state.network3d.portableProject.stressDraft:initialStressDraft());}
const clean=o=>Object.fromEntries(Object.entries(o??{}).filter(([,v])=>v!==null&&v!==undefined&&v!==''));
export function buildStressProject(draft,baseSettings={}){
  const profile={...clean(draft.profile),indices:draft.profile?.indices??{}};
  const pressure=clean(draft.pressure);
  const cases=(draft.cases??[]).map(c=>{
    const settings={};
    const casePressure=clean({internalMPa:c.internalMPa,externalMPa:c.externalMPa});
    if(Object.keys(casePressure).length)settings.pressure=casePressure;
    if(c.operateF!=null)settings.caseOperateF=c.operateF;
    if(c.thermalStrain!=null)settings.caseThermalStrain=c.thermalStrain;
    if(c.loadNode&&c.loadDof&&Number.isFinite(c.loadValue)){
      const prev=baseSettings.nodeOverrides?.[c.loadNode]?.loads??{};
      settings.nodeOverrides={[c.loadNode]:{loads:{...prev,[c.loadDof]:c.loadValue}}};
    }
    if(c.loadTerms?.length)settings.nodeLoadTerms=c.loadTerms.map(t=>({...t}));
    return {id:c.id,kind:c.kind,stageId:c.stageId,continueFromCaseId:c.continueFromCaseId||undefined,operatingReferenceCaseId:c.operatingReferenceCaseId||undefined,settings:c.kind==='HISTORY'?{}:settings};
  });
  const connections=(draft.nozzles??[]).map(n=>({id:n.id,nodeId:n.nodeId,...(n.loadSource==='MEMBER_END'?{loadSource:'MEMBER_END',memberId:n.memberId,memberEnd:n.memberEnd??'START'}:{}),pointMm:[n.px,n.py,n.pz],orientation:{radial:[n.rx,n.ry,n.rz],longitudinal:[n.lx,n.ly,n.lz]},
    allowables:clean(n.allowables),allowableSource:n.allowableSource,interactionMethod:n.interactionMethod??'max',
    combinations:(n.caseIds??[]).filter(Boolean).map(id=>({id,terms:[{frameCase:id}]}))}));
  return {frameSettings:{...baseSettings,...(pressure.internalMPa!=null||pressure.externalMPa!=null?{pressure}:{}),caseInstallF:draft.installF??undefined},
    stressBasis:profile,memberStressBasis:draft.memberProfiles??{},cases,loadHistory:draft.loadHistory??[],combinations:draft.combinations,equipment:{connections}};
}
export function renderStressProjectPanel(state,geom,baseSettings){
  const d={...initialStressDraft(),...getStressDraft(state)},scope=networkEditScope(state),p=d.profile??{},pr=d.pressure??{};
  const selected=geom.segments.find(s=>s.id===d.selectedMemberId)??geom.segments[0];
  const mp=d.memberProfiles?.[selected?.id]??{};
  const caseOpts=d.cases.map(c=>[c.id,c.id]);
  const nodeOpts=[['','Select node'],...geom.nodes.map(n=>[n.id,n.id])];
  const signature=JSON.stringify([d,geom,baseSettings]);
  const saved=state.network3d?.stressResults?.[scope],fresh=saved?.signature===signature;
  const results=fresh?saved.result:null,job=state.network3d?.stressJobs?.[scope],history=state.network3d?.calculationHistory?.[scope]??[];
  const caseRows=d.cases.map((c,i)=>`<tr><td>${input('cases.'+i+'.id',c.id,'text')}</td><td>${select('cases.'+i+'.kind',list(['SUSTAINED','OPERATING','OCCASIONAL','THERMAL_ONLY','HISTORY']),c.kind)}</td>
  <td>${input('cases.'+i+'.operateF',c.operateF)}</td><td>${input('cases.'+i+'.thermalStrain',c.thermalStrain)}</td><td>${input('cases.'+i+'.internalMPa',c.internalMPa)}</td><td>${input('cases.'+i+'.externalMPa',c.externalMPa)}</td>
  <td>${select('cases.'+i+'.loadNode',nodeOpts,c.loadNode??'')}</td><td>${select('cases.'+i+'.loadDof',list(['x','y','z','rx','ry','rz']),c.loadDof??'x')}</td><td>${input('cases.'+i+'.loadValue',c.loadValue)}</td><td>${select('cases.'+i+'.stageId',[['','None'],...(d.loadHistory??[]).map(s=>[s.id,s.id])],c.stageId??'')}</td><td>${select('cases.'+i+'.continueFromCaseId',[['','None'],...d.cases.slice(0,i).map(c=>[c.id,c.id])],c.continueFromCaseId??'')}</td><td>${select('cases.'+i+'.operatingReferenceCaseId',[['','None'],...caseOpts],c.operatingReferenceCaseId??'')}</td><td><button data-stress-action="removeCase" data-index="${i}">Remove</button></td></tr>`).join('');
  const combos=d.combinations.map((c,i)=>`<tr><td>${input('combinations.'+i+'.id',c.id,'text')}</td><td>${select('combinations.'+i+'.category',list(categories),c.category)}</td><td>${select('combinations.'+i+'.caseId',caseOpts,c.caseId)}</td><td>${select('combinations.'+i+'.referenceCaseId',[['','None'],...caseOpts],c.referenceCaseId??'')}</td><td>${input('combinations.'+i+'.referenceModulusMPa',c.referenceModulusMPa)}</td><td>${input('combinations.'+i+'.referenceModulusSource',c.referenceModulusSource,'text')}</td><td><button data-stress-action="removeCombo" data-index="${i}">Remove</button></td></tr>`).join('');
  const indices=selected?categories.map(k=>`<tr><td>${k}</td>${keys.map(x=>`<td>${input('memberProfiles.'+selected.id+'.indices.'+k+'.'+x,mp.indices?.[k]?.[x])}</td>`).join('')}<td>${input('memberProfiles.'+selected.id+'.indices.'+k+'.source',mp.indices?.[k]?.source,'text')}</td></tr>`).join(''):'';
  const loadTerms=d.cases.map((c,i)=>`<h6>${esc(c.id)} additional load terms</h6><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Node</th><th>DOF</th><th>Operation</th><th>N / N·mm</th><th></th></tr></thead><tbody>${(c.loadTerms??[]).map((t,j)=>`<tr><td>${select('cases.'+i+'.loadTerms.'+j+'.nodeId',nodeOpts,t.nodeId??'')}</td><td>${select('cases.'+i+'.loadTerms.'+j+'.dof',list(['x','y','z','rx','ry','rz']),t.dof??'x')}</td><td>${select('cases.'+i+'.loadTerms.'+j+'.mode',list(['ADD','REPLACE']),t.mode??'ADD')}</td><td>${input('cases.'+i+'.loadTerms.'+j+'.value',t.value)}</td><td><button data-stress-action="removeTerm" data-index="${i}" data-term="${j}">Remove</button></td></tr>`).join('')}</tbody></table></div><button data-stress-action="addTerm" data-index="${i}">Add nodal load term</button>`).join('');
  const nozzleRows=d.nozzles.map((n,i)=>`<section class="bundle-card"><h5>Nozzle connection ${i+1}</h5><div class="bundle-inline-fields">
    ${field('Connection ID','nozzles.'+i+'.id',n.id,'text')}${named('nozzles.'+i+'.loadSource','Load source',list(['REACTION','MEMBER_END']),n.loadSource??'REACTION')}${named('nozzles.'+i+'.nodeId','Frame node',nodeOpts,n.nodeId??'')}${named('nozzles.'+i+'.memberId','Physical member',[['','Select member'],...geom.segments.map(s=>[s.id,s.id])],n.memberId??'')}${named('nozzles.'+i+'.memberEnd','Member end',list(['START','END']),n.memberEnd??'START')}
    ${['px','py','pz'].map((k,j)=>field('Nozzle point '+['X','Y','Z'][j]+' (mm)','nozzles.'+i+'.'+k,n[k])).join('')}
    ${['rx','ry','rz','lx','ly','lz'].map(k=>field(k[0]==='r'?'Radial '+k[1].toUpperCase():'Longitudinal '+k[1].toUpperCase(),'nozzles.'+i+'.'+k,n[k])).join('')}
    ${field('Vendor allowable source','nozzles.'+i+'.allowableSource',n.allowableSource,'text')}
    ${named('nozzles.'+i+'.interactionMethod','Interaction',list(['max','linear','srss']),n.interactionMethod??'max')}
    ${ids.map(k=>field(k+(k.startsWith('F')?' (N)':' (N·mm)'),'nozzles.'+i+'.allowables.'+k,n.allowables?.[k])).join('')}
    </div><p>Physical loads from selected solved cases:</p>${caseOpts.map(([id])=>`<label><input type="checkbox" data-stress-nozzle-case="${i}" value="${esc(id)}" ${n.caseIds?.includes(id)?'checked':''}> ${esc(id)}</label>`).join(' ')}
    <button data-stress-action="removeNozzle" data-index="${i}">Remove connection</button></section>`).join('');
  return `<section class="bundle-card"><h4>Pressure &amp; piping stress project</h4>
    <label><input type="checkbox" data-stress-field="enabled" ${d.enabled?'checked':''}> Enable stress/load-case editor</label>
    ${!d.enabled?'':`<p class="muted">Independent load cases, scaled histories and displacement-referenced continuation. Frozen operating tangent redistribution remains an independent sustained screen with warning; source-backed stress factors and allowables remain editable.</p>
    <div class="bundle-inline-fields">${field('Internal pressure (MPa)','pressure.internalMPa',pr.internalMPa)}${field('External pressure (MPa)','pressure.externalMPa',pr.externalMPa)}
    ${named('pressure.axialBasis','Pressure axial basis',list(['UNSPECIFIED','MEMBRANE_ONLY','CLOSED_END_EXTENSION','AXIAL_INCLUDED_IN_FRAME','OPEN_END']),pr.axialBasis)}
    <p class="muted">Open end: no automatic end thrust; transverse Poisson strain is included. Frame-owned axial: supply axial thrust through frame loads; transverse strain only is added. Closed end: automatic axial membrane and pressure strain; do not also add the same end thrust. Membrane only: no pressure strain solved. Enter zero explicitly for a known unpressurized side.</p>
    ${field('Installation temperature (°F)','installF',d.installF)}
    ${field('Code / edition','profile.codeEdition',p.codeEdition,'text')}${field('Allowable source','profile.source',p.source,'text')}
    ${field('Hot allowable (MPa)','profile.hotAllowableMPa',p.hotAllowableMPa)}${field('Cold allowable (MPa)','profile.coldAllowableMPa',p.coldAllowableMPa)}
    ${field('Range factor f','profile.stressRangeFactor',p.stressRangeFactor)}${field('Explicit range allowable (MPa)','profile.displacementAllowableMPa',p.displacementAllowableMPa)}
    ${field('Occasional factor','profile.occasionalFactor',p.occasionalFactor)}${field('Explicit occasional allowable (MPa)','profile.occasionalAllowableMPa',p.occasionalAllowableMPa)}
    ${field('Weld efficiency E','profile.weldEfficiency',p.weldEfficiency)}${field('Weld reduction W','profile.weldReduction',p.weldReduction)}${field('Pressure coefficient Y','profile.y',p.y)}
    ${field('Corrosion (mm)','profile.corrosionMm',p.corrosionMm)}${field('Mill tolerance (%)','profile.millTolerancePct',p.millTolerancePct)}
    ${named('profile.sectionWallBasis','Stress section',list(['FRAME_EFFECTIVE','NOMINAL_MINUS_CORROSION','NOMINAL']),p.sectionWallBasis??'FRAME_EFFECTIVE')}
    </div>
    <h5>Load states</h5><p class="muted">Temperature override uses shared material curves; explicit strain override uses existing elastic modulus. If both are set, temperature takes precedence. Case nodal load replaces the selected DOF value.</p>
    <div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>ID</th><th>Kind</th><th>Temperature °F</th><th>Strain</th><th>Internal MPa</th><th>External MPa</th><th>Load node</th><th>DOF</th><th>N / N·mm</th><th>History stage</th><th>Continue from</th><th>Operating reference</th><th></th></tr></thead><tbody>${caseRows}</tbody></table></div><button data-stress-action="addCase">Add load state</button>
    <h5>Sequential load history (constant stiffness and fixed base load pattern)</h5><p>Mechanical factor ≥0; thermal factor may reverse. Each HISTORY case replays all earlier stages to its selected checkpoint. Operating reference on a sustained case freezes active support tangent constraints only. Continue from an earlier operating/history case to transfer a nonlinear contact checkpoint to a new stiffness and load vector (discrete step).</p>
    <table class="bundle-table"><thead><tr><th>Stage ID</th><th>Mechanical factor</th><th>Thermal factor</th><th>Steps</th><th></th></tr></thead><tbody>${(d.loadHistory??[]).map((h,i)=>`<tr><td>${input('loadHistory.'+i+'.id',h.id,'text')}</td><td>${input('loadHistory.'+i+'.m',h.m)}</td><td>${input('loadHistory.'+i+'.t',h.t)}</td><td>${input('loadHistory.'+i+'.steps',h.steps)}</td><td><button data-stress-action="removeStage" data-index="${i}">Remove</button></td></tr>`).join('')}</tbody></table><button data-stress-action="addStage">Add history stage</button>
    ${loadTerms}
    <h5>Stress combinations</h5><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>ID</th><th>Category</th><th>Case</th><th>Reference</th><th>Comparison E (MPa, optional)</th><th>Comparison E source</th><th></th></tr></thead><tbody>${combos}</tbody></table></div><button data-stress-action="addCombo">Add combination</button>
    ${selected?`<h5>Member-specific stress basis</h5>${named('selectedMemberId','Member',geom.segments.map(s=>[s.id,s.id+' · '+s.type]),selected.id)}
    <div class="bundle-inline-fields">${field('Member hot allowable MPa','memberProfiles.'+selected.id+'.hotAllowableMPa',mp.hotAllowableMPa)}${field('Member cold allowable MPa','memberProfiles.'+selected.id+'.coldAllowableMPa',mp.coldAllowableMPa)}${field('Member allowable source','memberProfiles.'+selected.id+'.source',mp.source,'text')}</div>
    <table class="bundle-table"><thead><tr><th>Category</th><th>Axial</th><th>In-plane</th><th>Out-of-plane</th><th>Torsion</th><th>Index source</th></tr></thead><tbody>${indices}</tbody></table>`:''}
    <h5>Equipment nozzle loads</h5><p class="muted">Structural pipe-on-equipment wrench only; pressure membrane traction is not automatically added. Select node reaction or physical member end.</p>${nozzleRows}<button data-stress-action="addNozzle">Add nozzle connection</button>
    <p><button data-stress-action="calculate">Calculate stress project</button> <button data-stress-action="cancel">Cancel calculation</button> <button data-stress-action="calculateLocal">Calculate locally (fallback)</button> ${esc(job?.message??'')} ${saved&&!fresh?'Inputs changed — calculate updated cases.':''}</p>
    ${results?`<p><button data-stress-action="exportRun">Export calculation JSON</button> <button data-stress-action="exportCsv">Export stress CSV</button> <button data-stress-action="archive">Save calculation history</button></p>`:''}<button data-stress-action="history">Load saved history</button>
    ${history.map((h,i)=>`<p>${esc(h.createdAt)} · revision ${esc(h.projectRevision)} · ${esc(h.result?.status)} <button data-stress-action="exportHistory" data-index="${i}">Export saved result</button></p>`).join('')}
    ${renderStressResults(results)}`}</section>`;
}
function renderStressResults(result){
  if(!result)return '';
  const combos=Object.entries(result.results?.combinations??{}).map(([id,c])=>`<h5>${esc(id)} — ${esc(c.status)}</h5>${c.diagnostic?`<p>${esc(c.diagnostic)}</p>`:''}<div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Member</th><th>Stress MPa</th><th>Allowable MPa</th><th>Ratio</th><th>Required nominal wall mm</th><th>Pressure wall status</th><th>Basis / missing inputs</th></tr></thead><tbody>${Object.entries(c.records??{}).map(([k,r])=>`<tr><td>${esc(k)}</td><td>${fmt(r.stressMPa)}</td><td>${fmt(r.allowableMPa)}</td><td>${fmt(r.ratio)}</td><td>${fmt(r.pressureDesign?.requiredNominalMm)}</td><td>${esc(r.pressureDesign?.status??'—')}</td><td>${esc([r.status,r.pressureBasis,r.diagnostic,...(r.missing??[]),...(r.warnings??[])].filter(Boolean).join('; '))}</td></tr>`).join('')}</tbody></table></div>`).join('');
  const pressure=Object.entries(result.results?.frames??{}).flatMap(([id,f])=>Object.entries(f.results?.elementResults??{}).filter(([,e])=>e.pressure).map(([k,e])=>`<tr><td>${esc(id+' / '+k)}</td><td>${fmt(e.pressure.internalMPa)}</td><td>${fmt(e.pressure.stress.inner.hoopMPa)}</td><td>${fmt(e.pressure.stress.outer.hoopMPa)}</td><td>${fmt(e.pressure.axialMembraneMPa)}</td><td>${fmt(e.pressureStrain)}</td><td>${fmt(e.pressureCombinedPeakSample?.result.governing.vonMisesMPa)}</td></tr>`)).join('');
  const equipment=Object.entries(result.results?.equipment?.connections??{}).flatMap(([id,c])=>Object.entries(c.records??{}).map(([k,r])=>`<tr><td>${esc(id+' / '+k)}</td>${ids.map(x=>`<td>${fmt(r.local?.[x])}</td>`).join('')}<td>${fmt(r.vendor?.ratio)}</td><td>${esc(r.status+' '+(r.diagnostic??''))}</td></tr>`)).join('');
  return `<h4>Calculated comparisons — ${esc(result.status)}</h4>${combos}${pressure?`<h5>Pressure stress components (circular section)</h5><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Case/member</th><th>P MPa</th><th>Inner hoop MPa</th><th>Outer hoop MPa</th><th>Axial membrane MPa</th><th>Extension strain</th><th>Recovered combined VM MPa</th></tr></thead><tbody>${pressure}</tbody></table></div>`:''}
    ${equipment?`<h5>Equipment local nozzle loads</h5><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Connection / case</th>${ids.map(x=>`<th>${x} (${x.startsWith('F')?'N':'N·mm'})</th>`).join('')}<th>Vendor ratio</th><th>Result</th></tr></thead><tbody>${equipment}</tbody></table></div>`:''}
    ${Object.entries(result.results?.frames??{}).filter(([,f])=>f.results?.contactHistory?.checkpoints?.length).map(([id,f])=>`<h5>History — ${esc(id)}</h5><table class="bundle-table"><thead><tr><th>Checkpoint</th><th>Mechanical</th><th>Thermal</th><th>Contact states</th><th>Friction work estimate N·mm</th></tr></thead><tbody>${f.results.contactHistory.checkpoints.map(c=>`<tr><td>${esc(c.id)}</td><td>${fmt(c.mechanicalFactor)}</td><td>${fmt(c.thermalFactor)}</td><td>${esc(Object.entries(c.states).map(([k,v])=>k+': '+v).join(', '))}</td><td>${fmt(c.frictionWorkEstimateNmm)}</td></tr>`).join('')}</tbody></table>`).join('')}
    <ul>${(result.warnings??[]).map(w=>`<li>${esc(w)}</li>`).join('')}</ul>`;
}
export function bindStressProjectPanel(host,state,geom,baseSettings,actions){
  const scope=networkEditScope(state),d={...initialStressDraft(),...getStressDraft(state)},publish=next=>actions.updateNetwork3d?.({stressDrafts:{...state.network3d?.stressDrafts,[scope]:next}});
  host.querySelectorAll('[data-stress-field]').forEach(el=>el.addEventListener('change',()=>{
    const next=JSON.parse(JSON.stringify(d)),path=el.dataset.stressField.split('.');
    const v=el.type==='checkbox'?el.checked:el.type==='number'?(el.value===''?null:Number(el.value)):el.value;
    let o=next;
    // Member IDs may contain dots: use the selected source ID as a single map key.
    if(path[0]==='memberProfiles'){
      const selected=geom.segments.find(s=>s.id===d.selectedMemberId)??geom.segments[0];
      const prefix='memberProfiles.'+selected.id+'.';
      path.splice(0,path.length,'memberProfiles',selected.id,...el.dataset.stressField.slice(prefix.length).split('.'));
    }
    for(const key of path.slice(0,-1)){o[key]??={};o=o[key];}
    o[path.at(-1)]=v;publish(next);
  }));
  host.querySelectorAll('[data-stress-nozzle-case]').forEach(el=>el.addEventListener('change',()=>{
    const next=JSON.parse(JSON.stringify(d)),n=next.nozzles[Number(el.dataset.stressNozzleCase)],set=new Set(n.caseIds??[]);if(el.checked)set.add(el.value);else set.delete(el.value);n.caseIds=[...set];publish(next);
  }));
  host.querySelectorAll('[data-stress-action]').forEach(el=>el.addEventListener('click',()=>{
    const a=el.dataset.stressAction,i=Number(el.dataset.index),next=JSON.parse(JSON.stringify(d));
    if(a==='cancel'){cancelStressCalculation();return;}
    const project=buildStressProject(d,baseSettings),signature=JSON.stringify([d,geom,baseSettings]);
    const announce=message=>actions.publishNetworkStressJob?.(scope,{message});
    if(a==='calculate'||a==='calculateLocal'){
      const jobId=actions.beginNetworkStressJob?.(scope,signature)??signature;
      const provenance={projectId:scope.startsWith('project:')?scope.slice(8):scope,projectRevision:scope.startsWith('project:')?state.network3d?.portableProject?.revision??null:null,createdAt:new Date().toISOString()};
      const publishResult=result=>actions.completeNetworkStressJob?.(scope,jobId,{signature,result,provenance});
      if(a==='calculateLocal'){cancelStressCalculation();try{publishResult(solveStressProjectKernel({geometry:geom,project}));}catch(e){publishResult({status:'UNDEFINED',warnings:[e.message],results:{}});}return;}
      runStressCalculation(geom,project).then(publishResult,e=>actions.failNetworkStressJob?.(scope,jobId,e.message+' Use local calculation if worker unavailable.'));return;
    }
    if(a==='history'){listCalculationRecords(scope.startsWith('project:')?scope.slice(8):scope).then(rows=>actions.publishNetworkCalculationHistory?.(scope,rows.sort((a,b)=>b.createdAt.localeCompare(a.createdAt))),e=>announce(e.message));return;}
    if(a==='exportHistory'){const h=state.network3d?.calculationHistory?.[scope]?.[i];if(h)loadCalculationRecord(h.id).then(record=>{if(record)downloadCalculationFile(h.id+'.calculation.json',JSON.stringify(record,null,2),'application/json');else announce('Saved result not found.');},e=>announce(e.message));return;}
    if(['archive','exportRun','exportCsv'].includes(a)){
      const saved=state.network3d?.stressResults?.[scope];if(!saved||saved.signature!==signature)return;
      const record=createCalculationRecord({id:'RUN-'+(globalThis.crypto?.randomUUID?.()??Date.now()),projectId:saved.provenance?.projectId??scope,projectRevision:saved.provenance?.projectRevision??null,signature,geometry:geom,project,result:saved.result,createdAt:saved.provenance?.createdAt??new Date().toISOString()});
      if(a==='exportRun')downloadCalculationFile(record.id+'.calculation.json',JSON.stringify(record,null,2),'application/json');
      if(a==='exportCsv')downloadCalculationFile(record.id+'.stress.csv',stressRecordCsv(record),'text/csv;charset=utf-8');
      if(a==='archive')saveCalculationRecord(record).then(()=>announce('Calculation saved in history.'),e=>announce(e.message+' Export remains available.'));
      return;
    }
    if(a==='addCase'){let n=1;while(next.cases.some(c=>c.id==='CASE'+n))n++;next.cases.push({id:'CASE'+n,kind:'OCCASIONAL',loadDof:'x'});}
    if(a==='removeCase')next.cases.splice(i,1);
    if(a==='addStage'){const list=next.loadHistory??=[];let n=1;while(list.some(s=>s.id==='H'+n))n++;list.push({id:'H'+n,m:1,t:0,steps:12});}
    if(a==='removeStage')next.loadHistory.splice(i,1);
    if(a==='addTerm')(next.cases[i].loadTerms??=[]).push({dof:'x',mode:'ADD'});
    if(a==='removeTerm')next.cases[i].loadTerms.splice(Number(el.dataset.term),1);
    if(a==='addCombo'){let n=1;while(next.combinations.some(c=>c.id==='COMBO'+n))n++;next.combinations.push({id:'COMBO'+n,category:'OCCASIONAL',caseId:next.cases[0]?.id??'',referenceCaseId:next.cases[0]?.id??''});}
    if(a==='removeCombo')next.combinations.splice(i,1);
    if(a==='addNozzle'){let n=1;while(next.nozzles.some(c=>c.id==='NZ'+n))n++;next.nozzles.push({id:'NZ'+n,allowables:{},caseIds:[]});}
    if(a==='removeNozzle')next.nozzles.splice(i,1);
    publish(next);
  }));
}
