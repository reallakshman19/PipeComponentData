import { escapeSvgText as esc } from '../svg/safe.js';
import { renderRackProposalChanges } from '../common/rackProposalReview.js';
import { renderSolverDiagnostics } from '../common/solverDiagnostics.js';
import { rackEndPreset } from '../../../src/engine/rack/supportOwnership.js';
import { resolveCatalogFlange, resolveRackLineSection } from '../../../src/engine/props/catalogBridge.js';
import { guidedCriterion, guidedObjectives } from './rackGuidedStudy.js';

const amount = (v,unit='')=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:3})+(unit?' '+unit:''):'Unavailable';
const declared = v => v==null||v===''?'Blank':String(v);
const option = (value,label,selected,disabled=false) => `<option value="${esc(value)}"${selected?' selected':''}${disabled?' disabled':''}>${esc(label)}</option>`;
const criterionKeys = Object.keys(guidedObjectives);
const select = (label,key,options) => `<label>${label}<select data-guided-rack-field="${key}">${options}</select></label>`;

function sourceDetails(project,assets,model) {
  const {line,bay}=model;
  const g=project.globalSettings??{}, cases=['BASE',...(g.rackCases??[]).map(c=>c.id)];
  const display=(label,value,source)=>`<div><dt>${esc(label)}</dt><dd>${esc(value)} <span class="muted">${esc(source)}</span></dd></div>`;
  const lineId=line?.id??'', bayId=bay?.id;
  const physical=line?.physicalRoute;
  const geometry=physical?.geometry;
  let rows='';
  if(geometry) {
    const authored=(geometry.segments??[]).filter(s=>s.section||s.material||s.meta?.catalogRowId);
    rows+=display('Route',`${geometry.nodes?.length??0} nodes, ${geometry.segments?.length??0} members`,'Imported physical route');
    rows+=display('Catalog',declared(physical.settings?.catalogAuthority),'Imported route settings');
    rows+=display('Captured case',declared(physical.sourceCaseId),'Imported route');
    rows+=display('Member inputs',String(authored.length),'Members with a recorded section, material or catalog reference');
  } else if(line) {
    const section=resolveRackLineSection(line,assets), flange=resolveCatalogFlange({...line,allowFlangeRatioEstimate:line.allowFlangeRatioEstimate??g.allowFlangeRatioEstimate},assets);
    const operate=line.tOperate??g.frameSettings?.tOperate, install=line.tInstall??g.tInstall??g.frameSettings?.tInstall;
    const material=line.material||g.frameSettings?.defaultMaterial;
    rows+=display('Pipe',`NPS ${declared(line.sizeNps)} · Schedule ${declared(line.schedule)} · OD ${amount(section.odMm,'mm')} · Wall ${amount(section.wallMm,'mm')}`,section.sourceId??(section.missing?'Check size and schedule':section.sectionBasis==='EXPLICIT_SECTION'?'Section Designer line':'Rack catalog'));
    rows+=display('Flange',flange.applicable===false?'None':`${declared(line.flange)} · OD ${amount(flange.flangeOdMm,'mm')}`,flange.applicable===false?'Section Designer line':flange.sourceId??(flange.missing?'Check class, subtype or explicit OD':flange.dataSource));
    rows+=display('Material',declared(material),line.material?'Section Designer line':material?'Structural settings':'Enter the material in Section Designer');
    rows+=display('Operating temperature',operate==null||operate===''?'Blank':declared(operate)+' °F',line.tOperate!=null?'Section Designer line':operate!=null?'Structural settings':'Enter a temperature in Section Designer');
    rows+=display('Installation temperature',install==null||install===''?'Blank':declared(install)+' °F',line.tInstall!=null?'Section Designer line':install!=null?'Inherited from project':'Enter a temperature in Section Designer');
    rows+=display('Insulation thickness',line.insulationThk==null||line.insulationThk===''?'Blank':declared(line.insulationThk)+' mm','Section Designer line');
    if(bay) {
      const rests=['start','end'].map(end=>rackEndPreset(line,bay,g,end));
      const stations=bay.supportStationsFt??g.supportStationsFt;
      rows+=display('Bay span',declared(bay.spanFt)+' ft',bayId);
      rows+=display('End restraints',rests.map(r=>r.preset+(r.explicit?'':' (assumed)')).join(' / '),'Line, bay or project restraint settings');
      rows+=display('Support stations',Array.isArray(stations)?stations.length?stations.map(v=>declared(v)+' ft').join(', '):'None (explicit)':'Generated schematic positions',Array.isArray(stations)?'Bay or project stations':'Assumption');
      rows+=display('Guides',`Left ${declared(line.loopOverrides?.guideLeftFt)} · Right ${declared(line.loopOverrides?.guideRightFt)} ft`,'Section Designer loop overrides');
    }
  }
  rows+=display('Support stiffness',g.rackCouplingJson?.length?'Explicit shared stiffness':'Independent supports','Section Designer structural model');
  rows+=display('Load cases',cases.join(', '),'Section Designer');
  const physicalIds=(project.lines??[]).filter(l=>l.physicalRoute).map(l=>l.id);
  if(physicalIds.length) rows+=display('Imported routes in every solve',physicalIds.join(', '),'Source geometry');
  return `<details class="solver-disclosure" data-n3-section="rack-guided-source"><summary>Inputs from Section Designer</summary><dl class="rack-study-source">${rows}</dl>
    <button type="button" data-guided-rack-owner="${esc(lineId)}" data-guided-rack-edit>Edit source in Section Designer</button></details>`;
}

function comparisonTable(rows,plan,selected,enabled) {
  return `<div class="bundle-table-scroll"><table class="bundle-table" aria-label="Rack alternatives comparison"><thead><tr><th scope="col">Design</th>
    ${criterionKeys.map(key=>`<th scope="col">${guidedObjectives[key].label} (${guidedObjectives[key].unit})</th>`).join('')}</tr></thead><tbody>
    ${rows.map(row=>`<tr${row.id===selected?.id?' class="solver-row-selected"':''} data-rack-comparison-row="${esc(row.id)}">
      <th scope="row">${row.id==='BASE'?'Section Designer baseline':`<button type="button" data-guided-rack-preview="${esc(row.id)}" aria-pressed="${row.id===selected?.id}"${enabled?'':' disabled'}>${esc(row.label??row.id)}</button>`}</th>
      ${criterionKeys.map(key=>`<td>${amount(row.metrics?.[key])}<br><small>${guidedCriterion(row,key,plan.limits)}</small></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export function renderGuidedRack(project,study) {
  const {c,run,guided,baseline,assets}=study;
  const result=c.request?.guided?run?.result:null;
  const plan=guided.plan??{limits:baseline?.limits??{}};
  const rows=result?.rows??[];
  const selected=rows.find(r=>r.id===c.selected);
  const lines=(project.lines??[]).map(l=>option(l.id,`${l.id}${l.service?' · '+l.service:''}${l.physicalRoute?' · Imported route':''}`,l.id===guided.line?.id));
  const bays=guided.bays.map(b=>option(b.id,`${b.id} · ${declared(b.spanFt)} ft`,b.id===guided.bay?.id));
  const goals=criterionKeys.map(key=>option(key,guidedObjectives[key].label+(key!=='force'&&!Number.isFinite(baseline?.row.metrics?.[key])?' · Baseline unavailable':''),key===guided.objective,key!=='force'&&!Number.isFinite(baseline?.row.metrics?.[key])));
  const candidates=guided.plan?.guidedCandidates??[];
  const dim=guided.bay?.route;
  return `<section id="rack-study" tabindex="-1" class="bundle-card rack-guided-study" data-guided-rack>
    <div class="solver-card-head"><h4>Study alternatives</h4><button type="button" data-guided-rack-owner="${esc(guided.line?.id??'')}">Open Section Designer</button></div>
    ${baseline?comparisonTable([baseline.row,...rows],plan,selected,true):'<p role="status">Waiting for the Section Designer baseline…</p>'}
    ${baseline?.envelope!=null?`<p class="muted">Section envelope ${amount(baseline.envelope,'mm')}</p>`:''}
    <div class="bundle-form-grid">${select('Source line','lineId',lines.length?lines.join(''):option('','No lines',true))}
    ${select('Bay','bayId',option('','Choose a bay',!guided.bay,true)+bays.join(''))}${select('Compare by','objective',goals.join(''))}</div>
    ${dim?`<p>Bay ${esc(guided.bay.id)} · Loop leg (Y) ${amount(dim.heightMm/304.8,'ft')} · Loop width (X) ${amount(dim.widthMm/304.8,'ft')} · Nesting step ${amount(guided.step,'ft')}</p>`:''}
    ${candidates.length?`<ul class="rack-study-candidates" aria-label="Proposed dimensions">${candidates.map(r=>`<li>${esc(r.label)} <strong>${amount(r.reviewChanges[0].after,'ft')}</strong></li>`).join('')}</ul>`:''}
    ${guided.issue?`<p class="muted">${esc(guided.issue)}</p>`:''}
    <button type="button" class="solver-primary" data-guided-rack-run${candidates.length&&!run?.pending?'':' disabled'}>Compare ${candidates.length||''} ${candidates.length===1?'alternative':'alternatives'}</button>
    ${run?.pending&&c.request?.guided?'<button type="button" data-guided-rack-cancel>Cancel</button>':''}
    <p role="status">${esc(c.request?.guided?run?.pending?'Comparing complete rack designs…':run?.warning??c.guidedMessage??'':c.guidedMessage??'')}</p>
    ${selected?`<section class="rack-study-selection" aria-label="Selected alternative"><h5>${esc(selected.label)}</h5>
      ${renderRackProposalChanges(selected.reviewChanges)}
      ${renderSolverDiagnostics({warnings:[...(selected.violations??[]),...(selected.unknown??[]),...(selected.warnings??[])]},{scope:'rack-guided'})}
      <button type="button" data-guided-rack-send="${esc(selected.id)}"${selected.status==='INVALID'||selected.realizationIssues?.length?' disabled':''}>Send proposal to Section Designer</button></section>`:''}
    ${sourceDetails(project,assets,guided)}
  </section>`;
}
