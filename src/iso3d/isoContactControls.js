export const ISO_CONTACT_BASES = Object.freeze([
  ['DEFAULT', 'Solver default'],
  ['HISTORY', 'Sustained-to-operating contact history'],
  ['INDEPENDENT', 'Independent equilibrium per case'],
]);

export const ISO_CONTACT_NUMBERS = Object.freeze([
  { key:'contactThermalSteps', label:'Operating increments', min:1, max:32, placeholder:'Automatic', integer:true },
  { key:'contactMaxIterations', label:'Iterations per increment', min:1, max:1000, placeholder:'80', integer:true },
  { key:'contactToleranceN', label:'Force tolerance (N)', min:0, placeholder:'0.000001' },
  { key:'contactToleranceMm', label:'Gap tolerance (mm)', min:0, placeholder:'0.0000001' },
]);

export function isoContactBasis(mode, config = {}) {
  const basis = config.contactBasis;
  if (basis === 'HISTORY' || basis === 'INDEPENDENT') return basis;
  return mode === 'AUTO' || mode === 'contact-history' ? 'HISTORY' : 'INDEPENDENT';
}

export function validateIsoContactControls(config = {}) {
  const issues = [];
  if (config.contactFriction != null && typeof config.contactFriction !== 'boolean') issues.push('Choose whether to include support friction.');
  if (config.contactBasis != null && !ISO_CONTACT_BASES.some(([basis])=>basis===config.contactBasis)) issues.push('Choose a supported load-case basis.');
  for (const {key,label,min,max,integer} of ISO_CONTACT_NUMBERS) {
    const value = config[key];
    if (value == null) continue;
    if (integer ? !Number.isInteger(value) || value < min || value > max : !Number.isFinite(value) || value <= 0) {
      issues.push(integer ? label + ' must be a whole number from ' + min + ' to ' + max + '.' : label + ' must be greater than zero.');
    }
  }
  return issues;
}

export function isoContactEngineSettings(config = {}) {
  const settings = {};
  if (config.contactFriction === false) settings.contactFriction = false;
  for (const {key} of ISO_CONTACT_NUMBERS) if (Number.isFinite(config[key])) settings[key] = config[key];
  return settings;
}
