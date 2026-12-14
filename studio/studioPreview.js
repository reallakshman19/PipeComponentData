const escapeHtml = value => String(value??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const valueText = item => item?.value==null?'Unavailable':String(item.value)+(item.unit?' '+item.unit:'');
function decorateSchematic(svg, options) {
 const styles=(options.dimensions===false?'[data-studio-dimension]{display:none}':'')+(options.leaders===false?'[data-studio-leader]{display:none}':'');
 return svg.replace('</svg>', '<style>'+styles+'</style><text x="400" y="510" fill="#cbd5e1" text-anchor="middle" font-size="12">Illustrative schematic - not a verified CAD projection</text></svg>');
}
export function studioFactView(row,mode,options={},facts=[],source={}){
 const title=mode==='Dimensions'?'Source dimensions':mode==='Source'||mode==='Iso'?'Source and provenance':mode+' view';
 const warning=mode==='Top'||mode==='Side'?'Verified '+mode.toLowerCase()+' projection not supplied for this record. Source facts remain available.':'';
 const cells=options.dimensions===false?[]:facts;
 const rows=cells.map(f=>'<tr><th scope="row">'+escapeHtml(f.label)+'</th><td>'+escapeHtml(f.value)+'</td>'+(options.sourceTags===false?'':'<td>'+escapeHtml(f.basis)+'</td>')+(options.provenance===false?'':'<td>'+escapeHtml(f.sourceColumn??'Unavailable')+'</td>')+'</tr>').join('');
 return '<section class="studio-fact-view" aria-label="'+escapeHtml(title)+'"><h3>'+escapeHtml(title)+'</h3>'+(warning?'<p role="status">'+escapeHtml(warning)+'</p>':'')+(options.provenance===false?'':'<p>Source token: '+escapeHtml(source.token)+' - row '+escapeHtml(source.rowNumber??'Unavailable')+'</p>')+(options.sourceTags===false?'':'<p>Data status: '+escapeHtml(row.dataStatus??'Unavailable')+'</p>')+(rows?'<table aria-label="'+escapeHtml(title)+'"><thead><tr><th scope="col">Field</th><th scope="col">Value</th>'+(options.sourceTags===false?'':'<th scope="col">Basis</th>')+(options.provenance===false?'':'<th scope="col">Source column</th>')+'</tr></thead><tbody>'+rows+'</tbody></table>':mode==='Iso'?'':'<p>No dimension layer selected or no source dimensions available.</p>')+'</section>';
}

export function previewSvg(row, options = {}) {
  if (row.componentType === 'VALVE') return decorateSchematic(valveSvg(row),options);
  if (row.componentType === 'PIPE') return decorateSchematic(pipeSvg(row),options);
  if (row.componentType === 'FLANGE') return decorateSchematic(flangeSvg(row),options);
  return genericSvg(row);
}

function svgDefs() {

  return `<defs>
    <pattern id="dot-grid" width="30" height="30" patternUnits="userSpaceOnUse"><circle cx="15" cy="15" r=".9" fill="rgba(0,229,255,.12)"/></pattern>
    <filter id="glow-c"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="glow-g"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <linearGradient id="metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e3a5f"/><stop offset=".4" stop-color="#2a5280"/><stop offset="1" stop-color="#112238"/></linearGradient>
    <linearGradient id="metal-h" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#112238"/><stop offset=".5" stop-color="#2a5280"/><stop offset="1" stop-color="#112238"/></linearGradient>
  </defs>`;
}

function svgBg() {
  return `<rect width="800" height="520" fill="#060e1c"/><rect width="800" height="520" fill="url(#dot-grid)"/>`;
}

function dimLine(x1,y1,x2,y2,label,lx,ly,color='#00e096') {
  return `<g data-studio-dimension="true">
    <line data-studio-leader="true" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="1" stroke-dasharray="5 3" opacity=".7"/>
    <circle data-studio-leader="true" cx="${x1}" cy="${y1}" r="3" fill="${color}" opacity=".9"/>
    <circle data-studio-leader="true" cx="${x2}" cy="${y2}" r="3" fill="${color}" opacity=".9"/>
    <text x="${lx}" y="${ly}" fill="${color}" font-family="Consolas,monospace" font-size="11" font-weight="600" text-anchor="middle" opacity=".95">${escapeHtml(label)}</text>
  </g>`;
}

function valveSvg(row) {
  const d = row.dimensions ?? {};
  const ff = valueText(d.faceToFaceRfMm);
  const ht = valueText(d.heightMm);
  const hw = valueText(d.handwheelDiaMm);
  const wt = valueText(d.rfRtjKg);
  return `<svg viewBox="0 0 800 520" xmlns="http://www.w3.org/2000/svg">${svgDefs()}${svgBg()}
    <!-- centerline -->
    <line x1="30" y1="260" x2="770" y2="260" stroke="rgba(0,229,255,.2)" stroke-dasharray="12 6" stroke-width="1"/>
    <!-- pipe stubs -->
    <rect x="40" y="220" width="155" height="40" fill="url(#metal)" stroke="#00e5ff" stroke-width="1.5" rx="3" filter="url(#glow-c)"/>
    <rect x="605" y="220" width="155" height="40" fill="url(#metal)" stroke="#00e5ff" stroke-width="1.5" rx="3" filter="url(#glow-c)"/>
    <!-- flange faces -->
    <rect x="188" y="200" width="18" height="80" fill="#1e3a5f" stroke="#00e5ff" stroke-width="2" rx="2"/>
    <rect x="594" y="200" width="18" height="80" fill="#1e3a5f" stroke="#00e5ff" stroke-width="2" rx="2"/>
    <!-- valve body -->
    <polygon points="206,200 310,140 490,140 594,200 594,320 490,380 310,380 206,320"
      fill="url(#metal)" stroke="#00e5ff" stroke-width="2" filter="url(#glow-c)"/>
    <!-- gate/wedge -->
    <rect x="355" y="152" width="90" height="216" fill="rgba(0,229,255,.06)" stroke="rgba(0,229,255,.3)" stroke-width="1" rx="3"/>
    <line x1="355" y1="200" x2="445" y2="200" stroke="rgba(0,229,255,.25)" stroke-width="1"/>
    <line x1="355" y1="260" x2="445" y2="260" stroke="rgba(0,229,255,.25)" stroke-width="1"/>
    <line x1="355" y1="320" x2="445" y2="320" stroke="rgba(0,229,255,.25)" stroke-width="1"/>
    <!-- stem -->
    <rect x="388" y="60" width="24" height="82" fill="url(#metal-h)" stroke="#00e5ff" stroke-width="1.5" rx="3"/>
    <!-- stuffing box -->
    <rect x="376" y="130" width="48" height="24" fill="#1e3a5f" stroke="#00e5ff" stroke-width="1.5" rx="3"/>
    <!-- handwheel -->
    <ellipse cx="400" cy="44" rx="88" ry="18" fill="none" stroke="#ffffff" stroke-width="3" filter="url(#glow-g)" opacity=".9"/>
    <ellipse cx="400" cy="44" rx="88" ry="18" fill="none" stroke="#00e5ff" stroke-width="1" opacity=".3"/>
    <circle cx="400" cy="44" r="8" fill="#1e3a5f" stroke="#fff" stroke-width="2"/>
    <line x1="312" y1="44" x2="488" y2="44" stroke="#fff" stroke-width="1.5" opacity=".3"/>
    <!-- body highlight -->
    <path d="M230 200 Q240 140 310 140" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="3"/>
    <!-- labels -->
    <text x="120" y="215" fill="rgba(0,229,255,.6)" font-family="Segoe UI,sans-serif" font-size="10" text-anchor="middle">FLANGED INLET</text>
    <text x="680" y="215" fill="rgba(0,229,255,.6)" font-family="Segoe UI,sans-serif" font-size="10" text-anchor="middle">FLANGED OUTLET</text>
    <!-- dimension lines -->
    ${dimLine(206,415,594,415,'RF F-F: '+ff,400,430,'#00e096')}
    ${dimLine(660,60,660,380,'H: '+ht,705,222,'#ffb900')}
    ${dimLine(312,18,488,18,'HW DIA: '+hw,400,13,'#a78bfa')}
    <!-- weight badge -->
    <rect data-studio-dimension="true" x="12" y="460" width="140" height="26" rx="6" fill="rgba(0,229,255,.06)" stroke="rgba(0,229,255,.2)" stroke-width="1"/>
    <text data-studio-dimension="true" x="82" y="477" fill="#00e5ff" font-family="Consolas,monospace" font-size="11" font-weight="600" text-anchor="middle">W: ${escapeHtml(wt)}</text>
    <!-- component type badge -->
    <rect x="630" y="460" width="160" height="26" rx="6" fill="rgba(167,139,250,.08)" stroke="rgba(167,139,250,.2)" stroke-width="1"/>
    <text x="710" y="477" fill="#a78bfa" font-family="Segoe UI,sans-serif" font-size="10" font-weight="700" text-anchor="middle" letter-spacing=".1em">${escapeHtml((row.valveType||''))} VALVE - ${escapeHtml(row.nps||'')}in - CL${escapeHtml(row.classRating||'')}</text>
  </svg>`;
}

function pipeSvg(row) {
  const d = row.dimensions ?? {};
  const od = valueText(d.outsideDiameterMm);
  const wt = valueText(d.wallThicknessMm);
  const id_ = valueText(d.insideDiameterMm);
  return `<svg viewBox="0 0 800 520" xmlns="http://www.w3.org/2000/svg">${svgDefs()}${svgBg()}
    <!-- centerline -->
    <line x1="30" y1="260" x2="770" y2="260" stroke="rgba(0,229,255,.2)" stroke-dasharray="12 6" stroke-width="1"/>
    <!-- cut-end face -->
    <ellipse cx="140" cy="260" rx="24" ry="130" fill="#0a1a2e" stroke="#00e5ff" stroke-width="2" filter="url(#glow-c)"/>
    <ellipse cx="140" cy="260" rx="14" ry="83" fill="#060e1c" stroke="#00e096" stroke-width="1.5"/>
    <!-- pipe body top & bottom walls -->
    <rect x="140" y="130" width="500" height="47" fill="url(#metal)" stroke="#00e5ff" stroke-width="1.5"/>
    <rect x="140" y="343" width="500" height="47" fill="url(#metal)" stroke="#00e5ff" stroke-width="1.5"/>
    <!-- pipe bore (inside) -->
    <rect x="140" y="177" width="500" height="166" fill="#040b18"/>
    <!-- cut-face right -->
    <ellipse cx="640" cy="260" rx="24" ry="130" fill="#0e1e33" stroke="#00e5ff" stroke-width="2" filter="url(#glow-c)"/>
    <ellipse cx="640" cy="260" rx="14" ry="83" fill="#060e1c" stroke="#00e096" stroke-width="1.5"/>
    <!-- wall thickness arrows -->
    <g data-studio-dimension="true"><line data-studio-leader="true" x1="660" y1="130" x2="710" y2="130" stroke="#ffb900" stroke-width="1"/>
    <line data-studio-leader="true" x1="660" y1="177" x2="710" y2="177" stroke="#ffb900" stroke-width="1"/>
    <line data-studio-leader="true" x1="700" y1="130" x2="700" y2="177" stroke="#ffb900" stroke-width="1.5"/>
    <text data-studio-dimension="true" x="718" y="158" fill="#ffb900" font-family="Consolas,monospace" font-size="11" font-weight="600">WT: ${escapeHtml(wt)}</text></g>
    <!-- OD dimension -->
    ${dimLine(140,90,640,90,'OD: '+od,390,83,'#00e096')}
    <!-- ID dimension -->
    ${dimLine(140,180,640,180,'ID: '+id_,390,173,'rgba(0,229,255,.55)')}
    <!-- schedule badge -->
    <rect x="630" y="460" width="160" height="26" rx="6" fill="rgba(167,139,250,.08)" stroke="rgba(167,139,250,.2)" stroke-width="1"/>
    <text x="710" y="477" fill="#a78bfa" font-family="Segoe UI,sans-serif" font-size="10" font-weight="700" text-anchor="middle" letter-spacing=".1em">PIPE - NPS${escapeHtml(row.nps||'')} - SCH${escapeHtml(row.schedule||'')}</text>
  </svg>`;
}

function flangeSvg(row) {
  const d = row.dimensions ?? {};
  const od = valueText(d.flangeOdMm);
  const thk = valueText(d.thicknessMm);
  const pcd = valueText(d.pcdMm);
  const boltN = Number(d.boltCount?.value);
  const r = 140; const cx = 300; const cy = 260;
  return `<svg viewBox="0 0 800 520" xmlns="http://www.w3.org/2000/svg">${svgDefs()}${svgBg()}
    <!-- flange body -->
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#metal)" stroke="#00e5ff" stroke-width="2.5" filter="url(#glow-c)"/>
    <!-- raised face (RF) -->
    <circle cx="${cx}" cy="${cy}" r="108" fill="#1a3355" stroke="rgba(0,229,255,.4)" stroke-width="1.5"/>
    <!-- bore -->
    <circle cx="${cx}" cy="${cy}" r="68" fill="#060e1c" stroke="#00e096" stroke-width="2"/>
    <!-- bolt holes -->
    ${boltCircles(cx, cy, 114, boltN)}
    <!-- PCD circle (dashed) -->
    <circle cx="${cx}" cy="${cy}" r="114" fill="none" stroke="rgba(255,185,0,.3)" stroke-width="1" stroke-dasharray="4 3"/>
    <!-- elevation view (right) -->
    <rect x="490" y="120" width="60" height="280" fill="url(#metal-h)" stroke="#00e5ff" stroke-width="2" rx="4"/>
    <rect x="494" y="175" width="52" height="170" fill="#060e1c" stroke="#00e096" stroke-width="1.5" rx="2"/>
    <rect x="480" y="155" width="80" height="20" fill="#1e3a5f" stroke="#00e5ff" stroke-width="1.5" rx="2"/>
    <rect x="480" y="325" width="80" height="20" fill="#1e3a5f" stroke="#00e5ff" stroke-width="1.5" rx="2"/>
    <!-- dim OD -->
    ${dimLine(cx-r, cy+165, cx+r, cy+165, 'OD: '+od, cx, cy+178, '#00e096')}
    <!-- dim Thk -->
    ${dimLine(620,120,620,400, 'THK: '+thk, 658, 262, '#ffb900')}
    <!-- dim PCD -->
    <text data-studio-dimension="true" x="${cx}" y="${cy+200}" fill="rgba(255,185,0,.7)" font-family="Consolas,monospace" font-size="10" text-anchor="middle">PCD DIA: ${escapeHtml(pcd)}</text>
    <!-- Bolt count -->
    <text data-studio-dimension="true" x="${cx}" y="${cy+215}" fill="rgba(0,229,255,.6)" font-family="Consolas,monospace" font-size="10" text-anchor="middle">${Number.isInteger(boltN)&&boltN>0?boltN:'Unavailable'} BOLTS</text>
    <!-- badge -->
    <rect x="630" y="460" width="160" height="26" rx="6" fill="rgba(167,139,250,.08)" stroke="rgba(167,139,250,.2)" stroke-width="1"/>
    <text x="710" y="477" fill="#a78bfa" font-family="Segoe UI,sans-serif" font-size="10" font-weight="700" text-anchor="middle" letter-spacing=".08em">${escapeHtml(row.subtype||'')} FLANGE - NPS${escapeHtml(row.nps||'')} - CL${escapeHtml(row.classRating||'')}</text>
  </svg>`;
}

function boltCircles(cx, cy, radius, count) {
  const n = Number.isSafeInteger(count)&&count>0?count:0;
  return Array.from({ length: n }, (_, i) => {
    const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="#1a3355" stroke="#00e5ff" stroke-width="1.5" filter="url(#glow-c)"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="rgba(0,229,255,.3)"/>`;
  }).join('');
}

function genericSvg(row) {
  return `<svg viewBox="0 0 800 520" xmlns="http://www.w3.org/2000/svg">${svgDefs()}${svgBg()}
    <rect x="140" y="150" width="520" height="200" rx="12" fill="url(#metal)" stroke="#00e5ff" stroke-width="1.5" stroke-dasharray="8 4" filter="url(#glow-c)"/>
    <text x="400" y="244" fill="#fff" font-family="Segoe UI,sans-serif" font-size="18" font-weight="700" text-anchor="middle">${escapeHtml(row.componentType)}</text>
    <text x="400" y="268" fill="rgba(0,229,255,.7)" font-family="Segoe UI,sans-serif" font-size="12" text-anchor="middle">Source-backed normalized row - no geometry inferred</text>
    <text x="400" y="310" fill="rgba(93,122,153,.9)" font-family="Consolas,monospace" font-size="11" text-anchor="middle">${escapeHtml(row.id)}</text>
  </svg>`;
}

export function emptySvg(message) {
  return `<svg viewBox="0 0 800 520" xmlns="http://www.w3.org/2000/svg">${svgDefs()}${svgBg()}
    <!-- plus icon -->
    <circle cx="400" cy="230" r="50" fill="rgba(0,229,255,.04)" stroke="rgba(0,229,255,.15)" stroke-width="1.5"/>
    <path d="M400 210v40M380 230h40" stroke="rgba(0,229,255,.35)" stroke-width="2.5" stroke-linecap="round"/>
    <text x="400" y="308" fill="#3d6080" font-family="Segoe UI,sans-serif" font-size="14" font-weight="500" text-anchor="middle">${escapeHtml(message)}</text>
    <text x="400" y="330" fill="#283d55" font-family="Consolas,monospace" font-size="11" text-anchor="middle">Select a component using the filters above</text>
  </svg>`;
}
