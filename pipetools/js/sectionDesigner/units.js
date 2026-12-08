const ENTITY_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ENTITY_MAP[ch]);

export const readFiniteNumber = (value) => {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export const numeric = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

export const ImperialToMetric = Object.freeze({
  in_to_mm: (val) => val * 25.4,
  ft_to_m: (val) => val * 0.3048,
  lbs_to_N: (val) => val * 4.44822,
  psi_to_MPa: (val) => val * 0.00689476,
  F_to_C: (val) => (val - 32) * (5 / 9),
});

export const MetricToImperial = Object.freeze({
  mm_to_in: (val) => val / 25.4,
  m_to_ft: (val) => val / 0.3048,
  N_to_lbs: (val) => val / 4.44822,
  MPa_to_psi: (val) => val / 0.00689476,
  C_to_F: (val) => (val * (9 / 5)) + 32,
});

export const isMetricUnit = (unitSystem = 'metric') =>
  ['metric', 'si'].includes(String(unitSystem).toLowerCase());

export function getUnitLabel(unitSystem, type) {
  if (!isMetricUnit(unitSystem)) {
    return ({ length: 'ft', shortLength: 'in', pressure: 'PSI', temp: '°F' }[type]) ?? '';
  }
  return ({ length: 'm', shortLength: 'mm', pressure: 'MPa', temp: '°C' }[type]) ?? '';
}

export function formatUnit(unitSystem, type, imperialValue, decimals = 2) {
  const num = readFiniteNumber(imperialValue);
  if (num === null) return '—';
  if (!isMetricUnit(unitSystem)) return num.toFixed(decimals);
  let converted = num;
  if (type === 'length') converted = ImperialToMetric.ft_to_m(num);
  else if (type === 'shortLength') converted = ImperialToMetric.in_to_mm(num);
  else if (type === 'pressure') converted = ImperialToMetric.psi_to_MPa(num);
  else if (type === 'temp') converted = ImperialToMetric.F_to_C(num);
  return converted.toFixed(decimals);
}

export function displayNumber(unitSystem, type, imperialValue, decimals = 2) {
  const num = readFiniteNumber(imperialValue);
  if (num === null) return '';
  return Number(formatUnit(unitSystem, type, num, decimals));
}

export function toEngineUnit(unitSystem, type, displayValue) {
  const num = readFiniteNumber(displayValue);
  if (num === null) return null;
  if (!isMetricUnit(unitSystem)) return num;
  if (type === 'length') return MetricToImperial.m_to_ft(num);
  if (type === 'shortLength') return MetricToImperial.mm_to_in(num);
  if (type === 'pressure') return MetricToImperial.MPa_to_psi(num);
  if (type === 'temp') return MetricToImperial.C_to_F(num);
  return num;
}
