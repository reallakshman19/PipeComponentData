import {AUTO_METHOD,PHYSICAL_METHOD,REFERENCE_METHOD,resolveAnalysisMethod} from '../../../src/engine/project/analysisMethod.js';
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const labels={[AUTO_METHOD]:'Auto', [PHYSICAL_METHOD]:'Physical force / flexibility', [REFERENCE_METHOD]:'Beam-element FEA',
 SPATIAL_LINEAR_ELASTIC_FRAME:'Beam-element FEA', PHYSICAL_FORCE_FLEXIBILITY_3D:'Physical force / flexibility', LEGACY_WORKBOOK:'Archived Kellogg worksheet'};
export const staticMethodLabel=id=>labels[id]??id??'Unavailable';
export function staticMethodOptions(current,advanced=false){
 const selected=current??REFERENCE_METHOD;
 const choices=advanced?[AUTO_METHOD,PHYSICAL_METHOD,REFERENCE_METHOD]:[AUTO_METHOD,PHYSICAL_METHOD];
 const existing=choices.includes(selected)?'':`<option value="${esc(selected)}" selected disabled>${esc(staticMethodLabel(selected))} · stored method</option>`;
 return choices.map(id=>`<option value="${id}" ${selected===id?'selected':''}>${labels[id]}</option>`).join('')+existing;
}
export function methodDescription(decision){
 if(!decision)return '';
 const requested=decision.requested===decision.actual?'':` · Selected ${staticMethodLabel(decision.requested)}`;
 return esc(`Method used · ${staticMethodLabel(decision.actual)}${requested}${decision.inherited?' · Rack owner method':''}`);
}
export function staticMethodDescription(current){
 const {actual,requested}=resolveAnalysisMethod({requested:current,staticOnly:true});
 if(requested===AUTO_METHOD)return 'Auto selects the physical linear-static method.';
 return actual===REFERENCE_METHOD?'Uses the spatial elastic frame solver with beam elements.':'Uses the physical force and flexibility solver.';
}
