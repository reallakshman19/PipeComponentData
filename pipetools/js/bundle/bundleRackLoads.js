// Common SI load ledger for the existing Bundle screen. Independent thermal and gravity cases.
const MM=304.8,G=9.80665,finite=Number.isFinite;
export const MAX_RACK_STATIONS = 10_000;

export function bundleLineMass({odMm,wallMm,insulationMm,sg,dryKgM,densityKgM3,insulationDensityKgM3}){
 if (!finite(odMm) || !finite(wallMm) || odMm <= 2 * wallMm || wallMm <= 0) return null;
 const catalogMass = finite(dryKgM) && dryKgM >= 0;
 const metalDensity = finite(densityKgM3) && densityKgM3 > 0;
 const dry = catalogMass ? dryKgM : metalDensity ? Math.PI * wallMm * (odMm - wallMm) * 1e-6 * densityKgM3 : null;
 const knownInsulation = finite(insulationMm) && insulationMm > 0 && finite(insulationDensityKgM3) && insulationDensityKgM3 >= 0;
 const ins = insulationMm === 0 ? 0 : knownInsulation ? Math.PI * insulationMm * (odMm + insulationMm) * 1e-6 * insulationDensityKgM3 : null;
 const water = Math.PI / 4 * (odMm - 2 * wallMm) ** 2 * 1e-3;
 const fluid = finite(sg) && sg >= 0 ? water * sg : null;
 const dead = finite(dry) && finite(ins) ? dry + ins : null;
 const operating = finite(dead) && finite(fluid) ? dead + fluid : null;
 const hydro = finite(dead) ? dead + water : null;
 return { dry, ins, fluid, water, dead, operating, hydro, dryBasis: catalogMass ? 'CATALOG_MASS' : metalDensity ? 'USER_CONFIGURED_DENSITY' : 'UNAVAILABLE' };
}
export function straightSpanLoads({id,startFt,endFt,spacingFt,mass}){
 if (![startFt,endFt,spacingFt].every(finite) || spacingFt <= 0 || startFt === endFt || !mass) return [];
 const length = Math.abs(endFt - startFt), count = Math.ceil(length / spacingFt) + 1;
 if (!Number.isSafeInteger(count) || count > MAX_RACK_STATIONS) return [];
 const dir = Math.sign(endFt - startFt);
 const positions = Array.from({ length: count }, (_, i) => Math.min(i * spacingFt, length));
 return positions.map((p, i) => {
   const tributaryFt = ((p - (positions[i - 1] ?? p)) + ((positions[i + 1] ?? p) - p)) / 2;
   const force = (rate) => finite(rate) ? -rate * tributaryFt * .3048 * G : null;
   return { lineId:id, stationMm:(startFt + dir * p) * MM, tributaryFt, deadN:force(mass.dead), operatingN:force(mass.operating), hydroN:force(mass.hydro) };
 });
}
export function commonStationLoads(rows){
 const groups = new Map();
 for (const row of rows) for (const station of row.supportLoads ?? []) {
   const key = Math.round(station.stationMm * 1e6) / 1e6;
   const group = groups.get(key) ?? { stationMm: key, deadN: null, operatingN: null, hydroN: null, lineIds: [] };
   for (const k of ['deadN', 'operatingN', 'hydroN']) if (finite(station[k])) group[k] = (group[k] ?? 0) + station[k];
   group.lineIds.push(station.lineId);
   groups.set(key, group);
 }
 return [...groups.values()].sort((a,b)=>a.stationMm-b.stationMm);
}
export function bundleClearance(pipes,gapMm){
 if(!finite(gapMm)||gapMm<0||!pipes.length||pipes.some(p=>!finite(p.od_in)||!finite(p.insul_in)))return null;
 let edge=0;const positions=[];for(const p of pipes){const radius=(p.od_in/2+p.insul_in)*25.4;positions.push({lineId:p.lineId,centerMm:edge+radius,envelopeMm:2*radius});edge+=2*radius+gapMm;}
 return {gapMm,widthMm:edge-gapMm,positions};
}
export function signedThermalLoads(id,frame,startFt,endFt){
 const dir=Math.sign(endFt-startFt),nodes=new Map((frame.route?.nodes??[]).map(n=>[n.id,n]));
 return [...(frame.anchorReactions??[]),...(frame.guideReactions??[])].map(n=>{const p=nodes.get(n.nodeId)?.pos,r=n.reaction,valid=Array.isArray(r)&&r.length===6&&r.every(finite);return {lineId:id,nodeId:n.nodeId,stationMm:p?(startFt+dir*p[0])*MM:null,offsetMm:p?dir*p[1]*MM:null,forceN:valid?[-dir*r[0],-dir*r[1],-r[2]]:null,momentNmm:valid?[-dir*r[3],-dir*r[4],-r[5]]:null};});
}
