/** Isolated UI state & sample generator for 3D Iso Draw (zero link to other solvers). */

import {
  ISO3D_SKETCH_SCHEMA,
  createEmptyIsoDoc,
  extricateRouteFromNode,
} from '../../../src/iso3d/isoRouteModel.js';
import { createDefaultCamera, fitCameraToPoints } from '../../../src/iso3d/isoCamera.js';
import { assignCatalogRowToSegment } from '../../../src/iso3d/isoCatalogBinding.js';
import { applySegmentProcessProperties, applyNodeSupport } from '../../../src/iso3d/isoProcessAndSupportModel.js';

export function createInitialIso3dState() {
  return {
    doc: createEmptyIsoDoc(),
    camera: createDefaultCamera(),
    toolMode: 'DRAW',
    drawType: 'PIPE',
    stepperMode: 'seg',
    drawExpanded: false,
    procSection: 'pt',
    splitFraction: 0.5,
    lockedAxis: 'AUTO',
    inputMode: 'AXIS',
    draftPlane: '3D',
    draftElevationMm: 0,
    xyzInput: '2000, 0, 0',
    rangeLengthInput: '2000',
    rangeUnit: 'mm',
    activeDrawer: null, // 'spec' | 'edit' | 'process' | 'support' | 'solver' | null
    supportTargetNodeId: 'N1',
    processTargetSegId: null,
    cascadeDownstream: true,
    errorBanner: null,
    infoBanner: null,
    overlay: { heatmap: true, displaced: true, dispScaleMode: 'auto', dispPhase: 1, reactions: false, labels: true, nts: typeof window !== 'undefined' && window.innerWidth < 768 },
    solverMode: 'AUTO',
    solverConfig: {
      accelerationMmS2: [0, 0, -9806.65],
      tempUnit: 'F',
      pressureUnit: 'MPa',
      allowableMPa: null,
    },
    catalog: {
      family: null,
      rows: [],
      pipeRows: [],
      supportRows: [],
      filters: {},
      preferBranch: false,
      loading: false,
      issues: [],
    },
    job: { status: 'IDLE', requestId: 0, solverId: null, result: null, error: null },
    livePreview: null,
    dragPreview: null,
    reroutePreview: null,
  };
}

/** Build a ready-to-solve 3D Z-Loop sample with 8" Sch 40 Carbon Steel, 350°F, 1.5 MPa, Anchor + Guide. */
export function buildSampleZLoopDoc() {
  let doc = createEmptyIsoDoc();
  doc = extricateRouteFromNode(doc, { axis: '+X', lengthMm: 3000, type: 'PIPE' });
  doc = extricateRouteFromNode(doc, { axis: '+Z', lengthMm: 2000, type: 'PIPE' });
  doc = extricateRouteFromNode(doc, { axis: '+Y', lengthMm: 2500, type: 'PIPE' });

  const samplePipe = {
    id: 'PIPE|NPS8|SCH40|SAMPLE',
    componentType: 'PIPE',
    subtype: 'SEAMLESS',
    nps: '8',
    schedule: '40',
    odMm: 219.08,
    wallMm: 8.18,
    materialFamily: 'Carbon Steel',
    weightKgPerM: 42.55,
  };
  doc = assignCatalogRowToSegment(doc, 'S1', samplePipe, { cascade: true }).doc;
  doc = applySegmentProcessProperties(doc, 'S1', {
    tOperate: 350,
    tInstall: 70,
    internalMPa: 1.5,
    axialBasis: 'MEMBRANE_ONLY',
    fluidDensityKgM3: 1000,
    allowableMPa: 137.9,
  }, { cascade: true }).doc;
  doc = applyNodeSupport(doc, 'N1', { preset: 'ANCHOR' }).doc;
  doc = applyNodeSupport(doc, 'N4', { preset: 'GUIDE' }).doc;
  doc.activeNodeId = 'N4';
  doc.selectedSegmentId = 'S1';
  doc.selectedNodeId = null;
  return {
    doc,
    camera: fitCameraToPoints(doc.nodes.map((n) => [n.x, n.y, n.z]), createDefaultCamera(), { width: 520, height: 340 }),
  };
}

/** Strip transient job/catalog buffers when persisting iso3d state inside session storage. */
export function serializeIso3dSession(isoState) {
  if (!isoState?.doc) return null;
  return {
    schema: ISO3D_SKETCH_SCHEMA,
    doc: { ...isoState.doc, history: { past: [], future: [] } },
    camera: isoState.camera,
    rangeLengthInput: isoState.rangeLengthInput,
    rangeUnit: isoState.rangeUnit,
    lockedAxis: isoState.lockedAxis,
    draftPlane: isoState.draftPlane,
    draftElevationMm: isoState.draftElevationMm,
    solverMode: isoState.solverMode,
    solverConfig: isoState.solverConfig,
    cascadeDownstream: isoState.cascadeDownstream,
  };
}

export function restoreIso3dSession(saved, baseState = createInitialIso3dState()) {
  if (!saved || saved.schema !== ISO3D_SKETCH_SCHEMA || !saved.doc) return baseState;
  return {
    ...baseState,
    doc: { ...createEmptyIsoDoc(), ...saved.doc, history: { past: [], future: [] } },
    camera: { ...createDefaultCamera(), ...(saved.camera ?? {}) },
    rangeLengthInput: saved.rangeLengthInput ?? baseState.rangeLengthInput,
    rangeUnit: saved.rangeUnit ?? baseState.rangeUnit,
    lockedAxis: saved.lockedAxis ?? 'AUTO',
    draftPlane: saved.draftPlane ?? '3D',
    draftElevationMm: Number.isFinite(saved.draftElevationMm) ? saved.draftElevationMm : 0,
    solverMode: saved.solverMode ?? 'AUTO',
    solverConfig: { ...baseState.solverConfig, ...(saved.solverConfig ?? {}) },
    cascadeDownstream: saved.cascadeDownstream !== false,
  };
}
