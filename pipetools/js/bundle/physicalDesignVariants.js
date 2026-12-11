// Explicit node/guide/support edits through the existing canonical editor.
import {routeEditPatch,routeIssues} from '../network3d/geometryEditor.js';
import {rackPhysicalEditorView,applyRackPhysicalEditorPatch} from '../network3d/rackPhysicalEditor.js';
import {supportKind,SUPPORT_PRESETS} from '../../../src/engine/frame/supportPresets.js';
export function parsePhysicalProfiles(project,text){
 const profiles=new Map(),seen=new Set();
 for(const [index,raw] of String(text??'').split(/\r?\n/).entries()){
  if(!raw.trim()||raw.trim().startsWith('#'))continue;
  const [profile,lineId,nodeId,x,y,z,restraint,group,...extra]=raw.split(',').map(v=>v.trim());
  if(extra.length||!profile||!lineId||!nodeId)throw Error('Physical row '+(index+1)+': profile,line,node,X,Y,Z,restraint,group (blank fields keep).');
  if(!project.lines?.find(l=>l.id===lineId)?.physicalRoute?.geometry?.nodes?.some(n=>n.id===nodeId))throw Error('Unknown physical source '+lineId+'/'+nodeId);
  const key=JSON.stringify([profile,lineId,nodeId]);if(seen.has(key))throw Error('Duplicate physical profile node '+lineId+'/'+nodeId);seen.add(key);
  const coordinates={};for(const [k,v] of [['x',x],['y',y],['z',z]])if(v){const n=Number(v);if(!Number.isFinite(n))throw Error('Invalid '+k+' on '+nodeId);coordinates[k]=n;}
  if(restraint&&!SUPPORT_PRESETS.includes(restraint))throw Error('Unknown restraint '+restraint);
  const actions=[];if(Object.keys(coordinates).length)actions.push({kind:'moveNode',id:nodeId,value:coordinates});
  if(restraint)actions.push({kind:'node',id:nodeId,key:'restraint',value:restraint});
  if(group)actions.push({kind:'node',id:nodeId,key:'rackGroup',value:group.toLowerCase()==='none'?'':group});
  if(actions.length){const p=profiles.get(profile)??{id:profile,edits:[]};p.edits.push({lineId,nodeId,actions});profiles.set(profile,p);}
 }
 return [{id:'Keep physical routes',edits:[]},...profiles.values()];
}
export function applyPhysicalDesign(project,edits=[]){
 let sectionDesigner=project;
 for(const e of edits){
  let view=rackPhysicalEditorView({sectionDesigner,network3d:{}},e.lineId);
  if(!view?.editableGeometry.nodes.some(n=>n.id===e.nodeId))throw Error('Physical proposal source missing: '+e.lineId+'/'+e.nodeId);
  for(const action of e.actions){
   if(action.id!==e.nodeId||!['moveNode','node'].includes(action.kind)||action.kind==='node'&&!['restraint','rackGroup'].includes(action.key))throw Error('Unsupported physical proposal operation.');
   const n=view.editableGeometry.nodes.find(n=>n.id===e.nodeId);
   if(action.kind==='moveNode'&&Object.entries(action.value).every(([k,v])=>n[k]===v))continue;
   if(action.kind==='node'&&action.key==='restraint'&&supportKind(n)===action.value)continue;
   if(action.kind==='node'&&action.key==='rackGroup'&&(n.meta?.rackGroup??'')===action.value)continue;
   // Use canonical editor even when a named preset matches the label; custom DOF can differ.
   const patch=routeEditPatch(view,action);
   sectionDesigner=applyRackPhysicalEditorPatch({sectionDesigner,network3d:{}},e.lineId,patch).sectionDesigner;
   view=rackPhysicalEditorView({sectionDesigner,network3d:{}},e.lineId);
  }
 }return sectionDesigner;
}
export function physicalDesignWarnings(project,edits=[]){return [...new Set(edits.map(e=>e.lineId))].flatMap(id=>routeIssues(project.lines.find(l=>l.id===id)?.physicalRoute?.geometry??{}).map(w=>id+': '+w));}
export const describePhysicalEdits=edits=>(edits??[]).map(e=>e.lineId+'/'+e.nodeId+': '+e.actions.map(a=>a.kind==='moveNode'?Object.entries(a.value).map(([k,v])=>k.toUpperCase()+'='+v+' mm').join(' '):a.key+'='+String(a.value||'none')).join('; '));
