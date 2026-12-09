import {solveCanonicalFlexibility,solveFlexibilityCases} from './canonicalProject.js';
import {solveSpatialFrameKernel} from '../frame/solveSpatialFrame.js';
import {solvePipingLoadCasesKernel} from '../frame/loadCases.js';
export const PHYSICAL_METHOD='physical-flexibility-cases';
export const REFERENCE_METHOD='piping-load-cases';
export const isPhysicalMethod=settings=>settings?.staticAnalysisMethod===PHYSICAL_METHOD;
export function solveCommonStatic(geometry,settings={}){
 return isPhysicalMethod(settings)?solveCanonicalFlexibility(geometry,settings):solveSpatialFrameKernel(geometry,settings);
}
export function solveCommonCases(spec){
 return isPhysicalMethod(spec.baseSettings)?solveFlexibilityCases(spec):solvePipingLoadCasesKernel(spec);
}
