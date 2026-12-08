import {SPL2_DB} from './spl2_database.js';
import {calcLoopFromSpreadsheet} from './spl2_loop_algo.js';
import {resolveMaterialProperties} from '../../../src/engine/props/materialProps.js';
export function calculateLegacyLoopInputs({material,tempF,installF,nps,schedule,S,G,H,W,SA}){
 const props=resolveMaterialProperties(material,tempF,installF,{rangePolicy:'unavailable'}),cold=props.referenceE_psi,hot=props.E_psi,exp=props.expansionInPer100ft;
 const d=SPL2_DB.pipe_schedules[nps]?.od_in/25.4,t=SPL2_DB.pipe_schedules[nps]?.schedules?.[schedule]/25.4;
 if(!(cold>0&&hot>0&&d>2*t&&t>0&&S>0&&G>0&&H>=0&&W>0&&SA>0)||!Number.isFinite(exp))return {valid:false,props,d,t,warnings:['Selected section, thermal properties or geometry unavailable.',...props.warnings]};
 return {valid:true,props,d,t,result:calcLoopFromSpreadsheet(S,G,H,W,d,t,cold/1e6,exp,SA,hot/1e6),warnings:props.warnings};
}
export function renderLegacyLoop({document,window,convertInp,convertOut}){
 const get=id=>document.getElementById(id),read=id=>get(id)?.value,num=id=>{const v=read(id);return v==null||v===''?NaN:Number(v);},isSI=read('global_inp_units')==='SI';
 const inp=(id,type)=>convertInp(num(id),type,isSI),nps=read('loop_inp_nps'),schedule=read('loop_inp_sch'),material=read('loop_inp_mat'),tempF=inp('loop_inp_temp','temp'),installF=inp('global_inp_amb_temp','temp');
 const S=inp('loop_inp_s','lenLg'),G=inp('loop_inp_g','lenLg'),H=inp('loop_inp_h','lenLg'),W=inp('loop_inp_w','lenLg');
 const solved=calculateLegacyLoopInputs({material,tempF,installF,nps,schedule,S,G,H,W,SA:inp('loop_inp_stress','stress')});
 const out=(id,value,type,dec=2)=>{const el=get(id);if(!el)return;el.textContent=value==null||!Number.isFinite(value)?'—':convertOut(value,type,isSI).toLocaleString(undefined,{minimumFractionDigits:dec,maximumFractionDigits:dec});};
 out('loop_out_ec',solved.props.referenceE_psi==null?null:solved.props.referenceE_psi/1e6,'mod');
 out('loop_out_exp',solved.props.expansionInPer100ft,'exp',3);out('loop_out_d',solved.d,'lenSm',3);out('loop_out_t',solved.t,'lenSm',3);
 const r=solved.result;
 for(const [id,key,type,dec] of [['i','I','inertia',2],['beta','beta','',2],['l','L_total','lenLg',2],['ds','delta_Lx','lenSm',2],['fx','Fx','force',0],['fhot','Fhot','force',0],['fz','Fz','force',0],['stress_a','Sa','stress',0],['stress_b','Sb','stress',0]])out('loop_out_'+id,r?.[key],type,dec);
 if([S,G,H,W].every(Number.isFinite))window.loopCanvas?.updateDims(S,G,H,W,{nps,sch:schedule,tempF,mat:material});
 const status=get('loop_out_status');if(status){status.textContent=solved.valid?r.status:'INPUTS UNAVAILABLE';status.title=solved.warnings.join(' ');status.style.color=solved.valid&&r.status==='PASS'?'var(--green-ok)':'var(--red-error)';}
}
