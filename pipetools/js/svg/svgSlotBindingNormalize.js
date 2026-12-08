export const SLOT_BINDING_VERSION = 'PipeToolsSvgSlotBinding.v2';
export const SLOT_BINDING_STRATEGY = 'populate-native-svg-text';
export const SLOT_COORDINATE_SPACE = 'source-svg-viewBox';

const DEFAULT_CONFIDENCE_THRESHOLD = 0.85;
const ARTIFACT_WHEN = new Set(['populated', 'missing', 'always']);
const ARTIFACT_TAGS = new Set(['path', 'line', 'polyline', 'polygon', 'rect', 'circle', 'ellipse', 'text', 'tspan']);
const TEXT_ANCHORS = new Set(['start', 'middle', 'end']);

export const SVG_SLOT_FORMATS = new Set([
  'diameter-mm',
  'mm',
  'kg',
  'kg-per-m',
  'count',
  'text',
]);

export function normalizeSvgSlotBinding(rawBinding) {
  const result = validateSvgSlotBinding(rawBinding);
  return result.ok ? result.binding : null;
}

export function validateSvgSlotBinding(rawBinding, options = {}) {
  const errors = [];
  const binding = normalizeBindingObject(rawBinding, errors);
  const expected = normalizeSourceCode(options.expectedSourceCode);
  if (binding && expected && binding.sourceCode !== expected) {
    errors.push(`sourceCode ${binding.sourceCode} does not match expected ${expected}`);
  }
  return { ok: errors.length === 0, binding: errors.length === 0 ? binding : null, errors };
}

export function normalizeSourceCode(sourceCode) {
  const value = String(sourceCode || '').trim();
  return /^[A-Za-z0-9_-]+$/.test(value) ? value : '';
}

function normalizeBindingObject(rawBinding, errors) {
  if (!rawBinding || typeof rawBinding !== 'object' || Array.isArray(rawBinding)) {
    errors.push('slot binding root must be an object');
    return null;
  }
  if (rawBinding.version !== SLOT_BINDING_VERSION) errors.push(`version must be ${SLOT_BINDING_VERSION}`);
  const sourceCode = normalizeSourceCode(rawBinding.sourceCode);
  if (!sourceCode) errors.push('sourceCode must be a non-empty symbol code');
  if (rawBinding.strategy !== SLOT_BINDING_STRATEGY) errors.push(`strategy must be ${SLOT_BINDING_STRATEGY}`);
  if (rawBinding.coordinateSpace !== SLOT_COORDINATE_SPACE) errors.push(`coordinateSpace must be ${SLOT_COORDINATE_SPACE}`);

  const confidenceThreshold = normalizeConfidence(rawBinding.confidenceThreshold, errors);
  const rawSlots = rawBinding.slots;
  if (!rawSlots || typeof rawSlots !== 'object' || Array.isArray(rawSlots) || Object.keys(rawSlots).length === 0) {
    errors.push('slots must be a non-empty object');
  }

  const slots = {};
  const seenSemantic = new Set();
  if (rawSlots && typeof rawSlots === 'object' && !Array.isArray(rawSlots)) {
    for (const [label, rawSlot] of Object.entries(rawSlots)) {
      const cleanLabel = String(label || '').trim();
      if (!cleanLabel) { errors.push('slot label must be non-empty'); continue; }
      const slot = normalizeSlotSpec(cleanLabel, rawSlot, errors);
      const semantic = String(slot?.semanticLabel || cleanLabel).trim();
      if (semantic) {
        const key = normalizedKey(semantic);
        if (seenSemantic.has(key)) errors.push(`${cleanLabel}: duplicate semantic label ${semantic}`);
        seenSemantic.add(key);
      }
      if (slot) slots[cleanLabel] = slot;
    }
  }
  if (errors.length) return null;
  const nativeTextStyle = normalizeTextStyle(rawBinding.nativeTextStyle);
  return {
    version: SLOT_BINDING_VERSION,
    sourceCode,
    strategy: SLOT_BINDING_STRATEGY,
    coordinateSpace: SLOT_COORDINATE_SPACE,
    confidenceThreshold,
    ...(nativeTextStyle !== undefined ? { nativeTextStyle } : {}),
    description: typeof rawBinding.description === 'string' ? rawBinding.description.trim() : '',
    slots,
  };
}

function normalizeSlotSpec(label, rawSlot, errors) {
  if (!rawSlot || typeof rawSlot !== 'object' || Array.isArray(rawSlot)) {
    errors.push(`${label}: slot spec must be an object`);
    return null;
  }
  const semanticLabel = String(rawSlot.semanticLabel || label).trim();
  if (!semanticLabel) errors.push(`${label}: semanticLabel must be non-empty when present`);
  const displayLabel = String(rawSlot.displayLabel || semanticLabel || label).trim();
  const labelText = stringList(rawSlot.labelText);
  if (!labelText.length) errors.push(`${label}: labelText must be a non-empty string or string array`);
  const preferredValueKeys = stringList(rawSlot.preferredValueKeys);
  if (!preferredValueKeys.length) errors.push(`${label}: preferredValueKeys must be a non-empty string array`);
  const format = String(rawSlot.format || '').trim();
  if (!SVG_SLOT_FORMATS.has(format)) errors.push(`${label}: unsupported format ${format || '(missing)'}`);
  const target = normalizeTargetSpec(label, rawSlot.target, errors);
  const suppressOverlayLabels = rawSlot.suppressOverlayLabels == null ? [] : stringList(rawSlot.suppressOverlayLabels);
  if (rawSlot.suppressOverlayLabels != null && !Array.isArray(rawSlot.suppressOverlayLabels)) {
    errors.push(`${label}: suppressOverlayLabels must be a string array when present`);
  }
  if (errors.some((error) => error.startsWith(`${label}:`))) return null;
  const purpose = typeof rawSlot.purpose === 'string' && rawSlot.purpose.trim() ? rawSlot.purpose.trim() : '';
  const nativeTextStyle = normalizeTextStyle(rawSlot.nativeTextStyle);
  return {
    semanticLabel,
    displayLabel,
    ...(purpose ? { purpose } : {}),
    labelText,
    preferredValueKeys,
    ...(rawSlot.strictValueKeys === true ? {strictValueKeys:true} : {}),
    ...(typeof rawSlot.displayPrefix === 'string' ? {displayPrefix:rawSlot.displayPrefix} : {}),
    format,
    target,
    suppressOverlayLabels,
    ...(nativeTextStyle !== undefined ? { nativeTextStyle } : {}),
  };
}

function normalizeTargetSpec(label, rawTarget, errors) {
  if (!rawTarget || typeof rawTarget !== 'object' || Array.isArray(rawTarget)) {
    errors.push(`${label}: target must be an object`);
    return null;
  }
  const targetBox = requireBox(rawTarget.targetBox, `${label}: target.targetBox`, errors);
  const labelBox = optionalBox(rawTarget.labelBox, `${label}: target.labelBox`, errors);
  const cleanupBox = optionalBox(rawTarget.cleanupBox, `${label}: target.cleanupBox`, errors);
  const geometryBox = optionalBox(rawTarget.geometryBox, `${label}: target.geometryBox`, errors);
  const placeholderText = optionalStringList(rawTarget.placeholderText, `${label}: target.placeholderText`, errors);
  const cleanupPlaceholderText = optionalStringList(rawTarget.cleanupPlaceholderText, `${label}: target.cleanupPlaceholderText`, errors);
  const allowedExistingText = optionalStringList(rawTarget.allowedExistingText, `${label}: target.allowedExistingText`, errors);
  const unitTextNearby = optionalStringList(rawTarget.unitTextNearby, `${label}: target.unitTextNearby`, errors);
  const maxDistanceFromLabel = rawTarget.maxDistanceFromLabel == null ? null : Number(rawTarget.maxDistanceFromLabel);
  if (rawTarget.maxDistanceFromLabel != null && (!Number.isFinite(maxDistanceFromLabel) || maxDistanceFromLabel <= 0)) {
    errors.push(`${label}: target.maxDistanceFromLabel must be a positive finite number when present`);
  }
  if (rawTarget.cleanupPlaceholders != null && typeof rawTarget.cleanupPlaceholders !== 'boolean') {
    errors.push(`${label}: target.cleanupPlaceholders must be boolean when present`);
  }
  if (rawTarget.hideGeometryWhenMissing != null && typeof rawTarget.hideGeometryWhenMissing !== 'boolean') {
    errors.push(`${label}: target.hideGeometryWhenMissing must be boolean when present`);
  }
  if (rawTarget.hideGeometryWhenMissing === true && !geometryBox) {
    errors.push(`${label}: target.geometryBox is required when hideGeometryWhenMissing is true`);
  }
  const artifactBoxes = rawTarget.artifactBoxes == null ? [] : normalizeArtifactBoxes(label, rawTarget.artifactBoxes, errors);
  const valueAnchor = normalizeAnchorSpec(rawTarget.valueAnchor, targetBox, `${label}: target.valueAnchor`, false, errors);
  const staticLabel = normalizeAnchorSpec(rawTarget.staticLabel, labelBox, `${label}: target.staticLabel`, true, errors);
  return {
    targetBox,
    ...(labelBox ? { labelBox } : {}),
    ...(cleanupBox ? { cleanupBox } : {}),
    ...(geometryBox ? { geometryBox } : {}),
    ...(valueAnchor ? { valueAnchor } : {}),
    ...(staticLabel ? { staticLabel } : {}),
    placeholderText,
    cleanupPlaceholderText,
    allowedExistingText,
    unitTextNearby,
    ...(rawTarget.cleanupPlaceholders != null ? { cleanupPlaceholders: rawTarget.cleanupPlaceholders } : {}),
    ...(rawTarget.hideGeometryWhenMissing != null ? { hideGeometryWhenMissing: rawTarget.hideGeometryWhenMissing } : {}),
    ...(artifactBoxes.length ? { artifactBoxes } : {}),
    maxDistanceFromLabel,
    expectedPosition: typeof rawTarget.expectedPosition === 'string' ? rawTarget.expectedPosition.trim() : '',
    replaceMode: typeof rawTarget.replaceMode === 'string' ? rawTarget.replaceMode.trim() : 'textContent',
  };
}

function normalizeArtifactBoxes(label, rawArtifactBoxes, errors) {
  if (!Array.isArray(rawArtifactBoxes) || !rawArtifactBoxes.length) {
    errors.push(`${label}: target.artifactBoxes must be a non-empty array when present`);
    return [];
  }
  return rawArtifactBoxes.map((artifact, index) => normalizeArtifactBox(label, artifact, index, errors)).filter(Boolean);
}

function normalizeArtifactBox(label, artifact, index, errors) {
  const prefix = `${label}: target.artifactBoxes[${index}]`;
  if (!artifact || typeof artifact !== 'object' || Array.isArray(artifact)) {
    errors.push(`${prefix} must be an object`);
    return null;
  }
  const box = requireBox(artifact.box, `${prefix}.box`, errors);
  const when = String(artifact.when || 'populated').trim().toLowerCase();
  if (!ARTIFACT_WHEN.has(when)) errors.push(`${prefix}.when must be one of ${[...ARTIFACT_WHEN].join(', ')}`);
  const tags = artifact.tags == null ? [] : stringList(artifact.tags).map((t) => t.toLowerCase());
  if (artifact.tags != null && !tags.length) errors.push(`${prefix}.tags must be a non-empty string array when present`);
  tags.forEach((tag) => { if (!ARTIFACT_TAGS.has(tag)) errors.push(`${prefix}.tags contains unsupported tag ${tag}`); });
  const strokeColors = optionalStringList(artifact.strokeColors, `${prefix}.strokeColors`, errors);
  const maxWidth = optionalPos(artifact.maxWidth, `${prefix}.maxWidth`, errors);
  const maxHeight = optionalPos(artifact.maxHeight, `${prefix}.maxHeight`, errors);
  const includeText = artifact.includeText;
  if (includeText !== undefined && typeof includeText !== 'boolean') errors.push(`${prefix}.includeText must be boolean when present`);
  const reason = typeof artifact.reason === 'string' ? artifact.reason.trim() : '';
  if (artifact.reason != null && !reason) errors.push(`${prefix}.reason must be non-empty when present`);
  if (!box) return null;
  return {
    box,
    when,
    ...(includeText !== undefined ? { includeText } : {}),
    ...(tags.length ? { tags } : {}),
    ...(strokeColors.length ? { strokeColors } : {}),
    ...(maxWidth != null ? { maxWidth } : {}),
    ...(maxHeight != null ? { maxHeight } : {}),
    ...(reason ? { reason } : {}),
  };
}

function requireBox(val, name, errors) {
  const box = normalizeBox(val);
  if (!box) errors.push(`${name} must be [minX,minY,maxX,maxY] finite numbers with min < max`);
  return box;
}
function optionalBox(val, name, errors) { return val == null ? null : requireBox(val, name, errors); }
function optionalStringList(val, name, errors) {
  if (val == null) return [];
  const list = stringList(val);
  if (!list.length) errors.push(`${name} must be a non-empty string array when present`);
  return list;
}
function optionalPos(val, name, errors) {
  if (val == null) return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) errors.push(`${name} must be a positive finite number`);
  return Number.isFinite(n) ? n : null;
}
function normalizeAnchorSpec(raw, box, prefix, requireText, errors) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) { errors.push(`${prefix} must be an object`); return null; }
  const x = Number(raw.x), y = Number(raw.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) errors.push(`${prefix}.x and ${prefix}.y must be finite numbers`);
  if (box && Number.isFinite(x) && Number.isFinite(y) && (x < box[0] || x > box[2] || y < box[1] || y > box[3])) {
    errors.push(`${prefix} (${x}, ${y}) must lie inside target box`);
  }
  const textAnchor = raw.textAnchor == null ? 'middle' : String(raw.textAnchor).trim();
  if (!TEXT_ANCHORS.has(textAnchor)) errors.push(`${prefix}.textAnchor must be start, middle, or end`);
  const dominantBaseline = raw.dominantBaseline == null ? 'central' : String(raw.dominantBaseline).trim();
  if (!dominantBaseline) errors.push(`${prefix}.dominantBaseline must be non-empty when present`);
  const fontSize = optionalPos(raw.fontSize, `${prefix}.fontSize`, errors);
  const text = requireText ? String(raw.text || '').trim() : '';
  if (requireText && !text) errors.push(`${prefix}.text must be non-empty when present`);
  return {
    x, y, textAnchor, dominantBaseline,
    ...(fontSize != null ? { fontSize } : {}),
    ...(requireText ? { text } : {}),
  };
}
function normalizeTextStyle(v) {
  if (v === false) return false;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  return Object.fromEntries(Object.entries(v).filter(([k, item]) => String(k || '').trim() && item != null));
}
function normalizeConfidence(v, errors) {
  if (v == null) return DEFAULT_CONFIDENCE_THRESHOLD;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > 1) { errors.push('confidenceThreshold must be > 0 and <= 1 when present'); return DEFAULT_CONFIDENCE_THRESHOLD; }
  return n;
}
function normalizeBox(v) {
  if (!Array.isArray(v) || v.length !== 4) return null;
  const box = v.map(Number);
  return box.every(Number.isFinite) && box[0] < box[2] && box[1] < box[3] ? box : null;
}
function stringList(v) { return (Array.isArray(v) ? v : v == null ? [] : [v]).map((i) => String(i || '').trim()).filter(Boolean); }
function normalizedKey(v) { return String(v || '').trim().toLowerCase().replace(/[._\s/\\-]+/g, ''); }
