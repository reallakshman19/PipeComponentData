import { escapeSvgText as esc } from '../svg/safe.js';

const coverageMessages = [
  [/DRY_DENSITY_UNKNOWN|dry density or component weight unknown|physical dry masses are unavailable/i, 'Dry mass inputs are incomplete. Loads include the known dry weight.'],
  [/FLUID_DENSITY_UNKNOWN|fluid mass inputs unavailable/i, 'Fluid density is missing. Loads include the known fluid weight.'],
  [/INSULATION_(?:DENSITY|THICKNESS)_UNKNOWN|insulation inputs unavailable/i, 'Insulation thickness or density is missing. Loads include the known insulation weight.'],
];
const isCoverage = /dry (?:density|mass)|physical dry masses|fluid (?:density|mass|contribution)|insulation (?:thickness|mass|inputs|contribution)|mass (?:coverage|is incomplete)|known applied mass/i;
const isAssumption = /Poisson.?s? ratio|screening convention|repository material transcription|family screening table|Euler.Bernoulli|guides are linear|nominal section screening|nominal straight stiffness|generated support positions|legacy anchor assumption|pressure correction explicitly omitted|assumed|presumed/i;
const memberPrefix = /^((?:[A-Z][A-Za-z0-9]*\d+)(?:[:_-][\w.-]+)*(?: \/ [A-Z]\w*\d+)?):\s+(.*)$/;

function group(items, getKind) {
  const unique = new Map();
  for (const item of items) {
    const text = typeof item === 'string' ? item : item?.message;
    if (!text) continue;
    const [,member,body]=text.match(memberPrefix)??[null,null,text];
    const coverage=coverageMessages.find(([pattern])=>pattern.test(body));
    const message = item?.kind==='Error'?body:coverage?.[1]??body;
    const kind = getKind(item,message);
    const key = JSON.stringify([kind,message,item?.field]);
    const current = unique.get(key) ?? {kind,message,field:item?.field,members:new Set()};
    const entity = member ?? item?.entityId ?? item?.lineId;
    if (entity) current.members.add(entity);
    unique.set(key,current);
  }
  return [...unique.values()].map(item=>({...item,members:[...item.members]}));
}

export function groupSolverDiagnostics({errors=[],warnings=[],assumptions=[],diagnostics=[]}={}) {
  const tag = (item, kind) => ({ ...(typeof item === 'string' ? {message:item} : item), kind });
  const normalized = Array.isArray(diagnostics)?diagnostics.map(item => tag(item, item?.severity==='ERROR'?'Error':item?.severity==='ASSUMPTION'?'Assumption':null)):[];
  const items = [...errors.map(item=>tag(item,'Error')),...normalized,...warnings,...assumptions.map(item=>tag(item,'Assumption'))];
  const output=group(items,(item,message)=>item?.kind??(isCoverage.test(message)?'Load coverage':isAssumption.test(message)?'Assumption':'Warning'));
  const preferred=new Set(output.filter(item=>item.kind==='Error'||item.kind==='Assumption').map(item=>item.message));
  return output.filter(item=>item.kind==='Error'||item.kind==='Assumption'||!preferred.has(item.message));
}

export function renderSolverDiagnostics(input, {targets={},scope=''}={}) {
  const groups=groupSolverDiagnostics(input);
  const renderRows = rows => `<ul>${rows.map(({message,members,field})=>`<li>${esc(message)}${members.length?` <span class="muted">${esc(members.join(', '))}</span>`:''}${targets[field]?` <a href="#${esc(targets[field])}" data-solver-target="${esc(targets[field])}">Go to input</a>`:''}</li>`).join('')}</ul>`;
  const errors=groups.filter(item=>item.kind==='Error');
  return `${errors.length?`<section class="solver-diagnostic solver-diagnostic-error" role="alert"><strong>Errors</strong>${renderRows(errors)}</section>`:''}`+
    [['Load coverage','Warnings · load coverage'],['Warning','Warnings'],['Assumption','Assumptions · model basis']].map(([kind,label])=>{
      const rows=groups.filter(item=>item.kind===kind);
      return rows.length?`<details class="solver-disclosure solver-diagnostic" data-n3-section="solver-diagnostics-${esc(scope)}-${esc(kind)}"><summary>${label} (${rows.length})</summary>${renderRows(rows)}</details>`:'';
    }).join('');
}
