// Original owner-inspired analytical benchmark inputs; no expected outputs.
export const dimensions={D:114.3,t:6.02,L:2000,E:200000,nu:.3,kt:175000,thermalStrain:.0006};
export const loads=[[100,200,1000,800],[900,1200,1000,800],[900,1200,1000,-200],[400,500,1000,-200],[-900,-1200,1000,800],[0,0,1000,800]];
export const thermalEnabled=[false,true,true,false,true,false];
export const profiles=[
 {id:'THERMAL',basis:'CLOSED_END_EXTENSION',pressure:[0,0,0,0,0,0]},
 {id:'CLOSED-END',basis:'CLOSED_END_EXTENSION',pressure:[0,2,4,4,2,0]},
 {id:'OPEN-END',basis:'OPEN_END',pressure:[0,2,4,4,2,0]}
];
export const frictionCoefficients=[.3,0];
