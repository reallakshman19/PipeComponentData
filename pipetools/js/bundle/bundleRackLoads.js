// Common SI load ledger for the existing Bundle screen. Independent thermal and gravity cases.
const MM=304.8,G=9.80665,finite=Number.isFinite;
export function bundleLineMass({odMm,wallMm,insulationMm,sg,dryKgM,densityKgM3,insulationDensityKgM3}){
 if(![odMm,wallMm,insulationMm,sg].every(finite)||odMm<=2*wallMm||wallMm<=0||insulationMm<0||sg<0)return null;
 const dry=finite(dryKgM)&&dryKgM>=0?dryKgM:finite(densityKgM3)&&densityKgM3>0?Math.PI*wallMm*(odMm-wallMm)*1e-6*densityKgM3:null;
 const ins=insulationMm===0?0:finite(insulationDensityKgM3)&&insulationDensityKgM3>=0?Math.PI*insulationMm*(odMm+insulationMm)*1e-6*insulationDensityKgM3:null;
 if(dry===null||ins===null)return null;
 const water=Math.PI/4*(odMm-2*wallMm)**2*1e-3,fluid=water*sg;
 return {dry,ins,fluid,water,dead:dry+ins,operating:dry+ins+fluid,hydro:dry+ins+water,dryBasis:finite(dryKgM)&&dryKgM>=0?'CATALOG_MASS':'USER_CONFIGURED_DENSITY'};
}
export function straightSpanLoads({id,startFt,endFt,spacingFt,mass}){
 if(![startFt,endFt,spacingFt].every(finite)||spacingFt<=0||startFt===endFt||!mass)return [];
 const length=Math.abs(endFt-startFt),n=Math.ceil(length/spacingFt),dir=Math.sign(endFt-startFt),positions=Array.from({length:n+1},(_,i)=>Math.min(i*spacingFt,length));
 return positions.map((p,i)=>{const tributaryFt=((p-(positions[i-1]??p))+((positions[i+1]??p)-p))/2,factor=tributaryFt*.3048*G;return {lineId:id,stationMm:(startFt+dir*p)*MM,tributaryFt,deadN:-mass.dead*factor,operatingN:-mass.operating*factor,hydroN:-mass.hydro*factor};});
}
export function commonStationLoads(rows){
 const groups=new Map();for(const row of rows)for(const s of row.supportLoads??[]){const key=Math.round(s.stationMm*1e6)/1e6,g=groups.get(key)??{stationMm:key,deadN:0,operatingN:0,hydroN:0,lineIds:[]};for(const k of ['deadN','operatingN','hydroN'])g[k]+=s[k];g.lineIds.push(s.lineId);groups.set(key,g);}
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
