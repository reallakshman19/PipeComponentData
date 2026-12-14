// Independent analytical pure-moment circular centreline, B31J-2017 welding elbow
// equations as documented by Bentley AutoPIPE, not a vendor-output equivalence claim.
// Attached end correction values are explicitly synthetic analytical inputs, not published coefficients.
export const dimensions={D:508,t:6.35,R:762,E:200000,nu:.3,M:2400000,flangeLength:100};
export const profiles=[{id:'OFF',correction:'NO',ends:0},{id:'ON',correction:'YES',ends:0},{id:'FLANGE',correction:'YES',ends:1,endK:.8,endI:.7}];
export function bendReference({P,profile,basis='CLOSED_END_EXTENSION',moment=dimensions.M}){
 const {D,t,R,E,nu,flangeLength}=dimensions,d=D-2*t,r=(D-t)/2,I=Math.PI*(D**4-d**4)/64,A=Math.PI*(D**2-d**2)/4,Z=2*I/D,L=Math.PI*R/2,h=t*R/r**2;
 const pc=profile.correction==='YES'?P:0,dk=1+6*pc/E*(r/t)**(7/3)*(R/r)**(1/3),di=1+3.25*pc/E*(r/t)**(5/2)*(R/r)**(2/3);
 const k=Math.max(1,1.65/h/dk*(profile.endK??1)),ii=Math.max(1,.9/h**(2/3)/di*(profile.endI??1)),io=Math.max(1,.75/h**(2/3)/di*(profile.endI??1));
 const C=P*d*d/(D*D-d*d),B=C*(D/2)**2,eps=basis==='CLOSED_END_EXTENSION'?(1-2*nu)*C/E:0;
 const theta=moment*L*k/(E*I),motion=[-moment*R*R*k/(E*I)+eps*R,moment*R*R*(Math.PI/2-1)*k/(E*I)+eps*R,0,0,0,theta],tip=[...motion];if(profile.ends)tip[0]-=theta*flangeLength;
 return {P,basis,moment,A,I,Z,L,E,G:E/(2*(1+nu)),h,k,ii,io,C,eps,motion,tip,reaction:[0,0,0,0,0,-moment],vm:Math.max(...[d/2,D/2].map(r=>Math.hypot(Math.sqrt(3)*B/r**2,moment*r/I))),intensified:ii*Math.abs(moment)/Z,correction:profile.correction,correctionPressure:profile.correction==='YES'?P:null,ends:profile.ends};
}
