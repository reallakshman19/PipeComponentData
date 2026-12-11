import {rackOwnerMethod} from '../../../src/engine/project/analysisMethod.js';
// Single source-owned rack input editor for both workspaces.
import {formatKnownValue} from '../../../src/engine/frame/resultMeaning.js';
import {staticMethodOptions,staticMethodDescription,staticMethodLabel} from './analysisMethodView.js';
import {SUPPORT_PRESETS} from '../../../src/engine/frame/supportPresets.js';
import {renderRackCaseInputs,bindRackCaseInputs} from '../sectionDesigner/rackCaseInputs.js';
import {esc} from '../sectionDesigner/units.js';
export function renderRackOwnerToolbar(sd, structRes, advanced=false) {
  const bays = Array.isArray(sd.globalSettings?.bays) && sd.globalSettings.bays.length
    ? sd.globalSettings.bays
    : [{ id: 'B1', spanFt: sd.globalSettings?.anchorDistanceFt ?? 200, centerFraction: 0.5 }];
  const r = structRes?.results || {};
  const bayChips = bays.map((b, idx) => `<label class="sd-inline-lbl">${esc(b.id)} Span(ft)<input type="number" min="10" step="10" class="sd-in-xs" data-sd-bay-span="${idx}" value="${esc(b.spanFt)}" /></label>${bays.length > 1 ? `<button type="button" class="sd-mini-btn" data-sd-bay-del="${idx}" title="Remove bay">×</button>` : ''}`).join('');
  const meaning=r.resultMeaning;
  const massTxt=formatKnownValue(meaning?.mass.knownMassKg??r.totalMassKg,meaning?.mass.state,'kg');
  const fzTxt=formatKnownValue(meaning?.support.knownForceN?.[2]??r.totalSupportForceN?.[2],meaning?.support.state,'N');
  const resMax=meaning?.residual.value??structRes?.residualMetrics?.freeResidualMax;
  const residualTxt=Number.isFinite(resMax)?resMax.toExponential(2)+(meaning?.residual.state==='COMPLETE'?'':' (available lines only)'):'Unavailable';
  return `<div class="sd-loop-bar">
    <label>Analysis method <select data-rack-static-method>${staticMethodOptions(rackOwnerMethod(sd.globalSettings),advanced)}</select></label><p class="muted">${Object.keys(r.frameResults??{}).length?'Method used · '+esc([...new Set(Object.values(r.frameResults).map(f=>staticMethodLabel(f.analysisMethod?.actual??f.methodId)))].join(' / ')):staticMethodDescription(rackOwnerMethod(sd.globalSettings))}</p>
    <span class="chip">Flange envelope: ${Number.isFinite(r.envelope?.requiredCenteredWidthMm)?r.envelope.requiredCenteredWidthMm.toFixed(0)+' mm':'—'}</span>
    ${bayChips}
    ${bays.map((b,i)=>['start','end'].map(end=>`<label>${esc(b.id)} ${end} restraint <select data-rack-end="${end}" data-rack-end-index="${i}"><option value="">Legacy anchor</option>${SUPPORT_PRESETS.map(p=>`<option ${b[end+'Preset']===p?'selected':''}>${p}</option>`).join('')}</select></label>`).join('')).join('')}<span class="muted">Adjacent bays share one node; explicit end restraints replace legacy assumptions.</span>
    ${bays.map((b,i)=>`<label class="sd-inline-lbl">${esc(b.id)} support stations (ft from bay start)<input data-rack-stations="${i}" value="${esc(Array.isArray(b.supportStationsFt)?(b.supportStationsFt.length?b.supportStationsFt.join(', '):'none'):'')}" placeholder="Legacy generated" title="Comma-separated offsets; type none for no interior supports" /></label>`).join('')}<span class="muted">Use actual support offsets; blank retains legacy generation, none removes interior supports. Actual imported physical routes retain their own geometry and restraints; bay edits change schematic layout only for those lines.</span>
    <button type="button" class="sd-mini-btn" data-sd-action="add-bay">+ Bay</button>
    <div class="sd-loop-editor">
      <span class="sd-loop-meta">Physical mass: <strong>${esc(massTxt)}</strong> · Mapped vertical reaction ΣR<sub>z</sub>: <strong>${esc(fzTxt)}</strong> · Max Free Residual: <strong>${esc(residualTxt)}</strong></span>
    </div>
  </div>`;
}

export function renderRackOwnerControls(sd,result,open=false,advanced=false){return '<details class="bundle-card" data-rack-owner-controls '+(open?'open':'')+'><summary>Rack-owned inputs — method, bays, stations, cases and nozzles</summary>'+renderRackOwnerToolbar(sd,result,advanced)+renderRackCaseInputs(sd)+'<h5>Shared flexible rack supports (optional)</h5><p>Blank = independent supports. JSON array of exact rack group IDs, global x/y/z axes and explicit stiffnessNPerMm. Only physically restrained directions attach; local springs and prescribed movements must not conflict. Zero stiffness is an explicit free rack translation unless coupled by an explicit matrix. Optional crossStiffness array on a row: [{&quot;groupId&quot;:&quot;other-group&quot;,&quot;axis&quot;:&quot;x&quot;,&quot;stiffnessNPerMm&quot;:-1000}]. Declare a signed symmetric pair once or consistently both ways; use source-derived passive stiffness only. Use Whole rack calculation; no steel rotations or contact model.</p><textarea rows="4" style="width:100%" data-rack-coupling>'+esc(sd.globalSettings?.rackCouplingJson??'')+'</textarea></details>';}
export function bindRackOwnerInputs(root,sd,onDispatch){
  root.querySelector('[data-rack-static-method]')?.addEventListener('change',e=>onDispatch({type:'UPDATE_GLOBAL',key:'frameSettings',value:{...sd.globalSettings?.frameSettings,staticAnalysisMethod:e.target.value}}));
  root.querySelectorAll('[data-rack-end]').forEach(el=>el.addEventListener('change',()=>{const g=sd.globalSettings??{},bays=g.bays?.length?g.bays:[{id:'B1',spanFt:g.anchorDistanceFt??200,centerFraction:.5}],i=Number(el.dataset.rackEndIndex),key=el.dataset.rackEnd+'Preset';onDispatch({type:'UPDATE_GLOBAL',key:'bays',value:bays.map((b,j)=>{if(j!==i)return b;const v={...b};if(el.value)v[key]=el.value;else delete v[key];return v;})});}));
  root.querySelectorAll('[data-rack-stations]').forEach(el=>el.addEventListener('change',()=>{const g=sd.globalSettings??{},bays=g.bays?.length?g.bays:[{id:'B1',spanFt:g.anchorDistanceFt??200,centerFraction:.5}],i=Number(el.dataset.rackStations),raw=el.value.trim();const next=bays.map((b,j)=>{if(j!==i)return b;const v={...b};if(!raw)delete v.supportStationsFt;else v.supportStationsFt=raw.toLowerCase()==='none'?[]:raw.split(/[,\s]+/).map(x=>x.trim()===''?NaN:Number(x));return v;});onDispatch({type:'UPDATE_GLOBAL',key:'bays',value:next});}));
  bindRackCaseInputs(root,sd,onDispatch);
  root.querySelector('[data-rack-coupling]')?.addEventListener('change',e=>onDispatch({type:'UPDATE_GLOBAL',key:'rackCouplingJson',value:e.target.value}));
  root.querySelector('[data-sd-action="add-bay"]')?.addEventListener('click', () => onDispatch({ type: 'ADD_BAY' }));
  root.querySelectorAll('[data-sd-bay-span]').forEach((inp) => inp.addEventListener('change', () => {
    onDispatch({ type: 'UPDATE_BAY', index: Number(inp.dataset.sdBaySpan), spanFt: Number(inp.value) });
  }));
  root.querySelectorAll('[data-sd-bay-del]').forEach((btn) => btn.addEventListener('click', () => {
    onDispatch({ type: 'REMOVE_BAY', index: Number(btn.dataset.sdBayDel) });
  }));
}
