import { readFinite } from '../../validation/preSolveChecks.js';
import { rackEnvelopeWidth } from './clearance.js';

export const cantileverSide = value => value === 'Y-' || value === 'Y+';
export const outboardLine = line => cantileverSide(line?.rackSupportZone);

export function rackColumnWidth(layout, settings, diagnostics) {
  const main = layout.filter(line => !outboardLine(line));
  const requiredColumnWidthMm = rackEnvelopeWidth(main, settings).requiredCenteredWidthMm;
  const input = settings.columnWidthMm;
  const declared = input == null || input === '' ? null : readFinite(input);
  if (input != null && input !== '' && !(declared > 0)) {
    diagnostics.push({ severity: 'ERROR', code: 'RACK_COLUMN_WIDTH_INVALID', message: 'Enter a positive column C/C width or leave it blank for automatic sizing.' });
  }
  const width_mm = declared > 0 ? declared : requiredColumnWidthMm;
  if (width_mm < requiredColumnWidthMm - 1e-6) {
    diagnostics.push({ severity: 'ERROR', code: 'RACK_COLUMNS_TOO_NARROW', message: `Main rack envelopes require ${requiredColumnWidthMm.toFixed(1)} mm between columns. The declared width is ${width_mm.toFixed(1)} mm.` });
  }
  return { width_mm, cantilever_mm: width_mm, requiredColumnWidthMm, columnWidthSource: declared > 0 ? 'Declared column spacing' : 'Main rack envelopes' };
}
