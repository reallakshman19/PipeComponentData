export interface EngineSolverDescriptor {
  id: string;
  version?: string;
  domain?: string;
  engineeringLevel?: string;
  unitContract?: Record<string, string>;
  solve: (ctx: unknown, opts?: unknown) => unknown;
}

export interface EngineInstance {
  registry: {
    registerSolver(desc: EngineSolverDescriptor): void;
    getSolver(id: string): EngineSolverDescriptor | null;
    hasSolver(id: string): boolean;
    listSolvers(domain?: string | null): Array<Record<string, unknown>>;
  };
  validator: unknown;
  runSolver(methodId: string, rawInput?: unknown, options?: unknown): Record<string, unknown>;
}

export function registerBuiltinSolvers(registry: EngineInstance['registry']): EngineInstance['registry'];
export function createDefaultEngine(options?: { validator?: unknown }): EngineInstance;
export function createSolverRegistry(): EngineInstance['registry'];
export function graphToCanonicalGeometry(source?: unknown, defaults?: unknown): Record<string, unknown>;
export function projectRackLineToCanonical(line?: unknown, opts?: unknown): Record<string, unknown> | null;
export function solveSpatialFrameKernel(geometry: unknown, settings?: unknown): Record<string, unknown>;
export function solveSimplified2DKernel(input?: unknown, params?: unknown): Record<string, unknown>;
export function solveGc3dKernel(payload?: unknown): Record<string, unknown>;
export function solveBranchScreeningKernel(payload?: unknown): Record<string, unknown>;
export function solveContinuousSpanKernel(input?: unknown): Record<string, unknown>;
export function solvePipeRackKernel(lines?: unknown[], globalSettings?: unknown, methodology?: string, globalInputs?: unknown, assets?: unknown): Record<string, unknown>;
export function solveRackLoopOrderKernel(lines?: unknown[], globalSettings?: unknown, methodology?: string, globalInputs?: unknown, assets?: unknown): Record<string, unknown>;
export function solveRackLayoutKernel(lines?: unknown[], globalSettings?: unknown, structSettings?: unknown, assets?: unknown): Record<string, unknown>;
export function solveRackProjectKernel(project?: unknown, assets?: unknown): Record<string, unknown>;
export function solveEquipmentProjectKernel(spec?: unknown): Record<string, unknown>;
export function applySmartTierFixToLines(lines?: unknown[], structuralSettings?: unknown): Record<string, unknown>;
export function calculateRackPipeSpacing(prev?: unknown, cur?: unknown, clearanceMm?: number, bowingMultiplier?: number): Record<string, unknown>;
export function resolveMaterialThermalProps(material?: string, tOperateF?: number, tInstallF?: number, options?: {rangePolicy?: 'endpoint' | 'unavailable'; modulusPsi?: number; expansionInPer100ft?: number; referenceModulusPsi?: number; materialCurves?: {expansion: [number, number][]; modulusPsi: [number, number][]; source: string}}): Record<string, unknown> | null;
export function resolveCatalogPipe(sizeNps: unknown, schedule: unknown, assets?: unknown): Record<string, unknown>;
export function resolveCatalogFlange(line?: unknown, assets?: unknown): Record<string, unknown>;
export function resolveFlangePressureBasis(spec?: unknown, assets?: unknown): Record<string, unknown>;

export function solvePipingLoadCasesKernel(spec?:unknown):Record<string,unknown>;
export function straightPipePressureDesign(spec?:unknown):Record<string,unknown>;
export function pressureMembrane(spec?:unknown):Record<string,unknown>|null;

export function resolveComponentMass(segment?:unknown,rows?:unknown[]):Record<string,unknown>;

export function solveContactHistoryKernel(spec?:unknown):Record<string,unknown>;

export function solveStressProjectKernel(spec?:unknown):Record<string,unknown>;
