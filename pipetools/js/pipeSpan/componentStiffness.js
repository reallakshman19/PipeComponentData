import {spanNumeric} from './sectionGeometryInput.js';

// A finite user-supplied bending EI affects the declared footprint only.
// Mass accounting and pipe wall stress recovery are independent.
export function resolveComponentStiffness(records,endMm){
  const zones=[],errors=[],notices=[];
  for(const [i,r] of (records??[]).entries()){
    const mode=r.stiffnessMode??'PIPE_SECTION';
    if(mode==='PIPE_SECTION')continue;
    const x=spanNumeric(r.chainageM),length=spanNumeric(r.stiffnessLengthM),EI=spanNumeric(r.bendingEI_Nmm2);
    const a=x===null||length===null?NaN:(x-length/2)*1000,b=x===null||length===null?NaN:(x+length/2)*1000;
    if(mode!=='USER_EI'||!(length>0&&EI>0&&a>=0&&b<=endMm&&b>a)||zones.some(z=>a<z.endMm&&b>z.startMm)){
      errors.push('Component '+(i+1)+': explicit finite bending EI requires a positive non-overlapping footprint within the pipe.');continue;
    }
    zones.push({startMm:a,endMm:b,EI_Nmm2:EI,componentIndex:i,source:String(r.stiffnessSource??'').trim()||'USER_ENTERED'});
    notices.push('Component '+(i+1)+': explicit bending EI; same EI across gravity cases. Pipe nominal stress and axial thermal screening are not component-body stress or axial stiffness.');
  }
  return {zones,errors,notices};
}
