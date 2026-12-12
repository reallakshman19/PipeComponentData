import {displaySourceText} from '../engineeringProperty.js';
import {escapeSvgText as esc} from '../svg/safe.js';
import {compareMaterialSnapshots} from './materialSnapshot.js';
import {spanMaterialCurveKey} from './engineeringBasis.js';
const number=x=>x==null||x===''?null:Number.isFinite(Number(x))?Number(x):null;
const fmt=x=>Number.isFinite(x)?Number(x.toFixed(5)):'—';
const table=(head,rows)=>'<div class="span-table-scroll"><table class="pipe-span-table"><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
export function renderSourceIntegrity(input,assets){
 const s=compareMaterialSnapshots(assets.materialCurves,spanMaterialCurveKey(input),[['Installation','installationTemperatureC'],['Operating','temperatureC'],['Hydrotest','hydrotestTemperatureC'],['Empty','emptyTemperatureC']].map(([name,k])=>({name,temperatureC:number(input[k])})));
 return '<details class="span-optional"><summary>Material source comparison · '+esc(s.status)+'</summary><p class="span-small">Saved tables remain active until explicitly changed. Fingerprint is an edit diagnostic, not authentication. Deltas are table properties, not necessarily the selected manual calculation basis.</p>'+
 table(['Source','Revision','Fingerprint'],[['Active',displaySourceText(s.sourceBlob),s.actualFingerprint],['Recorded','—',s.recordedFingerprint],['Current',displaySourceText(s.currentBlob),s.currentFingerprint]])+
 table(['Property','Case','°C','Active','Current','Δ current-active','Unit'],s.properties.map(p=>[p.kind,p.name,fmt(p.temperatureC),fmt(p.saved),fmt(p.current),fmt(p.delta),p.unit]))+
 (s.curves.length?table(['Property','Curve','Changed stations','Undefined changes','Max absolute difference','Unit'],s.curves.map(c=>[c.kind,c.key,c.changed,c.unavailable,fmt(c.maxDelta),c.unit])):'<p>No numeric curve differences.</p>')+
 (s.aliasChanges?.length?table(['Property','Name','Saved mapping','Current mapping'],s.aliasChanges.map(c=>[c.kind,c.name,c.saved,c.current])):'')+
 s.warnings.map(w=>'<p class="span-warning">'+esc(w)+'</p>').join('')+
 (assets.materialCurves?'<button type="button" id="span-adopt-material">Use current material curves only</button><p class="span-small">Retains saved pipe and component records and all engineering inputs.</p>':'')+'</details>';
}
