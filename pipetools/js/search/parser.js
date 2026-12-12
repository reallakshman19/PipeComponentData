import { findCanonicalMatch } from './aliases.js';
import { applyInferenceRules } from './inference.js';
import { normalizeQuery, tokenizeQuery } from './normalize.js';

const SIZE = String.raw`(?:\d+\+\d+\/\d+|\d+(?:\.\d+)?)`;
const TYPE_FAMILIES = { valveType:'VALVE', flangeType:'FLANGE', fittingType:'FITTING', reducerType:'REDUCER', oletType:'OLET', gasketType:'GASKET', supportKind:'SUPPORT', lineBlankType:'LINE_BLANK' };
const CLASS_VALUES = new Set(['150','300','400','600','900','1500','2500','2000','3000','6000','9000']);

export function parseEngineeringSearch(query) {
  const normalized = normalizeQuery(query);
  let parsed = { raw: String(query ?? ''), normalized, filters: {}, tokens: tokenizeQuery(query), warnings: [], unmatched: [] };
  let remaining = normalized;
  const consume = (re, fn) => { remaining = remaining.replace(re, (...args) => { fn(...args); return ' '; }).replace(/\s+/g,' ').trim(); };
  const set = (key, value) => {
    if (parsed.filters[key] != null && String(parsed.filters[key]) !== String(value)) {
      parsed.warnings.push('Conflicting '+key+' values: '+parsed.filters[key]+' / '+value);
      parsed.conflicting = true;
    } else parsed.filters[key] = value;
  };
  // Pressure in psi is not an ASME class designation.
  consume(/\b(\d+)\s*PSI\b/g,(_,v)=>set('pressureRating',v+' psi'));
  consume(/\bBS\s*10\s+TABLE\s+([A-Z])\b/g,(_,v)=>{set('component','FLANGE');set('standard','BS 10 Table '+v);});
  consume(/\bAPI\s*6B\s+(WN|THREADED|BLIND)\b/g,(_,v)=>{set('component','FLANGE');set('standard','API 6B');set('flangeType','API6B_'+v);});
  consume(/\bAPI\s*6B\b/g,()=>{set('component','FLANGE');set('standard','API 6B');});
  // Explicit numeric roles are consumed before any bare numeric alias can see them.
  consume(/\bDN\s*(\d+)\b/g, (_,v)=>set('dn', Number(v)));
  consume(new RegExp('\\b(?:NPS\\s*)?('+SIZE+')"?x('+SIZE+')"?','g'), (_,a,b)=>set('nps', a+'x'+b));
  consume(new RegExp('\\bNPS\\s*('+SIZE+')"?|\\b('+SIZE+')\\s*(?:"|INCH\\b|IN\\b)','g'), (_,a,b)=>set('nps',a||b));
  consume(/\b(?:SCH|SCHEDULE)\s*([0-9]+[A-Z]*|XXS|XS|STD)\b/g, (_,v)=>set('schedule',v));
  const ratings=[];
  consume(/\b(?:CLASS|CL)\s*(\d+)\b|\b(\d+)\s*(?:#|LB\b)/g, (_,a,b)=>ratings.push(a||b));

  const match = (field, text=remaining) => findCanonicalMatch(field,text);
  const remove = alias => {
    if (!alias) return;
    const escaped=alias.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
    remaining=(' '+remaining+' ').replace(new RegExp(' '+escaped+' ','g'),' ').trim();
  };
  const comp = match('component');
  const typeCandidates=Object.entries(TYPE_FAMILIES).flatMap(([key,family])=>{
    const m=match(key);return m?[{...m,key,family}]:[];
  });
  // Explicit family wins except short FL/FLG, which may describe a valve end.
  const explicit=comp && !['FL','FLG'].includes(comp.alias);
  const eligible=typeCandidates.filter(m=>!explicit||m.family===comp.canonical||(comp.canonical==='FITTING'&&m.family==='REDUCER')||m.alias.startsWith(comp.alias+' '));
  const type=eligible.sort((a,b)=>b.len-a.len)[0];
  if(type){
    set(type.key,type.canonical);set('component',type.family);
    // Compound subtype aliases may carry a connection qualifier as well.
    if(type.alias==='SW CROSS')set('endType','SOCKET-WELD');
    if(type.alias==='THREADED CROSS')set('endType','THREADED');
    remove(type.alias);
  }
  if(comp){
    if(!type && comp.alias==='FL'){
      parsed.ambiguousComponents=['VALVE','FLANGE'];
      remove(comp.alias);
    }else if(!type || explicit || type.family==='FLANGE'){
      if(!type)set('component',comp.canonical);
      remove(comp.alias);
    }
  }
  if(parsed.filters.component==='FITTING' && parsed.filters.fittingType==='REDUCER'){
    delete parsed.filters.fittingType;parsed.filters.component='REDUCER';
  }
  for(const field of ['endType','facing','schedule']){
    const m=match(field);if(m){set(field,m.canonical);remove(m.alias);}
  }
  // Bare ratings preserve the established shorthand. DN and NPS were already consumed.
  for(const token of remaining.split(' '))if(CLASS_VALUES.has(token)){ratings.push(token);remove(token);}
  for(const rating of ratings){
    if(['2000','3000','6000','9000'].includes(rating) && (!parsed.filters.component || ['OLET','FITTING'].includes(parsed.filters.component))){
      set('schedule',rating);
    }else set('classRating',rating);
  }
  if(!parsed.filters.nps){
    const bare=remaining.split(' ').find(t=>new RegExp('^'+SIZE+'$').test(t));
    if(bare){set('nps',bare);remove(bare);}
  }
  parsed=applyInferenceRules(parsed);
  parsed.unmatched=remaining.split(' ').filter(Boolean);
  if(parsed.unmatched.length && Object.keys(parsed.filters).length)parsed.warnings.push('Uninterpreted query text: '+parsed.unmatched.join(' '));
  return parsed;
}
