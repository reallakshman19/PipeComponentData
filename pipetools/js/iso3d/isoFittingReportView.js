import { projectIsoFittingFactorReport } from '../../../src/iso3d/isoFittingFactorReport.js';
import { isoSupportLinkEsc as esc } from './isoSupportFocus.js';

const number=value=>Number.isFinite(value)?String(Number(value.toPrecision(6))):'—';
const cell=value=>`<td${Number.isFinite(value)?` title="${esc(value)}"`:''}>${number(value)}</td>`;
const noFactors='No fitting factors were recorded for this state.';

function factorBasis(row) {
  const text=[row.source];
  if(row.pressureCorrection==='YES') text.push(`Pressure correction applied${row.pressureMPa===null?'':` at ${number(row.pressureMPa)} MPa`}`);
  if(row.pressureCorrection==='NO') text.push('Pressure correction off');
  if(Number.isFinite(row.eiIn)) text.push(`Supplied in-plane EI ${number(row.eiIn)} N·mm²`);
  if(Number.isFinite(row.eiOut)) text.push(`Supplied out-of-plane EI ${number(row.eiOut)} N·mm²`);
  if(row.memberIds?.length>1) text.push(`${row.memberIds.length} solved members`);
  text.push(...(row.warnings??[]));
  return `<strong>${esc(row.basis)}</strong>${text.filter(Boolean).length?`<small>${esc(text.filter(Boolean).join(' · '))}</small>`:''}`;
}

function fittingTable(rows) {
  if (!rows.length) return '';
  return `<div class="iso-factor-table" tabindex="0" aria-label="Scroll member factors">
    <table><caption>Member stiffness and bending recovery</caption><thead><tr>
      <th scope="col">Piece</th><th scope="col">SIF in-plane</th><th scope="col">SIF out-of-plane</th>
      <th scope="col">k in-plane</th><th scope="col">k out-of-plane</th><th scope="col">Basis</th>
    </tr></thead><tbody>${rows.map(row=>`<tr><th scope="row">${esc(row.pieceId)}<small>${esc(row.type)}</small>${row.sourceId?`<small>${esc(row.sourceId)}</small>`:''}</th>
      ${cell(row.sifIn)}${cell(row.sifOut)}${cell(row.kIn)}${cell(row.kOut)}<td>${factorBasis(row)}</td></tr>`).join('')}</tbody></table>
  </div>`;
}

function indexTable(rows) {
  if (!rows.length) return '';
  return `<div class="iso-factor-table" tabindex="0" aria-label="Scroll local stress indices">
    <table><caption>Local and assessment stress indices</caption><thead><tr>
      <th scope="col">Piece / location</th><th scope="col">Axial</th><th scope="col">In-plane</th>
      <th scope="col">Out-of-plane</th><th scope="col">Torsion</th><th scope="col">Basis</th>
    </tr></thead><tbody>${rows.map(row=>`<tr><th scope="row">${esc(row.pieceId)}<small>${esc(row.location??row.type)}</small></th>
      ${cell(row.axial)}${cell(row.inPlane)}${cell(row.outOfPlane)}${cell(row.torsion)}<td>${factorBasis(row)}</td></tr>`).join('')}</tbody></table>
  </div>`;
}

export function isoFittingReportHtml(report) {
  if(report.message) return `<p role="status">${esc(report.message)}</p>`;
  const basis=[report.solverId,report.inputFingerprint&&`Inputs ${report.inputFingerprint}`].filter(Boolean).join(' · ');
  return `<p class="muted" data-iso-fitting-report-basis>${esc(basis)}</p>${report.note?`<p>${esc(report.note)}</p>`:''}
    ${report.sections.map(section=>`<section>${section.id?`<h3>${esc(section.id)}</h3>`:''}
      ${fittingTable(section.rows)}${indexTable(section.indices)}${!section.rows.length && !section.indices.length && !section.notes.length?`<p>${noFactors}</p>`:''}
      ${section.notes.length?`<ul>${section.notes.map(note=>`<li>${esc(note)}</li>`).join('')}</ul>`:''}</section>`).join('')}`;
}

export function bindIsoFittingReport(host,getJob) {
  for(const button of host.querySelectorAll('[data-iso-fitting-report]')) button.addEventListener('click',()=>{
    const job=getJob();
    const cases=Object.values(job?.cases??{});
    const activeCase=job?.result?.caseId;
    const dialog=document.createElement('dialog');
    dialog.className='iso-factor-report';
    dialog.setAttribute('aria-labelledby','iso-factor-report-title');
    dialog.innerHTML=`<header><h2 id="iso-factor-report-title">SIF and flexibility factors</h2>
      <form method="dialog"><button type="submit" class="iso-mini-btn" autofocus>Close</button></form></header>
      ${cases.length>1 && job?.status==='DONE'?`<label>Result case <select data-iso-fitting-report-case>
        ${cases.map(result=>`<option value="${esc(result.caseId)}"${result.caseId===activeCase?' selected':''}>${esc(result.caseId+(result.ok?'':' · Unavailable'))}</option>`).join('')}
      </select></label>`:''}
      <div class="iso-factor-report-body" data-iso-fitting-report-body></div>`;
    const selector=dialog.querySelector('[data-iso-fitting-report-case]');
    const show=()=>{
      dialog.querySelector('[data-iso-fitting-report-body]').innerHTML=isoFittingReportHtml(projectIsoFittingFactorReport(getJob(),selector?.value??activeCase));
    };
    selector?.addEventListener('change',show);
    dialog.addEventListener('close',()=>{
      dialog.remove();
      if(button.isConnected)button.focus({preventScroll:true});
    },{once:true});
    show();
    document.body.append(dialog);
    dialog.showModal();
  });
}
