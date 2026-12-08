import { getNetworkEngineeringEdits } from './engineeringEditors.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const select=(name,i,value,options)=>`<select data-constraint-field="${name}" data-index="${i}">${options.map(v=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(v||'Unspecified')}</option>`).join('')}</select>`;
const number=(name,i,value)=>`<input type="number" step="any" data-constraint-field="${name}" data-index="${i}" value="${esc(value)}">`;
export function renderConstraintEditors(geom,edits,res){
  const node=geom.nodes.find(n=>n.id===edits.selectedNodeId)??geom.nodes[0],links=edits.rigidLinks??geom.rigidLinks??[];
  const stops=node?(edits.nodeOverrides?.[node.id]?.contacts??node.meta?.contacts??[]):[];
  const nodes=['',...geom.nodes.map(n=>n.id)];
  return `<section class="bundle-card"><h4>Rigid-body connections and clearance stops</h4>
  <p>Rigid links transfer translation, rotation, force and moment without elastic stiffness. Ground restraints belong at the master, not a rigid slave.</p>
  <table class="bundle-table"><thead><tr><th>Master</th><th>Slave</th><th></th></tr></thead><tbody>${links.map((l,i)=>`<tr><td>${select('masterNodeId',i,l.masterNodeId,nodes)}</td><td>${select('slaveNodeId',i,l.slaveNodeId,nodes)}</td><td><button data-constraint-action="removeLink" data-index="${i}">Remove</button></td></tr>`).join('')}</tbody></table><button data-constraint-action="addLink">Add rigid link</button>
  <h5>Additional stops — ${esc(node?.id??'Select node')}</h5><p>Frictionless axis-aligned stops; opposing stops need positive net clearance. Single contact editor remains available for friction/inclined support.</p>
  <table class="bundle-table"><thead><tr><th>Stop</th><th>Normal</th><th>Gap mm</th><th>Settlement mm</th><th>Stiffness N/mm</th><th></th></tr></thead><tbody>${stops.map((s,i)=>`<tr><td>${esc(s.id)}</td><td>${select('direction',i,(s.normalSign===-1?'-':'+')+s.normalAxis,['+x','-x','+y','-y','+z','-z'])}</td><td>${number('gapMm',i,s.gapMm)}</td><td>${number('settlementMm',i,s.settlementMm)}</td><td>${number('normalStiffnessNPerMm',i,s.normalStiffnessNPerMm)}</td><td><button data-constraint-action="removeStop" data-index="${i}">Remove</button></td></tr>`).join('')}</tbody></table><button data-constraint-action="addStop" ${node?'':'disabled'}>Add stop</button>
  ${res?.results?.rigidLinkResults?.length?`<h5>Rigid connection wrenches (on slave, N / N·mm)</h5><table class="bundle-table"><thead><tr><th>Master → slave</th><th>Force</th><th>Moment</th><th>Kinematic residual</th></tr></thead><tbody>${res.results.rigidLinkResults.map(r=>`<tr><td>${esc(r.masterNodeId+' → '+r.slaveNodeId)}</td><td>${r.slaveWrench.slice(0,3).map(v=>v.toFixed(3)).join(' / ')}</td><td>${r.slaveWrench.slice(3).map(v=>v.toFixed(3)).join(' / ')}</td><td>${r.kinematicResidual.toExponential(3)}</td></tr>`).join('')}</tbody></table>`:''}</section>`;
}
export function bindConstraintEditors(host,state,geom,actions){
  const {scope,edits}=getNetworkEngineeringEdits(state),node=geom.nodes.find(n=>n.id===edits.selectedNodeId)??geom.nodes[0];
  const links=edits.rigidLinks??geom.rigidLinks??[],stops=edits.nodeOverrides?.[node?.id]?.contacts??node?.meta?.contacts??[];
  const publish=e=>actions.updateNetwork3d?.({engineeringEdits:{...state.network3d?.engineeringEdits,[scope]:e}});
  const writeStops=(v,axis)=>{if(!node)return;const o=edits.nodeOverrides?.[node.id]??{};publish({...edits,nodeOverrides:{...edits.nodeOverrides,[node.id]:{...o,contacts:v,...(axis?{restraint:{...o.restraint,[axis]:false},movement:{...o.movement,[axis]:null}}:{})}}});};
  host.querySelectorAll('[data-constraint-field]').forEach(el=>el.addEventListener('change',()=>{
    const k=el.dataset.constraintField,i=Number(el.dataset.index),v=el.type==='number'?(el.value===''?null:Number(el.value)):el.value;
    if(k==='masterNodeId'||k==='slaveNodeId'){publish({...edits,rigidLinks:links.map((l,j)=>j===i?{...l,[k]:v}:l)});return;}
    const next=stops.map((s,j)=>j===i?k==='direction'?{...s,normalAxis:v[1],normalSign:v[0]==='-'?-1:1}:{...s,[k]:v}:s);writeStops(next,k==='direction'?v[1]:null);
  }));
  host.querySelectorAll('[data-constraint-action]').forEach(el=>el.addEventListener('click',()=>{
    const a=el.dataset.constraintAction,i=Number(el.dataset.index);
    if(a==='addLink')publish({...edits,rigidLinks:[...links,{masterNodeId:'',slaveNodeId:''}]});
    if(a==='removeLink')publish({...edits,rigidLinks:links.filter((_,j)=>j!==i)});
    if(a==='addStop'){let n=1;while(stops.some(s=>s.id==='S'+n))n++;writeStops([...stops,{id:'S'+n,normalAxis:'z',normalSign:1,gapMm:0,frictionCoefficient:0}],'z');}
    if(a==='removeStop')writeStops(stops.filter((_,j)=>j!==i));
  }));
}
