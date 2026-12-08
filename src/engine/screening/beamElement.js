export const beamLocalStiffness = (L,EI) => [[12,6*L,-12,6*L],[6*L,4*L*L,-6*L,2*L*L],[-12,-6*L,12,-6*L],[6*L,2*L*L,-6*L,4*L*L]].map(row=>row.map(v=>v*EI/L**3));
