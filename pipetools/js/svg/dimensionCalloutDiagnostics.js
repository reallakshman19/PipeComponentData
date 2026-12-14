import {mountSpecificationOverlay,clearSpecificationOverlay} from './specificationOverlay.js';
import { formatFact } from '../dimensionDisplay.js';
import { requiredCalloutLabels } from './dimensionCalloutTemplates.js';

import { componentPropertyFacts } from '../componentSpecFacts.js';
import { propertyTitle } from '../engineeringProperty.js';
import { valveSourceReview } from '../valveSourceReview.js';
const CLEANUP_ONLY_SLOT_LABELS = new Set(['outside radius']);

export function renderDimensionCalloutDiagnostics(row, symbol, container, callouts = [], options = {}) {
  const canvas = container ? (container.closest?.('.source-svg-canvas') || container.querySelector?.('.source-svg-canvas')) : document.querySelector('.source-svg-canvas');
  if (!canvas) return;
  clearDimensionCalloutDiagnostics(canvas);
  const model = buildDimensionCalloutDiagnosticModel(row, symbol, callouts, options);
  mountSpecificationOverlay(canvas, model, {open: options.openDiagnostics});
}

export function clearDimensionCalloutDiagnostics(scope = document) {
  clearSpecificationOverlay(scope);
  scope?.querySelectorAll?.('[data-dimension-diagnostics],.source-data-overlay').forEach(node=>node.remove());
}

export function buildDimensionCalloutDiagnosticModel(row = {}, symbol = {}, callouts = [], options = {}) {
  const allProperties = componentPropertyFacts(row);
  const properties = allProperties.filter(f=>f.available);
  const missingActive = allProperties.filter(f=>!f.available&&f.applicability!=='ALTERNATIVE');
  const facts = factMap(properties);
  const nativePaths = new Set();
  const required = symbol.referenceOnly?[]:requiredCalloutLabels(symbol);
  const renderedPaths = new Set(callouts.map((callout) => callout.factPath).filter(Boolean));
  const native = nativeSlotDiagnostics(options.slotPopulation, { facts, required });
  const nativeByLabel = new Set(native.populatedSlots.flatMap((slot) => [slot.label, slot.factLabel].filter(Boolean)));
  for (const slot of native.populatedSlots) nativePaths.add(slot.path);
  const unified = [];
  const seen = new Set();
  const labelCounts = new Map();
  for (const fact of properties) labelCounts.set(fact.label,(labelCounts.get(fact.label)||0)+1);
  for (const fact of properties) {
    if (seen.has(fact.path)) continue;
    const label = labelCounts.get(fact.label)>1 ? fact.label+' ('+fact.path.split('.').at(-1)+')' : fact.label;
    const tag = nativePaths.has(fact.path) ? 'SVG' : renderedPaths.has(fact.path) ? 'Callout' : 'DB';
    unified.push({ label, value: formatFact(fact), path: fact.path || 'row', source: tag === 'SVG' ? 'native SVG' : tag === 'Callout' ? 'callout overlay' : 'DB spec', rawValue:fact.rawValue, category:fact.category, applicability:fact.applicability, provenanceTitle:propertyTitle(fact), sourceColumn:fact.sourceColumn, sourceRowNumber:fact.sourceRowNumber, sourceCell:fact.sourceCell, sourceIssue:fact.sourceIssue, tag });
    seen.add(fact.path);
  }
  for (const slot of native.populatedSlots) {
    if (seen.has(slot.path)) continue;
    unified.push({ label: slot.label, value: slot.value, path: slot.path, source: 'native SVG', tag: 'SVG' });
    seen.add(slot.path);
  }
  const hasNativeContract=Array.isArray(options.slotPopulation?.slots)&&options.slotPopulation.slots.length>0;
  const missing=hasNativeContract?[]:required.filter(label=>!facts.has(label)&&!nativeByLabel.has(label));
  const warnings=symbol.referenceReason?[symbol.referenceReason]:[];
  for(const slot of native.failedSlots){
    if(slot.sourceFactAvailable===true||['TARGET_UNAVAILABLE','GEOMETRY_INCONSISTENT'].includes(slot.reasonCode)){
      warnings.push(slot.slot+': source value retained in DB; '+(slot.reasonCode==='GEOMETRY_INCONSISTENT'?'geometry inconsistent':'drawing target unavailable'));
    }else missing.push(slot.slot+' (source unavailable)');
  }
  if (row.componentType === 'REDUCER') {
    const small = row.dimensions?.smallEndOdMm;
    if (!facts.has('Small OD')&&!missing.some(s=>s.startsWith('Small OD'))) missing.push('Small OD (source unavailable'+(small?.sourceCell ? ': '+small.sourceCell : '')+')');
    if (small?.sourceIssue === 'NON_REDUCING_END_DIAMETERS') warnings.push('Source small OD '+small.value+' mm is not less than large OD '+row.dimensions?.largeEndOdMm?.value+' mm; review reducer geometry.');
    if (row.reducerType === 'UNKNOWN') warnings.push('Reducer geometry type is not specified in the source matrix.');
  }
  return {
    alternateSourceReview:valveSourceReview(row),
    sourceCode: symbol?.sourceCode || symbol?.code || 'DXF',
    family: symbol?.family || 'UNKNOWN',
    shown: unified,
    missing,
    warnings,
    totalFacts: properties.length,
    missingActive: missingActive.map(f=>({label:f.label,path:f.path,source:propertyTitle(f)})),
    availableActiveDimensions: properties.filter(f=>f.category==='dimension'&&f.applicability!=='ALTERNATIVE').length,
    mappedActiveDimensions: properties.filter(f=>f.category==='dimension'&&f.applicability!=='ALTERNATIVE'&&(nativePaths.has(f.path)||renderedPaths.has(f.path))).length,
    mappedFactCount: properties.filter(f=>nativePaths.has(f.path)).length,
    dbOnlyCount: properties.filter(f=>!nativePaths.has(f.path)&&!renderedPaths.has(f.path)).length,
    renderedCount: callouts.length,
    nativeCount: native.populatedSlots.length,
    failedNativeCount: native.failedSlots.length,
    hiddenNativeCleanupCount: native.hiddenCleanupSlots.length,
    hiddenNativeCleanupSlots: native.hiddenCleanupSlots,
  };
}

function nativeSlotDiagnostics(slotPopulation, context) {
  const slots = Array.isArray(slotPopulation?.slots) ? slotPopulation.slots : [];
  const populatedSlots = slots
    .filter((slot) => slot?.status === 'populated'&&slot.presentation!=='identity')
    .map((slot) => ({
      label: slot.slot || slot.factLabel || 'SVG slot',
      factLabel: slot.factLabel || '',
      value: slot.displayValue || slot.targetTextAfter || '',
      path: slot.factPath || slot.targetPath || 'SVG slot',
      source: 'native SVG slot',
    }))
    .filter((slot) => slot.label && slot.value);
  const failed = slots.filter((slot) => slot?.status && slot.status !== 'populated');
  const hiddenCleanupSlots = failed.filter((slot) => isHiddenNativeCleanupSlot(slot, context));
  const cleanup = new Set(hiddenCleanupSlots);
  return {
    populatedSlots,
    hiddenCleanupSlots,
    failedSlots: failed.filter((slot) => !cleanup.has(slot)),
  };
}

function isHiddenNativeCleanupSlot(slot, { facts, required }) {
  const labels = [slot.slot, slot.factLabel].filter(Boolean);
  const isRequired = labels.some((label) => required.includes(label));
  const hasFact = labels.some((label) => facts.has(label));
  const cleanupOnlyLabel = labels.some(label=>CLEANUP_ONLY_SLOT_LABELS.has(String(label).trim().toLowerCase()));
  return !isRequired&&!hasFact&&slot.sourceFactAvailable!==true&&(slot.reasonCode==='CLEANUP_ONLY'||slot.purpose==='cleanup-unbacked-native-dimension'||cleanupOnlyLabel);
}

function factMap(facts) {
  const map = new Map();
  facts.filter(Boolean).forEach((fact) => {
    if (!map.has(fact.label)) map.set(fact.label, fact);
  });
  return map;
}

