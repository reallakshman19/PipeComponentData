import { createInitialSectionDesignerState } from '../../pipetools/js/sectionDesigner/state.js';
import { createDefaultLine } from '../../pipetools/js/sectionDesigner/defaults.js';
import { createInitialBundleState } from '../../pipetools/js/bundle/bundleState.js';
import { REFERENCE_METHOD } from '../../src/engine/project/analysisMethod.js';

export const cantilever = {lengthMm:3000,diameterMm:114.3,wallMm:6,modulusMPa:200000,forceN:1000};
export function cantileverBundle() {
  const {lengthMm,diameterMm,wallMm,modulusMPa,forceN}=cantilever;
  const state=createInitialBundleState({bundleUnits:'SI',defaultStaticMethod:REFERENCE_METHOD});
  const mat=state.simpHeader.mat;
  state.simpHeader={...state.simpHeader,nps:'4',sch:'40',temp:20,installTemp:20,thermalMode:'MECHANICAL_ONLY',
    startRestraint:'ANCHOR',endRestraint:'FREE',sa:null,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,
    materialProps:{E_psi:modulusMPa/.006894757293168,expansionInPer100ft:0,material:mat},
    sectionRef:{id:'FIXTURE-PIPE',nps:4,schedule:'40',odMm:diameterMm,wallMm}};
  state.simpSegments=[{id:1,axis:'X',len:lengthMm/1000,forceZN:forceN}];
  return state;
}

export function guidedRackFixture({actual=true}={}) {
  const sd=createInitialSectionDesignerState('default','physical-flexibility-cases');
  const material='Carbon Steel';
  sd.lines[0]={...sd.lines[0],loopOverrides:{W_ft:12,H_ft:8},tInstall:0,fluidDensityKgM3:0,insulationThk:0};
  sd.globalSettings={...sd.globalSettings,defaultSpacingFt:2.5,startPreset:'ANCHOR',endPreset:'ANCHOR',
    bays:[{id:'NORTH',spanFt:100},{id:'SOUTH',spanFt:100}],rackCases:[{id:'COLD',settings:{thermalEnabled:false}}]};
  if (actual) {
    const geometry={unit:'mm',nodes:[{id:'A',x:0,y:3500,z:4600,restraint:'ANCHOR',meta:{rackGroup:'A-0-T1'}},
      {id:'B',x:2000,y:3500,z:4600,restraint:'ANCHOR',meta:{rackGroup:'A-2000-T1'}}],
      segments:[{id:'ACTUAL-P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:114.3,thickness:6,material}]};
    const settings={catalogAuthority:'FROZEN',componentRows:[],modulusMPa:200000,shearModulusMPa:80000,thermalEnabled:false,
      fluidDensityKgM3:0,insulationMm:0,densityKgM3:7850,accelerationMmS2:[0,0,0]};
    sd.lines.push(createDefaultLine({id:'ACTUAL',tier:1,sizeNps:4,schedule:'40',hasFlange:false,tInstall:null,
      physicalRoute:{schema:'rack-physical-route/v1',sourceCaseId:'BASE',geometry,settings}},1));
  }
  return sd;
}
