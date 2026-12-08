import { createEngineeringProject,readEngineeringProject,inspectEngineeringProject,editProjectGeometry,reviseEngineeringProject } from '../../../src/engine/project/engineeringProject.js';
import { projectStatePatch,projectSettings } from './projectStore.js';
import { getNetworkEngineeringEdits } from './engineeringEditors.js';
import { getStressDraft,initialStressDraft } from './stressProjectUI.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const input=(kind,id,field,value,type='number')=>`<input type="${type}" ${type==='number'?'step="any"':''} data-project-kind="${kind}" data-project-id="${esc(id)}" data-project-field="${field}" value="${esc(value)}">`;
const select=(kind,id,field,value,opts)=>`<select data-project-kind="${kind}" data-project-id="${esc(id)}" data-project-field="${field}">${[...new Set([...(opts??[]),value??''])].map(v=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(v||'Unspecified')}</option>`).join('')}</select>`;
export function renderProjectPanel(state,geom){
  const n=state.network3d??{},p=n.sourceMode==='engineeringProject'?n.project:null;
  const warnings=p?inspectEngineeringProject(p):[];
  return `<section class="bundle-card"><h4>Engineering project</h4>
    <p><button data-project-action="capture">Create editable project from current source</button> <button data-project-action="open">Open project file</button> <input type="file" accept=".json,application/json" data-project-file hidden></p>
    ${n.projectStorageWarning?`<p class="warn">${esc(n.projectStorageWarning)}</p>`:''}
    ${n.projectMessage?`<p>${esc(n.projectMessage)}</p>`:''}
    ${p?`<label>Project name <input data-project-name value="${esc(p.name)}"></label> <span>Revision ${p.revision}</span>
    <button data-project-action="save">Export project file</button>
    <p>Geometry, support/fitting overrides, stress/load history and equipment inputs are saved together. Results can be recalculated. Removing a node leaves affected member references visible for repair. The member table edits base geometry; explicit overrides in the engineering editor retain precedence.</p>
    <h5>Nodes (mm)</h5><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>ID</th><th>X</th><th>Y</th><th>Z</th><th>Restraint</th><th></th></tr></thead><tbody>${geom.nodes.map(n=>`<tr><td>${esc(n.id)}</td>${['x','y','z'].map(k=>`<td>${input('UPDATE_NODE',n.id,k,n[k])}</td>`).join('')}<td>${select('UPDATE_NODE',n.id,'restraint',n.restraint??'FREE',['FREE','ANCHOR'])}</td><td><button data-project-action="removeNode" data-id="${esc(n.id)}">Remove</button></td></tr>`).join('')}</tbody></table></div>
    <button data-project-action="addNode">Add node</button>
    <h5>Members</h5><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>ID</th><th>Type</th><th>Start</th><th>End</th><th>OD mm</th><th>Wall mm</th><th>Material</th><th></th></tr></thead><tbody>${geom.segments.map(m=>`<tr><td>${esc(m.id)}</td><td>${select('UPDATE_MEMBER',m.id,'type',m.type,['PIPE','ELBOW','REDUCER','TEE','VALVE','FLANGE','GASKET'])}</td>
    ${['startNodeId','endNodeId'].map(k=>`<td>${select('UPDATE_MEMBER',m.id,k,m[k],['',...geom.nodes.map(n=>n.id)])}</td>`).join('')}
    <td>${input('UPDATE_MEMBER',m.id,'diameter',m.diameter)}</td><td>${input('UPDATE_MEMBER',m.id,'thickness',m.thickness)}</td><td>${input('UPDATE_MEMBER',m.id,'material',m.material,'text')}</td><td><button data-project-action="removeMember" data-id="${esc(m.id)}">Remove</button></td></tr>`).join('')}</tbody></table></div>
    <button data-project-action="addMember">Add member</button>
    ${warnings.length?`<ul>${warnings.map(w=>`<li>${esc(w.entityId??'')}: ${esc(w.message)}</li>`).join('')}</ul>`:''}`:''}</section>`;
}
export function bindProjectPanel(host,state,geom,actions){
  const n=state.network3d??{},p=n.sourceMode==='engineeringProject'?n.project:null;
  const publish=patch=>actions.updateNetwork3d?.(patch);
  const save=next=>publish({project:next,projectMessage:null});
  host.querySelectorAll('[data-project-action]').forEach(el=>el.addEventListener('click',()=>{
    try{
      const a=el.dataset.projectAction;
      if(a==='capture'){
        const id='P-'+(globalThis.crypto?.randomUUID?.()??Date.now().toString(36));
        const next=createEngineeringProject({id,name:p?.name??'Engineering project',geometry:geom,settings:{...projectSettings(n),solverId:n.solverId??'spatial-frame-3d'},edits:getNetworkEngineeringEdits(state).edits,stressDraft:getStressDraft(state),source:{mode:n.sourceMode,sourceId:p?.id??state.sectionDesigner?.selectedLineId??null}});
        publish({...projectStatePatch(next),projectMessage:'Editable project created.'});return;
      }
      if(a==='open'){host.querySelector('[data-project-file]')?.click();return;}
      if(!p)return;
      if(a==='save'){
        const blob=new Blob([JSON.stringify(p,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');
        link.href=url;link.download=(p.name||p.id).replace(/[^a-zA-Z0-9_-]+/g,'_')+'.engineering.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return;
      }
      const kind={addNode:'ADD_NODE',addMember:'ADD_MEMBER',removeNode:'REMOVE_NODE',removeMember:'REMOVE_MEMBER'}[a];
      if(kind)save(editProjectGeometry(p,{kind,id:el.dataset.id}));
    }catch(e){publish({projectMessage:e.message});}
  }));
  host.querySelector('[data-project-file]')?.addEventListener('change',async e=>{
    try{const file=e.target.files?.[0];if(!file)return;let next=readEngineeringProject(await file.text());
      next={...next,stressDraft:{...initialStressDraft(),...next.stressDraft}};
      publish({...projectStatePatch(next),projectMessage:'Project opened: '+next.name});
    }catch(err){publish({projectMessage:'Could not open project: '+err.message});}
  });
  if(!p)return;
  host.querySelector('[data-project-name]')?.addEventListener('change',e=>save(reviseEngineeringProject(p,{name:e.target.value})));
  host.querySelectorAll('[data-project-kind]').forEach(el=>el.addEventListener('change',()=>{
    try{const value=el.type==='number'?el.value===''?null:Number(el.value):el.value;
      const next=editProjectGeometry(p,{kind:el.dataset.projectKind,id:el.dataset.projectId,field:el.dataset.projectField,value});
      save(next);
    }catch(e){publish({projectMessage:e.message});}
  }));
}
