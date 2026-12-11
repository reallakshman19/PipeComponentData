import { supportKind,SUPPORT_PRESETS } from '../../../src/engine/frame/supportPresets.js';
import { GRAVITY_MM_S2, MM_PER_IN, N_PER_LBF } from '../../../src/engine/units.js';
import { staticMethodOptions } from '../common/analysisMethodView.js';
import { escapeSvgText as esc } from '../svg/safe.js';
import { COMPONENT_TABLE,tableComponentKinds,tableElbow } from './componentRouteModel.js';
import { screeningMethodOptions } from './screeningMethodOptions.js';

const names={PIPE:'Pipe',ELBOW:'Elbow',TEE:'Tee branch',REDUCER:'Reducer'};
const option=(v,label,current)=>`<option value="${esc(v)}"${v===current?' selected':''}>${esc(label)}</option>`;
const options=(values,current,label=v=>v)=>[...new Set([...values,current])].filter(v=>v!=null).map(v=>option(v,label(v),current)).join('');
const number=(attrs,value,label)=>`<input type="number" step="any" ${attrs} aria-label="${esc(label)}" value="${esc(value)}">`;
const rounded=value=>Number.isFinite(value)?Number(value.toPrecision(12)):'';
const header=labels=>`<thead><tr>${labels.map(label=>`<th scope="col">${esc(label)}</th>`).join('')}</tr></thead>`;
const empty=(count,message)=>`<tr><td colspan="${count}" class="muted">${message}</td></tr>`;
const loadOf=(route,node)=>route.settings?.nodeOverrides?.[node.id]?.loads??node.meta?.loads??{};
const presetOf=(route,node)=>supportKind({ ...node, meta: route.settings?.nodeOverrides?.[node.id]?.restraint
  ? {...node.meta,sketcherSupport:{restraint:route.settings.nodeOverrides[node.id].restraint}} : node.meta });
const formatted=(value,factor=1)=>Number.isFinite(value)?rounded(value*factor):'';

function nodeMarkup(route,lengthFactor,forceFactor) {
  return route.geometry.nodes.map(node=>{
    const support=presetOf(route,node),loads=loadOf(route,node);
    const connected=route.geometry.segments.some(s=>s.startNodeId===node.id||s.endNodeId===node.id);
    return `<tr data-component-node="${esc(node.id)}"><th scope="row">${esc(node.id)}</th>
      ${['x','y','z'].map(axis=>`<td>${number(`data-component-node-field="${axis}"`,formatted(node[axis],lengthFactor),node.id+' '+axis.toUpperCase())}</td>`).join('')}
      <td><select data-component-node-field="restraint" aria-label="${esc(node.id)} restraint">${options(SUPPORT_PRESETS,support,v=>v==='CUSTOM'?'Custom source restraint':v.replaceAll('_',' '))}</select></td>
      ${['x','y','z'].map(axis=>`<td>${number(`data-component-load="${axis}"`,formatted(loads[axis],forceFactor),node.id+' force '+axis.toUpperCase())}</td>`).join('')}
      <td><button type="button" data-component-remove-node aria-label="Remove ${esc(node.id)}"${connected?' disabled title="Remove connected components first"':''}>Remove</button></td></tr>`;
  }).join('');
}

function fittingFields(s,geometry,lengthFactor) {
  const edit=(kind,key,label,value)=>`<label>${label}${number(`data-component-${kind}="${key}" min="0"`,formatted(value,lengthFactor),s.id+' '+label)}</label>`;
  if(s.type==='ELBOW'){
    const elbow=tableElbow(s,geometry);
    return edit('elbow','radiusMm','Centerline radius',elbow.radiusMm)+
      `<label>Plane<select data-component-elbow="plane" aria-label="${esc(s.id)} plane">${options(['XY','XZ','YZ'],elbow.plane,v=>v==='SOURCE'?'Imported plane':v)}</select></label>
       <label>Turn<select data-component-elbow="turn" aria-label="${esc(s.id)} turn">${options(['LEFT','RIGHT'],elbow.turn,v=>v==='LEFT'?'Counterclockwise':'Clockwise')}</select></label>`;
  }
  if(s.type==='REDUCER')return edit('outlet','outletOdMm','Outlet OD',s.meta?.outletOdMm)+edit('outlet','outletWallMm','Outlet wall',s.meta?.outletWallMm);
  if(s.type==='TEE')return '<span class="muted">Use the common node of the two run pipes as From.</span>';
  return '';
}

function memberMarkup(route,lengthFactor) {
  const nodeIds=['',...route.geometry.nodes.map(n=>n.id)];
  return route.geometry.segments.map(s=>{
    const memberAttr=`data-component-member="${esc(s.id)}"`;
    const end=(key,label)=>`<td><select data-component-member-field="${key}" aria-label="${esc(s.id)} ${label}">${options(nodeIds,s[key],v=>v||'Choose node')}</select></td>`;
    const extended=fittingFields(s,route.geometry,lengthFactor);
    const od=s.meta?.pipe?.od_mm??s.meta?.od_mm??s.diameter,wall=s.meta?.pipe?.wall_mm??s.meta?.wall_mm??s.thickness;
    return `<tr ${memberAttr}><th scope="row">${esc(s.id)}</th>
      <td><select data-component-member-field="type" aria-label="${esc(s.id)} type">${options(tableComponentKinds,s.type,v=>names[v]??v)}</select></td>
      ${end('startNodeId','From')}${end('endNodeId','To')}
      <td>${number('data-component-member-field="diameter" min="0"',formatted(od,lengthFactor),s.id+' OD')}</td>
      <td>${number('data-component-member-field="thickness" min="0"',formatted(wall,lengthFactor),s.id+' wall')}</td>
      <td><input type="text" data-component-member-field="material" value="${esc(s.material)}" aria-label="${esc(s.id)} material"></td>
      <td><button type="button" data-component-remove-member aria-label="Remove ${esc(s.id)}">Remove</button></td></tr>
      ${extended?`<tr ${memberAttr} class="component-fitting-detail"><td colspan="8"><div>${extended}</div></td></tr>`:''}`;
  }).join('');
}

export function renderComponentRouteTable(b, sd, entry, study) {
  const {route,source}=entry,{errors,sourceIssue}=study;
  const imperial=b.units==='Imperial',length=imperial?'in':'mm',force=imperial?'lbf':'N',temp=imperial?'°F':'°C';
  const lengthFactor=imperial?1/MM_PER_IN:1,forceFactor=imperial?1/N_PER_LBF:1;
  const settings=route.settings??{};
  const shownTemp=v=>formatted(imperial?v:Number.isFinite(v)?(v-32)*5/9:null);
  const temperature=(key,base,label)=>{
    const members=new Set(route.geometry.segments.map(s=>s.meta?.[base]??settings[base]).filter(Number.isFinite));
    const placeholder=members.size===1?shownTemp(members.values().next().value)+' inherited':members.size>1?'Varies by member':'Enter temperature';
    return `<label>${label} (${temp})${number(`data-component-setting="${key}" data-temperature placeholder="${esc(placeholder)}"`,shownTemp(settings[key]),label)}</label>`;
  };
  return `<section class="bundle-card component-route-table" id="solver-inputs" tabindex="-1" data-component-route-table>
    <div class="bundle-card-head"><h3>Component table</h3><div class="solver-actions">
      ${source?`<button type="button" data-component-empty>Open standalone table</button><button type="button" data-component-return>Back to linked case</button>`:''}</div></div>
    <div class="bundle-form-grid">
      <label>Calculation method<select data-scr-field="mode">${screeningMethodOptions(COMPONENT_TABLE,sd.lines?.length)}</select></label>
      <label>Static method<select data-component-setting="staticAnalysisMethod">${staticMethodOptions(settings.staticAnalysisMethod,b.advancedMethods)}</select></label>
      <label>Thermal loading<select data-component-setting="thermalEnabled"><option value="false"${settings.thermalEnabled===false?' selected':''}>Off</option><option value="true"${settings.thermalEnabled!==false?' selected':''}>On</option></select></label>
      ${settings.thermalEnabled!==false?temperature('tOperateOverrideF','tOperate','Operating temperature')+temperature('tInstallOverrideF','tInstall','Installation temperature'):''}
      <label><input type="checkbox" data-component-gravity${settings.accelerationMmS2?.[2]===-GRAVITY_MM_S2?' checked':''}> Apply gravity</label>
    </div>
    <p class="solver-result-basis">${source?`Draft from ${esc(source.lineId)} · BASE inputs`:'Standalone route'} · X along rack, Y across rack, Z up</p>
    <div class="component-table-heading"><h4>Nodes and supports</h4><div class="solver-actions"><button type="button" data-component-add-node>Add node</button><button type="button" data-component-add-support>Add support</button></div></div>
    <div class="bundle-table-scroll" tabindex="0" aria-label="Editable nodes and supports"><table class="bundle-table">
      ${header(['Node',`X (${length})`,`Y (${length})`,`Z (${length})`,'Restraint',`Fx (${force})`,`Fy (${force})`,`Fz (${force})`,'Actions'])}
      <tbody>${nodeMarkup(route,lengthFactor,forceFactor)||empty(9,'Add nodes at pipe ends, fittings and supports.')}</tbody></table></div>
    <div class="component-table-heading"><h4>Pipe and fittings</h4><div class="solver-actions">
      ${tableComponentKinds.map(k=>`<button type="button" data-component-add-member="${k}">Add ${k==='TEE'?'tee':names[k].toLowerCase()}</button>`).join('')}</div></div>
    <div class="bundle-table-scroll" tabindex="0" aria-label="Editable pipe and fittings"><table class="bundle-table">
      ${header(['ID','Component','From','To',`OD (${length})`,`Wall (${length})`,'Material','Actions'])}
      <tbody>${memberMarkup(route,lengthFactor)||empty(8,'Connect two nodes with a pipe, elbow or reducer. A tee branch connects to the common node of two run pipes.')}</tbody></table></div>
    <div class="solver-actions component-save-actions">
      ${source?`<button type="button" class="solver-primary" data-component-save${errors.length||sourceIssue?' disabled':''}>Save route to ${esc(source.lineId)}</button>
      ${sourceIssue?`<button type="button" data-component-refresh>Copy current rack route</button>`:''}`:''}
      ${sourceIssue?`<p class="solver-field-issue" role="status">${esc(sourceIssue)}</p>`:''}
    </div>
  </section>`;
}
