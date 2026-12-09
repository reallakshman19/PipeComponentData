import {createDefaultEngine} from '../../../src/engine/index.js';
import {SAMPLE_ORTHO_3D} from '../network3d/samples.js';
const engine=createDefaultEngine();
export function legacyBenchmarkSpecs() {
  return [
    {
      id: 'BM-01-SPATIAL-EQUILIBRIUM',
      title: '3D Spatial Frame FEA: Orthogonal Loop Equilibrium & Stress Recovery',
      inputs: {geometry:SAMPLE_ORTHO_3D,settings:{densityKgM3:7850}},
      run: () => engine.runSolver('spatial-frame-3d', {geometry:SAMPLE_ORTHO_3D,settings:{densityKgM3:7850}}),
      assertions: [
        { key: 'status', path: 'status', expected: 'CALCULATED' },
        { key: 'freeResidualMax <= 1e-6', extract: (r) => r.residualMetrics.freeResidualMax <= 1e-6, expected: true },
        { key: 'eqForce <= 1e-4', extract: (r) => Math.max(...r.results.globalEquilibrium.slice(0, 3).map(Math.abs)) <= 1e-4, expected: true },
      ],
    },
    {
      id: 'BM-02-2D-NONPLANAR-GATE',
      title: '2D Screening Rejects 3D Non-Planar & Evaluates L-Shape',
      run: () => ({
        nonPlanar: engine.runSolver('simplified-2d', { geometry: SAMPLE_ORTHO_3D, params: { tOperate: 300 } }),
        lShape: engine.runSolver('simplified-2d', {
          geometry: { unit: 'ft', nodes: { A: { pos: [0, 0, 0] }, B: { pos: [20, 0, 0] }, C: { pos: [20, 40, 0] } }, segments: [{ id: '1', startNode: 'A', endNode: 'B' }, { id: '2', startNode: 'B', endNode: 'C' }] },
          params: { tOperate: 300, od_in: 8.625, wt_in:0.322, Sa_psi: 20000 },
        }),
      }),
      assertions: [
        { key: 'nonPlanar NOT_QUALIFIED', path: 'nonPlanar.status', expected: 'NOT_QUALIFIED' },
        { key: 'lShape PASSED', path: 'lShape.status', expected: 'PASSED' },
      ],
    },
    {
      id: 'BM-03-CLAPEYRON-LIFTOFF',
      title: 'Continuous beam: overhang reactions and positive released-support gap',
      run: () => engine.runSolver('continuous-span-lift-off', {
        supports: [{ siteId: 'S1', chainageMm: 0, twoWay: true }, { siteId: 'S2', chainageMm: 12000 }, { siteId: 'S3', chainageMm: 14000 }],
        loads: [{ startMm: 0, endMm: 22000, forceN: 22000 }], EINmm2:1e12,
      }),
      assertions: [
        { key: 'status CALCULATED', path: 'status', expected: 'CALCULATED' },
        { key: 'S2 released by overhang', extract: (r) => r.results.releasedSiteIds.includes('S2'), expected: true },
        {key:'R1 N',path:'results.reactionsBySiteId.S1',expected:22000*3000/14000},
        {key:'R3 N',path:'results.reactionsBySiteId.S3',expected:22000*11000/14000},
        {key:'positive gap',extract:r=>r.results.clearanceBySiteId.S2>0,expected:true},
      ],
    },
    {
      id: 'BM-04-GC3D-QUANTITATIVE',
      title: 'Thermal frame: restrained and free axial expansion',
      run: () => {
        const a={id:'A',pos:[0,0,0],type:'anchor'},b={id:'B',pos:[100,0,0],type:'anchor'};
        const route={unit:'in',includeSIF:false,segments:[{id:'S',startNode:'A',endNode:'B'}],params:{od_in:8.625,wt_in:0.322,E_psi:28.3e6,expansionInPer100ft:1.82}};
        return {fixed:engine.runSolver('gc3d-cantilever',{...route,nodes:[a,b]}),free:engine.runSolver('gc3d-cantilever',{...route,nodes:[a,{...b,type:'free'}]})};
      },
      assertions: [
        {key:'restrained nominal stress psi',path:'fixed.results.legResults.0.SE_psi',expected:28.3e6*1.82/1200},
        {key:'free nominal stress psi',path:'free.results.legResults.0.SE_psi',expected:0,absTol:1e-5},
        {key:'free displacement mm',path:'free.results.nodeResults.1.displacementMm.0',expected:100*25.4*1.82/1200},
      ],
    },
   ];
}
