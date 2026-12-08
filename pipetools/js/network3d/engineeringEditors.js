// Source-scoped edits: the imported/project model remains unchanged until a project save is implemented.
const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const axes=['x','y','z','rx','ry','rz'];
const opt=(values,sel)=>values.map(([v,l])=>`<option value="${esc(v)}" ${v===sel?'selected':''}>${esc(l)}</option>`).join('');
const input=(name,value,attrs='')=>`<input type="number" step="any" data-n3d-field="${name}" value="${esc(value)}" ${attrs}>`;
const field=(label,name,value,attrs='')=>`<label>${esc(label)}${input(name,value,attrs)}</label>`;
const format=v=>Number.isFinite(v)?v.toFixed(6):'—';
export function networkEditScope(state){
  const n=state.network3d??{};
  if(n.sourceMode==='engineeringProject'&&n.project)return 'project:'+n.project.id;
  if(n.sourceMode==='sectionLine')return 'sectionLine:'+String(state.sectionDesigner?.selectedLineId??state.sectionDesigner?.lines?.[0]?.id??'');
  return n.sourceMode??'sectionLine';
}
export function getNetworkEngineeringEdits(state){
  const scope=networkEditScope(state);
  return {scope,edits:state.network3d?.engineeringEdits?.[scope]??{}};
}
export function applyNetworkMemberEdits(geom,edits){
  return {...geom,segments:geom.segments.map(s=>{
    const e=edits.memberOverrides?.[s.id];if(!e)return s;
    const meta={...s.meta,...e,...(e.od_mm!=null||e.wall_mm!=null?{pipe:{...s.meta?.pipe,od_mm:e.od_mm??s.meta?.pipe?.od_mm??s.meta?.od_mm??s.diameter,wall_mm:e.wall_mm??s.meta?.pipe?.wall_mm??s.meta?.wall_mm??s.thickness}}:{}),fittingProperties:{...s.meta?.fittingProperties,...e.fittingProperties},componentStiffness:{...s.meta?.componentStiffness,...e.componentStiffness}};
    return {...s,diameter:e.od_mm??s.diameter,thickness:e.wall_mm??s.thickness,meta};
  })};
}
function effectiveNode(n,o={}){
  const m=n.meta??{};
  const restraint={...(n.restraint==='ANCHOR'?Object.fromEntries(axes.map(k=>[k,true])):{}),...m.sketcherSupport?.restraint,...o.restraint};
  const loads={...m.loads,...o.loads};
  for(const [r,k] of [['rx','mx'],['ry','my'],['rz','mz']])loads[r]=loads[r]??loads[k];
  return {restraint,loads,springs:{...m.springs,...o.springs},movement:{...m.movement,...o.movement},contact:o.contact??m.contact,massKg:o.massKg??m.massKg};
}
const fittingFields=[['In-plane flexibility k','inPlaneFlexibility'],['Out-of-plane flexibility k','outOfPlaneFlexibility'],['Torsional flexibility k','torsionalFlexibility'],['In-plane stress factor i','inPlaneSif'],['Out-of-plane stress factor i','outOfPlaneSif']];
const stiffnessFields=[['EA (N)','EA_N'],['EIy (N·mm²)','EIy_Nmm2'],['EIz (N·mm²)','EIz_Nmm2'],['GJ (N·mm²)','GJ_Nmm2']];
export function renderNetworkEngineeringEditors(geom,edits){
  const node=geom.nodes.find(n=>n.id===edits.selectedNodeId)??geom.nodes[0],member=geom.segments.find(s=>s.id===edits.selectedMemberId)??geom.segments[0];
  if(!node||!member)return '';
  const n=effectiveNode(node,edits.nodeOverrides?.[node.id]),c=n.contact??{},active=!!n.contact&&c.enabled!==false;
  const m=applyNetworkMemberEdits({segments:[member]},edits).segments[0].meta??{};
  const dofRows=axes.map((k,i)=>`<tr><td>${k.toUpperCase()}</td><td><input type="checkbox" data-n3d-field="restraint.${k}" ${n.restraint[k]?'checked':''}></td>
    <td>${input('loads.'+k,n.loads[k],i<3?'aria-label="Force N"':'aria-label="Moment N mm"')}</td>
    <td>${input('springs.'+k,n.springs[k],'min="0"')}</td><td>${input('movement.'+k,n.movement[k])}</td></tr>`).join('');
  const contactOptions=[['NONE','None / bilateral only'],['INCLINED','Inclined normal'],...['x','y','z'].flatMap(k=>[['+'+k,'+'+k.toUpperCase()],['-'+k,'−'+k.toUpperCase()]])];
  const cv=active?(c.normalVector?'INCLINED':(c.normalSign===-1?'-':'+')+c.normalAxis):'NONE';
  const center=m.massCenter,offsets=m.rigidEndOffsetsMm??[0,0];
  return `<section class="bundle-card"><h4>Node loads &amp; support editor</h4>
    <div class="bundle-inline-fields"><label>Node<select data-n3d-field="selectedNodeId">${opt(geom.nodes.map(n=>[n.id,n.id]),node.id)}</select></label>
    <label>Unilateral contact normal<select data-n3d-field="contact.mode">${opt(contactOptions,cv)}</select></label>
    ${['x','y','z'].map((k,i)=>field('Inclined normal '+k,'contact.normalVector.'+i,c.normalVector?.[i])).join('')}
    ${field('Gap (mm)','contact.gapMm',c.gapMm??0,'min="0"')}
    ${field('Plane movement (mm, +normal)','contact.settlementMm',c.settlementMm??0)}
    ${field('Contact stiffness (N/mm; blank = rigid)','contact.normalStiffnessNPerMm',c.normalStiffnessNPerMm,'min="0"')}
    ${field('Friction coefficient μ','contact.frictionCoefficient',c.frictionCoefficient??0,'min="0"')}
    ${field('Nodal mass (kg)','massKg',n.massKg,'min="0"')}
    </div><p class="muted">Selecting a contact normal replaces the bilateral restraint and prescribed displacement on that axis. A positive normal reaction pushes away from the contact plane. Blank movement = not prescribed.</p>
    <div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>DOF</th><th>Fixed</th><th>Force (N) / moment (N·mm)</th><th>Spring (N/mm or N·mm/rad)</th><th>Movement (mm / rad)</th></tr></thead><tbody>${dofRows}</tbody></table></div>
    <button type="button" data-n3d-reset="node" class="detail-icon-btn">Reset selected node edits</button></section>
    <section class="bundle-card"><h4>Member / fitting engineering editor</h4>
    <div class="bundle-inline-fields"><label>Source member<select data-n3d-field="selectedMemberId">${opt(geom.segments.map(s=>[s.id,s.id+' · '+s.type]),member.id)}</select></label>
    ${field('Outside diameter (mm)','od_mm',m.pipe?.od_mm??m.od_mm??member.diameter,'min="0"')}
    ${field('Wall (mm)','wall_mm',m.pipe?.wall_mm??m.wall_mm??member.thickness,'min="0"')}
    ${field('Explicit modulus (MPa)','modulusMPa',m.modulusMPa,'min="0"')}
    ${field('Explicit thermal strain','thermalStrain',m.thermalStrain)}
    ${['x','y','z'].map((k,i)=>field('Local Z direction '+k,'localZDirection.'+i,m.localZDirection?.[i])).join('')}
    ${fittingFields.map(([l,k])=>field(l,'fittingProperties.'+k,m.fittingProperties?.[k],'min="0"')).join('')}
    ${stiffnessFields.map(([l,k])=>field(l,'componentStiffness.'+k,m.componentStiffness?.[k],'min="0"')).join('')}
    ${field('Rigid start arm (mm)','rigidEndOffsetsMm.0',offsets[0],'min="0"')}
    ${field('Rigid end arm (mm)','rigidEndOffsetsMm.1',offsets[1],'min="0"')}
    ${member.meta?.massOwnerId?`<label>Mass ownership<select data-n3d-field="massScope">${opt([['OWNER','Physical component total'],['CHILD','This member only']],m.massScope??'OWNER')}</select></label>`:''}
    ${field('Component body mass (kg)','massKgMember',m.massKg??(m.massScope!=='CHILD'?m.massOwnerSpec?.massKg:undefined),'min="0"')}
    <label>Body mass placement<select data-n3d-field="massCenter.mode">${opt([['DISTRIBUTED','Distributed'],['POINT','Point centre of gravity']],center?'POINT':'DISTRIBUTED')}</select></label>
    ${field('CG station fraction (0–1)','massCenter.positionFraction',center?.positionFraction??.5,'min="0" max="1"')}
    ${['x','y','z'].map((k,i)=>field('CG local '+k+' offset (mm)','massCenter.offsetLocalMm.'+i,center?.offsetLocalMm?.[i]??0)).join('')}
    </div><p class="muted">Blank stiffness/flexibility uses the selected section or fitting model. Rigid arms require a positive elastic core. Point CG offsets are in the local member axes. Local Z direction is projected perpendicular to a straight member; arc geometry establishes the bend plane. Stress factors are engineering inputs, not certified code values.</p>
    <button type="button" data-n3d-reset="member" class="detail-icon-btn">Reset selected member edits</button></section>`;
}
export function bindNetworkEngineeringEditors(host,state,geom,actions){
  const {scope,edits}=getNetworkEngineeringEdits(state);
  const node=geom.nodes.find(n=>n.id===edits.selectedNodeId)??geom.nodes[0],member=geom.segments.find(s=>s.id===edits.selectedMemberId)??geom.segments[0];
  if(!node||!member)return;
  const publish=next=>actions.updateNetwork3d?.({engineeringEdits:{...state.network3d?.engineeringEdits,[scope]:next}});
  const nodeMap=edits.nodeOverrides??{},memberMap=edits.memberOverrides??{};
  const writeNode=o=>publish({...edits,nodeOverrides:{...nodeMap,[node.id]:o}});
  const writeMember=o=>publish({...edits,memberOverrides:{...memberMap,[member.id]:o}});
  const nodeCurrent=effectiveNode(node,nodeMap[node.id]);
  const memberMeta=applyNetworkMemberEdits({segments:[member]},edits).segments[0].meta??{};
  host.querySelectorAll('[data-n3d-field]').forEach(el=>el.addEventListener('change',()=>{
    const [group,key,index]=el.dataset.n3dField.split('.'),value=el.type==='checkbox'?el.checked:el.tagName==='SELECT'?el.value:el.value.trim()===''?null:Number(el.value);
    if(group==='selectedNodeId'||group==='selectedMemberId'){publish({...edits,[group]:value});return;}
    if(group==='contact'){
      const o={...nodeMap[node.id]},c={...nodeCurrent.contact};
      if(key==='mode'){
        if(value==='NONE'){writeNode({...o,contact:{...c,enabled:false}});return;}
        if(value==='INCLINED'){writeNode({...o,contact:{...c,enabled:true,normalVector:c.normalVector??[0,0,1]},restraint:{...o.restraint,x:false,y:false,z:false},movement:{...o.movement,x:null,y:null,z:null}});return;}
        const axis=value.slice(1);writeNode({...o,contact:{...c,enabled:true,normalVector:null,normalAxis:axis,normalSign:value[0]==='-'?-1:1},restraint:{...o.restraint,[axis]:false},movement:{...o.movement,[axis]:null}});return;
      }
      if(key==='normalVector'){const v=[...(c.normalVector??[0,0,1])];v[Number(index)]=value??0;writeNode({...o,contact:{...c,normalVector:v}});return;}
      writeNode({...o,contact:{...c,enabled:c.enabled??!!nodeCurrent.contact,[key]:value}});return;
    }
    if(['restraint','loads','springs','movement'].includes(group)){const o={...nodeMap[node.id]};writeNode({...o,[group]:{...o[group],[key]:value}});return;}
    if(group==='massKg'){writeNode({...nodeMap[node.id],massKg:value});return;}
    const o={...memberMap[member.id]};
    if(['od_mm','wall_mm','modulusMPa','thermalStrain'].includes(group)){writeMember({...o,[group]:value});return;}
    if(group==='localZDirection'){const v=[...(memberMeta.localZDirection??[0,0,1])];v[Number(key)]=value??0;writeMember({...o,localZDirection:v.every(x=>x===0)?null:v});return;}
    if(group==='massScope'){writeMember({...o,massScope:value});return;}
    if(group==='massKgMember'){writeMember({...o,massKg:value,massScope:o.massScope??memberMeta.massScope??'OWNER'});return;}
    if(group==='rigidEndOffsetsMm'){const offsets=[...(memberMeta.rigidEndOffsetsMm??[0,0])];offsets[Number(key)]=value??0;writeMember({...o,rigidEndOffsetsMm:offsets});return;}
    if(group==='massCenter'){
      const c={...(memberMeta.massCenter??{positionFraction:.5,offsetLocalMm:[0,0,0]})};
      if(key==='mode'&&value==='DISTRIBUTED'){writeMember({...o,massCenter:null});return;}
      if(key==='positionFraction')c.positionFraction=value??.5;
      if(key==='offsetLocalMm'){c.offsetLocalMm=[...c.offsetLocalMm];c.offsetLocalMm[Number(index)]=value??0;}
      writeMember({...o,massCenter:c});return;
    }
    if(['fittingProperties','componentStiffness'].includes(group))writeMember({...o,[group]:{...o[group],[key]:value}});
  }));
  host.querySelectorAll('[data-n3d-reset]').forEach(el=>el.addEventListener('click',()=>{
    if(el.dataset.n3dReset==='node'){const next={...nodeMap};delete next[node.id];publish({...edits,nodeOverrides:next});}
    else{const next={...memberMap};delete next[member.id];publish({...edits,memberOverrides:next});}
  }));
}
export function renderContactResults(res){
  const results=res?.results,rows=Object.values(results?.contactResults??{}),h=results?.contactHistory;
  if(!rows.length)return '';
  return `<section class="bundle-card"><h4>Nonlinear support contact results</h4>
  <p>Path: ${esc(h?.path??results.contact?.model??'Single increment')} · ${h?`Mechanical ${format(h.mechanicalFactor*100)}% · Thermal ${format(h.thermalFactor*100)}% · ${esc(h.acceptedSteps)} accepted steps / ${esc(h.iterations)} iterations · `:''}${results.contactConverged?'Converged':h?.resultBasis==='LAST_CONVERGED_STAGE'?'Last converged load stage; requested history incomplete':'Nonconverged equilibrium iterate'}</p>
  <div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Node</th><th>State</th><th>Normal (N)</th><th>Signed clearance (mm)</th><th>Friction (N)</th><th>Limit (N)</th><th>Fx / Fy / Fz (N)</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.contactId??r.nodeId)}</td><td>${esc(r.state)}</td><td>${format(r.normalReactionN)}</td><td>${format(r.separationMm)}</td><td>${format(r.tangentialReactionN)}</td><td>${format(r.frictionLimitN)}</td><td>${r.forceN.map(format).join(' / ')}</td></tr>`).join('')}</tbody></table></div>
  <p>Incremental friction work estimate: ${format(h?.frictionWorkEstimateNmm)} N·mm. Negative clearance for an elastic contact represents spring compression.</p></section>`;
}
