import { createDiagnostic, SEVERITY } from './ruleEngine.js';

export const ENGINEERING_LEVEL = Object.freeze({
  LINEAR_ELASTIC_FRAME: 'LINEAR_ELASTIC_FRAME',
  SCREENING: 'SCREENING',
  EMPIRICAL: 'EMPIRICAL',
  DESIGN_AID: 'DESIGN_AID',
});

export const SOLVER_STATUS = Object.freeze({
  CALCULATED: 'CALCULATED',
  PASSED: 'PASSED',
  SCREENING_ONLY: 'SCREENING_ONLY',
  PARTIAL: 'PARTIAL',
  FAILED: 'FAILED',
  NOT_QUALIFIED: 'NOT_QUALIFIED',
  MISSING_DATA: 'MISSING_DATA',
  UNSUPPORTED_GEOMETRY: 'UNSUPPORTED_GEOMETRY',
  UNDEFINED: 'UNDEFINED',
});

const STATUS_RANK = Object.freeze({
  ERROR: 100,
  FAILED: 90,
  UNDEFINED: 85,
  MISSING_DATA: 80,
  NOT_QUALIFIED: 65,
  UNSUPPORTED_GEOMETRY: 60,
  PARTIAL: 50,
  SCREENING_ONLY: 40,
  PASSED: 15,
  CALCULATED: 10,
});

export function worstStatus(statuses = [], fallback = SOLVER_STATUS.CALCULATED) {
  const valid = statuses.filter(Boolean);
  if (!valid.length) return fallback;
  return valid.reduce(
    (worst, item) => ((STATUS_RANK[item] ?? 0) > (STATUS_RANK[worst] ?? 0) ? item : worst),
    valid[0],
  );
}

export function classifyGeometryApplicability(geometry = {}) {
  const nodes = Array.isArray(geometry.nodes) ? geometry.nodes : Object.entries(geometry.nodes || {}).map(([id, v]) => ({ id, ...v }));
  const segments = geometry.segments || [];
  const diagnostics = [];

  if (!nodes.length || !segments.length) {
    return {
      topologyClass: 'EMPTY',
      isPlanar: false,
      planarAxes: null,
      hasBranches: false,
      eligibleSolvers: [],
      diagnostics: [createDiagnostic({ code: 'EMPTY_TOPOLOGY', severity: SEVERITY.ERROR, message: 'No nodes or segments present.' })],
    };
  }

  const pts = nodes.map((n) => (Array.isArray(n.pos) ? n.pos : [Number(n.x || 0), Number(n.y || 0), Number(n.z || 0)]));
  const spread = [0, 1, 2].map((ax) => Math.max(...pts.map((p) => p[ax])) - Math.min(...pts.map((p) => p[ax])));
  const activeAxes = ['X', 'Y', 'Z'].filter((_, i) => spread[i] > 1e-3);
  const sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),norm=a=>Math.hypot(...a);
  const vectors=pts.map(p=>sub(p,pts[0]));
  const axis=vectors.reduce((a,b)=>norm(b)>norm(a)?b:a,[0,0,0]),scale=norm(axis),tol=Math.max(1e-3,scale*1e-9);
  const normal=vectors.map(v=>cross(axis,v)).reduce((a,b)=>norm(b)>norm(a)?b:a,[0,0,0]);
  const isLinear=scale<=tol||norm(normal)<=scale*tol;
  const planarNormal=isLinear?null:normal.map(v=>v/norm(normal));
  const isPlanar=isLinear||vectors.every(v=>Math.abs(dot(v,planarNormal))<=tol);

  const degree = new Map();
  for (const s of segments) {
    const a = s.startNodeId ?? s.startNode;
    const b = s.endNodeId ?? s.endNode;
    degree.set(a, (degree.get(a) || 0) + 1);
    degree.set(b, (degree.get(b) || 0) + 1);
  }
  const hasBranches = nodes.some((n) => (degree.get(n.id) || 0) >= 3 || ['tee', 'branch', 'olet'].includes(String(n.type || '').toLowerCase()))
    || segments.some((s) => ['TEE', 'BRANCH', 'OLET'].includes(String(s.compType || s.type || '').toUpperCase()));

  if (!isPlanar) {
    diagnostics.push(createDiagnostic({
      code: 'NON_PLANAR_3D_DISQUALIFIES_2D',
      severity: SEVERITY.INFO,
      message: 'Geometry is non-coplanar within the spatial tolerance; 2D planar screening is not applicable.',
    }));
  }
  if (hasBranches) {
    diagnostics.push(createDiagnostic({
      code: 'BRANCH_TOPOLOGY_DISQUALIFIES_GC3D',
      severity: SEVERITY.INFO,
      message: 'Branch/tee junction detected; route to branch-screening or spatial-frame-3d.',
    }));
  }

  const topologyClass = hasBranches ? 'BRANCHED_NETWORK' : !isPlanar ? 'ORTHOGONAL_3D' : isLinear ? 'LINEAR_1D' : 'PLANAR_2D';
  const eligibleSolvers = ['spatial-frame-3d'];
  if (isPlanar && !hasBranches) eligibleSolvers.push('simplified-2d');
  if (!hasBranches) eligibleSolvers.push('gc3d-cantilever');
  if (hasBranches) eligibleSolvers.push('branch-screening');
  eligibleSolvers.push('continuous-span-lift-off');

  return { topologyClass, isPlanar, activeAxes, planarNormal, isLinear, hasBranches, eligibleSolvers, diagnostics };
}
