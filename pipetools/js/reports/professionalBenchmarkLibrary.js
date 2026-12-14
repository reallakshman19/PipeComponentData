import {validationAsset} from './benchmarkAssets.js';
import {requestBenchmarkAccess} from './benchmarkAccess.js';
import {openPortableProject} from '../network3d/portableProject.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const load=async file=>{const r=await fetch(validationAsset(file));if(!r.ok)throw Error('Benchmark asset unavailable: '+file);return r.json();};
const link=(file,label,download=false)=>file?'<a href="'+esc(validationAsset(file))+'" '+(download?'download':'target="_blank" rel="noopener"')+'>'+esc(label)+'</a>':'';
export function openProfessionalBenchmarks(root,{openProject}={}){
 requestBenchmarkAccess(root,()=>show(root,{openProject}));
}
async function show(root,{openProject}){
 const doc=root.ownerDocument;if(doc.querySelector('[data-professional-benchmarks]')?.open)return;
 const dialog=doc.createElement('dialog');dialog.className='span-benchmark-library';dialog.dataset.professionalBenchmarks='true';dialog.setAttribute('aria-label','Professional engineering benchmarks');
 dialog.innerHTML='<header><div><h3>Professional engineering benchmarks</h3><p>Independent reference inputs and calculations. Archived evidence is not current project approval.</p></div><button type="button" data-prof-close aria-label="Close benchmarks">×</button></header><p data-prof-status role="status">Loading benchmark catalog…</p><nav data-prof-families></nav><div data-prof-cases></div>';
 doc.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.querySelector('[data-prof-close]').onclick=()=>dialog.close();dialog.showModal();
 const status=dialog.querySelector('[data-prof-status]'),nav=dialog.querySelector('[data-prof-families]'),list=dialog.querySelector('[data-prof-cases]');
 let manifest;try{manifest=await load('professional/index.json');if(!dialog.isConnected)return;}catch(e){status.textContent=e.message+' — build the published application to generate the library.';return;}
 status.textContent=manifest.families.length+' benchmark families · '+manifest.families.reduce((a,b)=>a+b.count,0)+' cases';
 let family=null,sequence=0,records=[];
 nav.innerHTML=manifest.families.map(f=>'<button type="button" data-prof-family="'+esc(f.id)+'" aria-pressed="false">'+esc(f.id)+'</button>').join(' ');
 async function choose(id){const seq=++sequence;family=manifest.families.find(f=>f.id===id);for(const b of nav.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.profFamily===id));list.textContent='Loading '+id+'…';
  try{const data=await load(family.file);if(seq!==sequence||!dialog.isConnected)return;records=data.cases;
   list.innerHTML='<h4>'+esc(family.title)+'</h4><p>'+esc(family.scope)+'</p><p>'+link(family.reference,'Archived independent evidence')+' '+link(family.report,'Hand calculation / actual UI report')+' '+link(family.archive,'Download paired engineering evidence',true)+'</p><p class="span-small">'+esc(family.evidenceNote)+'</p>'+records.map(c=>'<article class="span-benchmark-card" data-prof-case="'+esc(c.id)+'"><h4>'+esc(c.id+' — '+c.title)+'</h4><div class="span-benchmark-actions">'+link(c.project,'Download project',true)+' '+link(c.reference,'Independent reference')+' '+(c.project&&openProject?'<button type="button" data-prof-open>Open engineering project</button>':'')+' '+(c.live?'<button type="button" data-prof-run>Compare live kernel</button>':'')+'</div><div data-prof-result aria-live="polite"></div></article>').join('');
  }catch(e){if(seq===sequence)list.textContent=e.message;}}
 nav.addEventListener('click',e=>{const b=e.target.closest('[data-prof-family]');if(b)choose(b.dataset.profFamily);});
 list.addEventListener('click',async e=>{const button=e.target.closest('button'),card=button?.closest('[data-prof-case]'),c=records.find(r=>r.id===card?.dataset.profCase);if(!c||button.disabled)return;
  const out=card.querySelector('[data-prof-result]');button.disabled=true;try{
   if(button.hasAttribute('data-prof-open')){const project=await load(c.project);if(!card.isConnected)return;const patch=openPortableProject(project);dialog.close();openProject(patch);}
   else if(button.hasAttribute('data-prof-run')){out.textContent='Calculating independent comparison in worker…';const worker=new Worker(new URL('./professionalBenchmarkWorker.js',import.meta.url),{type:'module'});let rejectPending;const cancel=()=>{worker.terminate();rejectPending?.(Error('Benchmark comparison closed'));};dialog.addEventListener('close',cancel,{once:true});
    try{const result=await new Promise((resolve,reject)=>{rejectPending=reject;worker.onmessage=m=>m.data.error?reject(Error(m.data.error)):resolve(m.data);worker.onerror=()=>reject(Error('Benchmark worker unavailable'));worker.postMessage({family:family.id,id:c.id});});
     if(card.isConnected){const rows=result.rows??[];out.innerHTML='<p>'+esc(result.status)+' · '+rows.filter(r=>r.passed).length+'/'+rows.length+' matched. Live kernel comparison, not archived UI replay.</p><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Quantity</th><th>Hand reference</th><th>Actual</th><th>Result</th></tr></thead><tbody>'+rows.map(r=>'<tr>'+[r.key,JSON.stringify(r.expected),JSON.stringify(r.actual),r.passed?'PASS':'DIFFERENCE'].map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+(result.note?'<p>'+esc(result.note)+'</p>':'');}
    }finally{worker.terminate();dialog.removeEventListener('close',cancel);}
   }
  }catch(err){if(out.isConnected)out.textContent=err.message;}finally{if(button.isConnected)button.disabled=false;}});
 await choose(manifest.families[0]?.id);
}
