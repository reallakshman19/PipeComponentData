// Compare completed solver receipts without accepting partial endpoints.
import fs from 'node:fs';
import path from 'node:path';
const dir=process.argv[2];
const read=(model,run)=>JSON.parse(fs.readFileSync(path.join(dir,model+'-'+run+'.json')));
const val=x=>Number.isFinite(x)?x.toFixed(3):'—';
const diff=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)?Math.abs(a-b):null;
const pct=(a,b)=>b?100*diff(a,b)/Math.abs(b):null;
const max=v=>v.some(n=>!Number.isFinite(n))?null:Math.max(...v);
const checkpoints=['SUS','OPE','COOL','REVERSE','REHEAT'];
const rows=[],lines=[
 '# Friction and load reversal verification','',
 'These are verification scenarios. All stress failures and incomplete assessments remain visible. A converged equilibrium alone is insufficient for engineering acceptance.','',
 '## Input basis','',
 'SKETCH and WT01 use μ = 0.30 on their one-way contact faces as a steel-on-steel assumption. SYS-177A retains the original contact values. Default one-way tangential stiffness is 10,000 N/mm. Bilateral contacts retain their specified ideal law. The sustained ramp includes friction. Each increment allows 300 iterations, with 10⁻⁶ N force and 10⁻⁷ mm gap tolerances. All ten SKETCH SHOE attachments are retained. These copies inherit the reviewed geometry, guide gaps, material and pressure assumptions. Confirm them against project records.',
 '',
 'The test follows sustained loading, full operating thermal strain, return to zero thermal strain, reversal to −10% and reheating to full strain. Weight and pressure remain applied. This is a signed strain excursion on the base profile. It does not characterize temperature-dependent properties below installation temperature.',
 '',
 '## Equilibrium and stress coverage','',
 '| Model | Run | Contact and balance | Frames checked | Solver status | Peak stress at first operating state, MPa | Peak stress member | Maximum operating ratio |',
 '|---|---|---|---:|---|---:|---|---:|'
];
const detailed=[];
for(const name of ['WT01','SKETCH','SYS-177A']){
 const cases={};
 for(const run of ['auto','static','cycle','refined']){
   const a=read(name,run);
   cases[run]=a;
   const op=a.results.OPE1??a.results.OPE??a.results.STATIC;
   const checked=a.steps.filter(s=>s.converged&&s.balance&&s.supports.every(q=>!q.issues.length));
   lines.push('| '+[name,run,a.complete?'Complete':'INCOMPLETE',checked.length,a.status,val(op?.stressMPa),op?.member??'—',val(op?.ratio)].join(' | ')+' |');
   if(!a.complete)process.exitCode=1;
   for(const [id,r] of Object.entries(a.results)){
     const step=a.steps.find(s=>s.id===id);
     rows.push([name,run,id,r.status,step?.converged,step?.balance,step?.m,step?.t,r.member,r.stressMPa,r.ratio,r.dispMm,step?.maxReactionN,step?.maxFrictionN,step?.workNmm,r.reason]);
   }
   if(a.failures.length)detailed.push(name+' '+run+' stopped at '+a.failures[0].loadStep+'. '+a.failures[0].reason,'');
 }
 const {cycle,refined}=cases;
 if(!cycle.complete||!refined.complete)continue;
 const lookup=(a,id)=>a.steps.find(s=>s.id===id);
 const delta=key=>max(checkpoints.map(id=>pct(cycle.results[id][key],refined.results[id][key])));
 const peak=key=>max(checkpoints.map(id=>pct(lookup(cycle,id)[key],lookup(refined,id)[key])));
 const changes=checkpoints.flatMap(id=>lookup(cycle,id).supports.map(s=>{
   const other=lookup(refined,id).supports.find(q=>q.id===s.id);
   return {id,support:s.id,change:Math.hypot(...s.forceN.map((f,i)=>f-other.forceN[i]))};
 })).sort((a,b)=>b.change-a.change);
 const opposite=lookup(refined,'OPE').supports.filter(s=>{
    const other=lookup(refined,'COOL').supports.find(q=>q.id===s.id);
    return Math.hypot(...s.forceN)>1&&Math.hypot(...other.forceN)>1&&s.forceN.reduce((d,x,i)=>d+x*other.forceN[i],0)<0;
 });
 const work=refined.steps.at(-1).workNmm;
 detailed.push('### '+name,'',
   'At '+opposite.length+' contacts, the heating and cooling endpoint friction vectors had a negative dot product with both magnitudes above 1 N. The eight-increment run accumulated '+val(work/1000)+' J of estimated friction work.',
   '',
   'Maximum relative changes across the five checkpoints were '+val(delta('stressMPa'))+'% in peak stress, '+val(delta('dispMm'))+'% in peak displacement and '+val(peak('maxReactionN'))+'% in peak reaction. Estimated total friction work changed by '+val(pct(cycle.steps.at(-1).workNmm,work))+'%.',
   '',
   'Largest individual contact force vector difference was '+val(changes[0].change)+' N at '+changes[0].support+' during '+changes[0].id+'.','');
}
lines.push('','Auto checks the available piping cases, with independent hydrotest. OPE2 is disabled in these projects. Static is a direct Spatial frame. Cycle and refined use continuous contact history with four adaptive or eight fixed thermal increments per leg, respectively. Frame counts for Auto cover the solved primary cases. Cycle counts include accepted increments.','',
 'The CSV lists every case. Ratios use the application’s available screening limits. The peak stress member and maximum ratio are separate metrics. PARTIAL can include an exceeded limit. No missing case, step or reaction is counted as a zero.','',
 '## Step sensitivity','',
 'Percent differences use the eight-increment result as reference. Small changes in global peaks can coexist with substantial local changes. This comparison measures sensitivity to discretization, without establishing independent solver accuracy.','',...detailed);
fs.writeFileSync(path.join(dir,'REVIEW.md'),lines.join('\n'));
const header='model,run,case,status,contact_converged,wrench_pass,mechanical_factor,thermal_factor,peak_stress_member,stress_MPa,maximum_ratio,displacement_mm,reaction_N,friction_N,work_Nmm,reason';
fs.writeFileSync(path.join(dir,'cases.csv'),[header,...rows.map(r=>r.map(x=>'"'+String(x??'').replaceAll('"','""')+'"').join(','))].join('\n')+'\n');
