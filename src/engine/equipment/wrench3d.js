const finite = (x) => typeof x === 'number' && Number.isFinite(x);
const isVec = (v, n) => Array.isArray(v) && v.length === n && v.every(finite);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const unit = (v) => {
  if (!isVec(v, 3) || Math.hypot(...v) < 1e-12) throw new Error('Invalid nozzle direction vector.');
  const mag = Math.hypot(...v);
  return v.map((x) => x / mag);
};

export function nozzleAxes(radial, longitudinal) {
  const r = unit(radial);
  const v = unit(longitudinal);
  const proj = dot(r, v);
  const l = unit(v.map((x, i) => x - proj * r[i]));
  return [r, l, cross(r, l)];
}

export function translateWrench(w, pointMm) {
  if (!isVec(w?.forceN, 3) || !isVec(w?.momentNmm, 3) || !isVec(w?.pointMm, 3) || !isVec(pointMm, 3)) {
    throw new Error('Complete 3D wrench and target point required.');
  }
  const offset = w.pointMm.map((v, i) => v - pointMm[i]);
  const mShift = cross(offset, w.forceN);
  return {
    ...w,
    pointMm: [...pointMm],
    forceN: [...w.forceN],
    momentNmm: w.momentNmm.map((v, i) => v + mShift[i]),
  };
}

export function fromFrameReaction(frameResult, geometry, nodeId) {
  if(!frameResult||frameResult.status&&frameResult.status!=='CALCULATED'||frameResult.results?.contactConverged===false)throw Error('Complete frame reaction unavailable for requested full-load state.');
  if(frameResult?.results?.sustainedBasis?.method==='FROZEN_OPERATING_TANGENT')throw Error('Incremental frozen support results are not physical nozzle operating reactions.');
  const n = geometry?.nodes?.find((node) => node.id === nodeId);
  const r = frameResult?.nodeResults?.[nodeId] ?? frameResult?.results?.nodeResults?.[nodeId];
  if (!n || !isVec(r?.reaction, 6)) throw new Error(`Spatial reaction unavailable at ${nodeId}.`);
  if (!r.fixed?.length && !r.springs?.some((x) => x > 0) && !r.contact) {
    throw new Error(`Node ${nodeId} is not a restrained equipment connection.`);
  }
  return {
    forceN: r.reaction.slice(0, 3).map((v) => -v),
    momentNmm: r.reaction.slice(3).map((v) => -v),
    pointMm: [n.x, n.y, n.z],
    source: 'PIPE_ON_EQUIPMENT',
    contactState:r.contact?.state??null,
    nodeId,
  };
}

export function combineWrenches(terms = [], pointMm) {
  if (!Array.isArray(terms) || !terms.length) throw new Error('Load combination terms cannot be empty.');
  const forceN = [0, 0, 0];
  const momentNmm = [0, 0, 0];
  for (const { wrench, factor = 1 } of terms) {
    if (!finite(factor)) throw new Error('Non-finite load combination factor.');
    const shifted = translateWrench(wrench, pointMm);
    for (let i = 0; i < 3; i += 1) {
      forceN[i] += factor * shifted.forceN[i];
      momentNmm[i] += factor * shifted.momentNmm[i];
    }
  }
  return { forceN, momentNmm, pointMm: [...pointMm], source: 'SIGNED_LINEAR_COMBINATION' };
}

export function toNozzleLoads(wrench, pointMm, orientation) {
  const axes = nozzleAxes(orientation.radial, orientation.longitudinal);
  const shifted = translateWrench(wrench, pointMm);
  const f = axes.map((a) => dot(a, shifted.forceN));
  const m = axes.map((a) => dot(a, shifted.momentNmm));
  return {
    axes,
    forceN: f,
    momentNmm: m,
    F_r: f[0], F_l: f[1], F_c: f[2],
    M_r: m[0], M_l: m[1], M_c: m[2],
    pointMm: shifted.pointMm,
  };
}

/** Pipe-on-equipment wrench at the selected physical member end.
 * The end vector is the force acting ON the member; negate it and rotate from
 * the member basis to global axes. Pressure membrane traction is not inserted.
 */
export function fromFrameMemberEnd(frame,geometry,memberId,end){
  if(!frame||frame.status!=='CALCULATED'||frame.results?.contactConverged===false)throw Error('Complete frame member end unavailable.');
  if(frame?.results?.sustainedBasis?.method==='FROZEN_OPERATING_TANGENT')throw Error('Incremental frozen support results are not physical nozzle member-end loads.');
  if(!['START','END'].includes(end))throw Error('Select START or END of a physical member.');
  const source=geometry?.segments?.find(s=>s.id===memberId);
  if(!source)throw Error('Source member not found: '+memberId);
  const nodeId=end==='START'?source.startNodeId:source.endNodeId;
  const node=geometry.nodes?.find(n=>n.id===nodeId);
  const matches=Object.values(frame.results?.elementResults??{}).filter(e=>e.sourceMemberId===memberId&&(end==='START'?e.startNodeId:e.endNodeId)===nodeId);
  if(matches.length!==1||!node)throw Error('Physical member-end mapping is ambiguous or unavailable: '+memberId);
  const e=matches[0],v=e.localEndForces,i=end==='START'?0:6;
  if(!isVec(v,12)||!Array.isArray(e.localAxes)||e.localAxes.length!==3)throw Error('Invalid local member wrench.');
  const global=local=>[0,1,2].map(j=>-e.localAxes.reduce((sum,a,k)=>sum+a[j]*local[k],0));
  return {forceN:global(v.slice(i,i+3)),momentNmm:global(v.slice(i+3,i+6)),pointMm:[node.x,node.y,node.z],source:'MEMBER_ON_EQUIPMENT',memberId,end,nodeId};
}
