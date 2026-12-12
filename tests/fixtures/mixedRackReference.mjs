// Independent cold geometry and virtual-work calculation for the shipped mixed rack.
// Dimensions come from the preset and PIPE40 rows. Material values follow its screening table.
const FT = 304.8;
const SPAN = 100 * FT;
const GRAVITY = 9.80665;
const ELASTIC = 28.3e6 * 0.006894757293168;
const SHEAR = ELASTIC / (2 * (1 + 0.3));
const STRAIN = 1.82 / 1200;
const DENSITY = 7850;
const GAUSS = [[(1 - Math.sqrt(3 / 5)) / 2, 5 / 18], [0.5, 4 / 9], [(1 + Math.sqrt(3 / 5)) / 2, 5 / 18]];
const AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const ZERO = [0, 0, 0];
const ORIGINAL_SUPPORTS_FT = [10, 90];
export const REVISED_SUPPORTS_FT = [10, 25, 40, 60, 75, 90];

const LINES = {
  L1: { od: 273, wall: 9.27, insulation: 0, flangeOd: 406.4, y: -450, z: 4600, widthFt: 12, depthFt: -8, riseFt: 0 },
  L2: { od: 219.1, wall: 8.18, insulation: 0, flangeOd: 342.9, y: 450, z: 4600, widthFt: 8, depthFt: 6, riseFt: 0 },
  L3: { od: 168.3, wall: 7.11, insulation: 0, flangeOd: 279.4, y: 0, z: 10600, widthFt: 10, depthFt: -7, riseFt: 6 },
};

const plus = (a, b) => a.map((v, i) => v + b[i]);
const minus = (a, b) => a.map((v, i) => v - b[i]);
const scale = (a, k) => a.map(v => v * k);
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u];
const magnitude = a => Math.hypot(...a);

function solveLinear(matrix, rhs) {
  const a = matrix.map((row, i) => [...row, rhs[i]]), n = a.length;
  for (let i = 0; i < n; i += 1) {
    let pivot = i;
    for (let k = i + 1; k < n; k += 1) if (Math.abs(a[k][i]) > Math.abs(a[pivot][i])) pivot = k;
    if (Math.abs(a[pivot][i]) < 1e-15) throw new Error('Singular virtual-work matrix');
    [a[i], a[pivot]] = [a[pivot], a[i]];
    a[i] = scale(a[i], 1 / a[i][i]);
    for (let k = i + 1; k < n; k += 1) a[k] = minus(a[k], scale(a[i], a[k][i]));
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i -= 1) x[i] = a[i][n] - dot(a[i].slice(0, n), x);
  return x;
}

function loopNodes({ y, z, widthFt, depthFt, riseFt, supportsFt }) {
  const left = (SPAN - widthFt * FT) / 2, right = SPAN - left;
  const crownY = y + depthFt * FT, crownZ = z + riseFt * FT;
  const supports = supportsFt.map(ft => [ft * FT, y, z]);
  return [
    [0, y, z], ...supports.filter(p => p[0] < left), [left, y, z],
    ...(riseFt ? [[left, y, crownZ]] : []), [left, crownY, crownZ], [right, crownY, crownZ],
    ...(riseFt ? [[right, y, crownZ]] : []), [right, y, z], ...supports.filter(p => p[0] > right), [SPAN, y, z],
  ];
}

function wrenchAt(points, spans, segmentIndex, station, loads, gravity) {
  const active = spans[segmentIndex];
  const cut = plus(active.start, scale(active.direction, station));
  let force = [...ZERO], moment = [...ZERO];
  for (const load of loads) {
    if (load.node <= segmentIndex) continue;
    force = plus(force, load.force);
    moment = plus(moment, plus(load.moment, cross(minus(points[load.node], cut), load.force)));
  }
  if (gravity) for (let j = segmentIndex; j < spans.length; j += 1) {
    const { start, direction, length } = spans[j];
    const begin = j === segmentIndex ? station : 0;
    const center = plus(start, scale(direction, (length + begin) / 2));
    const distributed = [0, 0, -gravity * (length - begin)];
    force = plus(force, distributed);
    moment = plus(moment, cross(minus(center, cut), distributed));
  }
  return { force, moment };
}

function virtualResult(points, spans, area, inertia, loadPerMm, supports) {
  const end = points.length - 1;
  // Release the far anchor and vertical supports. Require zero displacement in the released directions.
  const unitForce = (node, force) => ({ node, force, moment: ZERO });
  const supportProbes = [...AXES.map(axis => unitForce(end, axis)),
    ...AXES.map(axis => ({ node: end, force: ZERO, moment: scale(axis, 1000) })),
    ...supports.map(node => unitForce(node, AXES[2]))];
  const count = supportProbes.length;
  const probes = [...supportProbes, ...points.slice(1, -1).map((_, i) => unitForce(i + 1, AXES[2]))];
  const matrix = Array.from({ length: probes.length }, () => Array(count).fill(0));
  const free = Array(probes.length).fill(0);
  for (const [i, span] of spans.entries()) for (const [fraction, weight] of GAUSS) {
    const u = span.direction, step = weight * span.length;
    const loads = probes.map(p => wrenchAt(points, spans, i, fraction * span.length, [p], 0));
    const dead = wrenchAt(points, spans, i, fraction * span.length, [], loadPerMm);
    const flex = (a, b) => {
      const aT = dot(a.moment, u), bT = dot(b.moment, u);
      return dot(a.force, u) * dot(b.force, u) / (ELASTIC * area)
        + (dot(a.moment, b.moment) - aT * bT) / (ELASTIC * inertia) + aT * bT / (SHEAR * 2 * inertia);
    };
    for (let j = 0; j < probes.length; j += 1) {
      free[j] += step * (flex(loads[j], dead) + dot(loads[j].force, u) * STRAIN);
      for (let k = 0; k < count; k += 1) matrix[j][k] += step * flex(loads[j], loads[k]);
    }
  }
  const factors = solveLinear(matrix.slice(0, count), scale(free.slice(0, count), -1));
  const loads = probes.slice(0, count).map((p, i) => ({ node: p.node, force: scale(p.force, factors[i]), moment: scale(p.moment, factors[i]) }));
  const first = wrenchAt(points, spans, 0, 0, loads, loadPerMm);
  const reactions = {
    0: [...scale(first.force, -1), ...scale(first.moment, -1)],
    ...Object.fromEntries(supports.map((node, i) => [node, [0, 0, factors[i + 6], 0, 0, 0]])),
    [end]: [...factors.slice(0, 3), ...scale(factors.slice(3, 6), 1000)],
  };
  const verticalDisplacements = [0, ...matrix.slice(count).map((row,i) => free[count+i]+dot(row,factors)), 0];
  return { loads, reactions, verticalDisplacements };
}

function peakNominalStress(points, spans, loads, gravity, area, inertia, radius) {
  let peak = 0;
  for (const [i, span] of spans.entries()) for (let k = 0; k <= 500; k += 1) {
    const { force, moment } = wrenchAt(points, spans, i, span.length * k / 500, loads, gravity);
    const axial = Math.abs(dot(force, span.direction)) / area;
    const twist = dot(moment, span.direction), bend = magnitude(cross(moment, span.direction));
    peak = Math.max(peak, Math.hypot(axial + bend * radius / inertia, Math.sqrt(3) * twist * radius / (2 * inertia)));
  }
  return peak;
}

export function mixedRackLineReference(id, patch = {}) {
  const line = { ...LINES[id], supportsFt: ORIGINAL_SUPPORTS_FT, ...patch };
  const beamTopMm = line.z;
  line.z += line.od / 2 + (line.insulation > 0 ? line.insulation + 100 : 0);
  const points = loopNodes(line), crown = points.findIndex(p => p[1] !== line.y);
  const supports = line.supportsFt.map(ft => points.findIndex(p => p[0] === ft * FT));
  const spans = points.slice(1).map((end, i) => {
    const start = points[i], relative = minus(end, start), length = magnitude(relative);
    return { start, length, direction: scale(relative, 1 / length) };
  });
  const bore = line.od - 2 * line.wall;
  const area = Math.PI / 4 * (line.od ** 2 - bore ** 2), inertia = Math.PI / 64 * (line.od ** 4 - bore ** 4);
  const insulationArea = Math.PI / 4 * ((line.od + 2 * line.insulation) ** 2 - line.od ** 2);
  const massPerMm = (DENSITY * area + insulationArea * (line.insulationDensity ?? 0)) / 1e9, gravity = massPerMm * GRAVITY;
  const length = SPAN + 2 * (Math.abs(line.depthFt) + line.riseFt) * FT;
  const { loads, ...solution } = virtualResult(points, spans, area, inertia, gravity, supports);
  return { ...line, ...solution, beamTopMm, points, crown, length, massKg: length * massPerMm, weightN: length * gravity,
    crownZDisplacement: solution.verticalDisplacements[crown], minimumNodeDzMm: Math.min(...solution.verticalDisplacements),
    elasticMPa: ELASTIC, thermalStrain: STRAIN, peakStressMPa: peakNominalStress(points, spans, loads, gravity, area, inertia, line.od / 2) };
}
