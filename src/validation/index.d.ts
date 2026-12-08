export const SEVERITY: Readonly<{ FATAL: 'FATAL'; ERROR: 'ERROR'; WARNING: 'WARNING'; INFO: 'INFO' }>;
export const ENGINEERING_LEVEL: Readonly<Record<string, string>>;
export const SOLVER_STATUS: Readonly<Record<string, string>>;

export interface ValidationDiagnostic {
  code: string;
  severity: 'FATAL' | 'ERROR' | 'WARNING' | 'INFO';
  message: string;
  field?: string;
  entityId?: string;
  remediationHint?: string;
  data?: unknown;
}

export interface ValidationSummary {
  ok: boolean;
  blocked: boolean;
  maxSeverity: string | null;
  executedRules: string[];
  diagnostics: ValidationDiagnostic[];
  errors: ValidationDiagnostic[];
  warnings: ValidationDiagnostic[];
}

export interface ValidatorRegistry {
  registerRule(rule: { id: string; stage?: string; description?: string; check: (ctx: unknown) => ValidationDiagnostic | ValidationDiagnostic[] | void }): void;
  registerRules(list: Array<{ id: string; stage?: string; description?: string; check: (ctx: unknown) => ValidationDiagnostic | ValidationDiagnostic[] | void }>): void;
  evaluate(ruleIds: string[], context?: unknown, inlineChecks?: Array<(ctx: unknown) => ValidationDiagnostic | ValidationDiagnostic[] | void>): ValidationSummary;
  listRules(): Array<{ id: string; stage: string; description: string }>;
}

export function createValidationRegistry(): ValidatorRegistry;
export function createDefaultValidator(): ValidatorRegistry;
export function createDiagnostic(spec?: Partial<ValidationDiagnostic>): ValidationDiagnostic;
export function summarizeValidation(diagnostics?: ValidationDiagnostic[], executedRules?: string[]): ValidationSummary;
export function checkEffectiveWall(spec?: Record<string, unknown>): ValidationDiagnostic[];
export function checkSpatialModelPrereqs(geometry?: unknown, settings?: unknown): ValidationDiagnostic[];
export function classifyGeometryApplicability(geometry?: unknown): Record<string, unknown>;
export function worstStatus(statuses?: Array<string | null | undefined>, fallback?: string): string;
export function verifyEquilibrium(spec?: Record<string, unknown>): Record<string, unknown>;
export function verifyStrainEnergy(spec?: Record<string, unknown>): Record<string, unknown>;
export function verifyLiftOffKkt(spec?: Record<string, unknown>): Record<string, unknown>;
export function compareWithinTolerance(spec?: Record<string, unknown>): Record<string, unknown>;
export function runBenchmarkSuite(suites?: Array<Record<string, unknown>>): Record<string, unknown>;
export function readFinite(v: unknown): number | null;
export function isFiniteNum(v: unknown): boolean;
export function isPos(v: unknown): boolean;
export function isNonNeg(v: unknown): boolean;
