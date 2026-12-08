// B31J-2017 Table 1-1 Sketch 1.1, documented by Bentley AutoPIPE:
// https://docs.bentley.com/LiveContent/web/AutoPIPE-v2026/Help/en/Topics/Codes/b31j_Welding_Elbow.html
// Bounded 90-degree unflanged bend model. Other end conditions require sourced factors.
export const B31J_ELBOW_METHOD='B31J2017_UNFLANGED_90';
export function weldingElbowFactors({odMm,wallMm,bendRadiusMm,sweepRad,pressureCorrection,pressureMPa,modulusMPa}={}){
 const unavailable=warning=>({factors:null,warnings:[warning]});
 const finite=Number.isFinite;
 if(![odMm,wallMm,bendRadiusMm,sweepRad].every(finite)||!(odMm>0&&wallMm>0&&2*wallMm<odMm&&bendRadiusMm>odMm/2)||Math.abs(Math.abs(sweepRad)-Math.PI/2)>1e-6)return unavailable('Selected B31J bend model requires a valid 90-degree circular elbow with nominal wall and bend radius.');
 if(!['YES','NO'].includes(pressureCorrection))return unavailable('Select whether to apply the B31J pressure correction.');
 const r=(odMm-wallMm)/2,h=wallMm*bendRadiusMm/r**2;
 let divisorK=1,divisorI=1;
 if(pressureCorrection==='YES'){
  if(!finite(pressureMPa)||pressureMPa<0||!finite(modulusMPa)||modulusMPa<=0)return unavailable('Pressure correction requires known pressure and elastic modulus.');
  divisorK+=6*(pressureMPa/modulusMPa)*(r/wallMm)**(7/3)*(bendRadiusMm/r)**(1/3);
  divisorI+=3.25*(pressureMPa/modulusMPa)*(r/wallMm)**(5/2)*(bendRadiusMm/r)**(2/3);
 }
 const k=Math.max(1,1.65/h/divisorK),ii=Math.max(1,0.9/h**(2/3)/divisorI),io=Math.max(1,0.75/h**(2/3)/divisorI);
 return {factors:{method:B31J_ELBOW_METHOD,source:'ASME B31J-2017 Table 1-1 Sketch 1.1; Bentley AutoPIPE welding elbow documentation',h,flexibilityInPlane:k,flexibilityOutOfPlane:k,sifInPlane:ii,sifOutOfPlane:io,sifAxial:1,sifTorsion:1,pressureCorrection,pressureMPa:pressureCorrection==='YES'?pressureMPa:null,modulusMPa:pressureCorrection==='YES'?modulusMPa:null},warnings:[]};
}
