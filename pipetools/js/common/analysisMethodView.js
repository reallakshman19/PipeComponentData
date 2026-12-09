import {AUTO_METHOD,PHYSICAL_METHOD,REFERENCE_METHOD,resolveAnalysisMethod} from '../../../src/engine/project/analysisMethod.js';
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const options=[[AUTO_METHOD,'Auto — recommended'],[PHYSICAL_METHOD,'Physical force/flexibility (non-FEA)'],[REFERENCE_METHOD,'FEA reference']];
export function staticMethodOptions(current){return options.map(([id,label])=>'<option value="'+id+'" '+((current??REFERENCE_METHOD)===id?'selected':'')+'>'+label+'</option>').join('');}
export function methodDescription(decision){if(!decision)return '';const name=decision.actual===PHYSICAL_METHOD?'Physical force/flexibility':decision.actual===REFERENCE_METHOD?'FEA reference':decision.actual;const t=decision.topology;return esc('Selected: '+decision.requested+' · Actual: '+name+' · '+decision.reason+(t?' · '+(t.componentCount??0)+' connected component(s), '+(t.cycleCount??0)+' cycle(s), '+(t.arcCount??0)+' arc(s)':''));}
export function staticMethodDescription(current,geometry){return methodDescription(resolveAnalysisMethod({requested:current,geometry}));}
