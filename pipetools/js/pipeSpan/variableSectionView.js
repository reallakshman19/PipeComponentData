import {catalogSpanRows} from './engineeringBasis.js';
import {componentMassOptions} from './variableSections.js';
import {escapeSvgText as esc} from '../svg/safe.js';
const options=(values,selected)=>values.map(v=>'<option value="'+esc(v)+'" '+(String(v)===String(selected)?'selected':'')+'>'+esc(v)+'</option>').join('');
const fmt=v=>Number.isFinite(v)?Number(v.toFixed(4)):'—';
const field=(kind,i,key,value,placeholder='')=>'<input type="number" step="any" data-'+kind+'-index="'+i+'" data-'+kind+'-field="'+key+'" value="'+esc(value??'')+'" placeholder="'+esc(placeholder)+'" style="width:92px">';
const select=(kind,i,key,values,value)=>'<select data-'+kind+'-index="'+i+'" data-'+kind+'-field="'+key+'">'+options(values,value)+'</select>';
const txt=(kind,i,key,value)=>'<input type="text" data-'+kind+'-index="'+i+'" data-'+kind+'-field="'+key+'" value="'+esc(value??'')+'" style="width:110px">';
const table=(headers,rows)=>'<div style="overflow-x:auto"><table class="pipe-span-table"><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
const tr=cells=>'<tr>'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>';
const labeled=(name,control)=>'<label style="display:grid;gap:3px;min-width:95px"><small>'+esc(name)+'</small>'+control+'</label>';
const group=(title,items)=>'<fieldset style="display:flex;gap:8px;flex-wrap:wrap;border:1px solid var(--line);padding:8px;margin:6px 0"><legend>'+esc(title)+'</legend>'+items.map(([name,control])=>labeled(name,control)).join('')+'</fieldset>';
const remove=(kind,i)=>'<button type="button" data-'+kind+'-remove="'+i+'">Remove</button>';
// Allocate only an unclaimed interval; keep an unresolved draft when none exists.
export function nextSectionInterval(records,endM){
  if(!(Number.isFinite(endM)&&endM>0))return {startM:null,endM:null};
  const ranges=records.map(r=>[r.startM,r.endM]).filter(([a,b])=>Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>a&&b<=endM).sort((a,b)=>a[0]-b[0]);
  let at=0;for(const [a,b] of ranges){if(a>at)return {startM:at,endM:a};at=Math.max(at,b);}
  return at<endM?{startM:at,endM}:{startM:null,endM:null};
}
export function renderVariableSectionRegions(state,model,result){
  const input=state.spanInput??{},records=input.sectionOverrides??[],components=input.componentLoads??[];
  const base=result.row??{},catalog=catalogSpanRows(state.pipeCatalogRows??[]);
  const sectionRows=records.map((r,i)=>{
    const f=(k,placeholder='')=>field('section',i,k,r[k],placeholder),s=(k,values,value)=>select('section',i,k,values,r[k]??value);
    const db=r.geometrySource==='DB',endpointDb=r.geometrySource==='ENDPOINT_DB',sizes=[...new Set([...catalog.map(x=>x.nps),r.nps??input.nps])].filter(x=>x!=null).sort((a,b)=>a-b);
    const schedules=[...new Set([...catalog.filter(x=>x.nps===Number(r.nps??input.nps)).map(x=>x.schedule),r.schedule??input.schedule])].filter(x=>x!=null);
    return '<section class="span-section-record" data-section-record="'+i+'"><div class="span-region-head"><strong>Section '+(i+1)+'</strong>'+remove('section',i)+'</div>'+
      (r.startM==null||r.endM==null?'<p class="span-warning">Enter the section start and end chainages.</p>':'')+group('Chainage and nominal geometry',[['Kind',s('kind',['PIPE','REDUCER'],'PIPE')],['Start m',f('startM')],['End m',f('endM')],['Geometry',s('geometrySource',r.kind==='REDUCER'?['EXPLICIT','ENDPOINT_DB']:['EXPLICIT','DB'],'EXPLICIT')],
      ...((db||endpointDb)?[['NPS',s('nps',sizes,r.nps??input.nps)],['Schedule',s('schedule',schedules,r.schedule??input.schedule)]]:[['OD mm',f('odMm',base.odMm)],['Wall mm',f('wallMm',base.thicknessMm)]]),
      ...(r.kind==='REDUCER'?[...(endpointDb?[['End NPS',s('endNps',sizes,r.endNps??r.nps??input.nps)],['End schedule',s('endSchedule',[...new Set([...catalog.filter(x=>x.nps===Number(r.endNps??r.nps??input.nps)).map(x=>x.schedule),r.endSchedule??r.schedule??input.schedule])],r.endSchedule??r.schedule??input.schedule)]]:[['End OD mm',f('endOdMm')],['End wall mm',f('endWallMm')]]),['Mesh cells',f('divisions','8')]]:[])])+
      '<details class="span-optional"><summary>Material and structural basis</summary>'+group('Material and structural basis',[['Material',s('material',['INHERIT','CS','SS'],'INHERIT')],['E basis',s('modulusBasis',['INHERIT','AUTO','USER_ENTERED','MATERIAL_TABLE'],'INHERIT')],['OPE temp °C',f('temperatureC','inherit')],['Install °C',f('installationTemperatureC','inherit')],['Expansion µm/m/°C',f('thermalExpansionMicroPerC','inherit curve')],['Test temp °C',f('hydrotestTemperatureC','inherit')],['Empty temp °C',f('emptyTemperatureC','inherit')],['Test E MPa',f('hydrotestModulusNmm2','inherit')],['Empty E MPa',f('emptyModulusNmm2','inherit')],['E MPa',f('youngsModulusNmm2','inherit')],['Metal g/cm³',f('steelDensityGcm3','inherit')],['CA mm',f('corrosionMm','inherit')],['Mill %',f('millTolerancePct','inherit')],['OPE allowable MPa',f('allowableStressNmm2','inherit')],['Test allowable MPa',f('hydrotestAllowableStressNmm2','inherit')],['Empty allowable MPa',f('emptyAllowableStressNmm2','inherit')]])+
      '</details><details class="span-optional"><summary>Gravity and insulation</summary>'+group('Gravity and insulation',[['Fluid',s('service',['INHERIT','WATER','VAPOUR','CUSTOM'],'INHERIT')],['Insulation',s('insulation',['INHERIT','BARE','INSULATED'],'INHERIT')],['Ins. mm',f('insulationMm','inherit')],['Ins. kg/m³',f('insulationDensityKgM3','inherit')],['Water kg/m³',f('waterDensityKgM3','inherit')],['Gas kg/m³',f('vapourDensityKgM3','inherit')],['Custom kg/m³',f('customFluidDensityKgM3','inherit')],['Hydrotest kg/m³',f('testFluidDensityKgM3','inherit')],['Extra N/m',f('additionalWeightNPerM','inherit')]])+'</details>'+(r.kind==='REDUCER'&&r.geometrySource!=='ENDPOINT_DB'&&Number(r.odMm)===Number(r.endOdMm)?'<small class="span-small">Equal endpoint diameters — edit end OD to define a taper.</small>':'')+'</section>';
  });
  const compRows=components.map((r,i)=>{
    const f=k=>field('component',i,k,r[k]),s=(k,values,value)=>select('component',i,k,values,r[k]??value);
    const matches=(state.spanComponentRows??[]).filter(x=>x.componentType===(r.kind??'VALVE')&&componentMassOptions(x).length);
    const massOptions=componentMassOptions(matches.find(x=>x.id===r.sourceId)??{});
    const ids=[...new Set([r.sourceId??'',...matches.map(x=>x.id).filter(Boolean)])];
    const mass=r.massSource==='DB'?s('sourceId',ids,r.sourceId??'')+s('weightKey',['',...massOptions.map(o=>o.key)],r.weightKey??(massOptions.length===1?massOptions[0].key:''))+(massOptions.length?'<small>'+esc(massOptions.map(o=>o.key+' '+o.massKg+' kg').join(' · '))+'</small>':''):f('massKg');
    return '<section class="span-section-record"><div class="span-region-head"><strong>Component '+(i+1)+'</strong>'+remove('component',i)+'</div>'+
      group('Location and mass',[['Kind',s('kind',['VALVE','FLANGE','FITTING','OTHER'],'VALVE')],['Label',txt('component',i,'label',r.label)],['Chainage m',f('chainageM')],['Mass source',s('massSource',['USER','DB'],'USER')],['kg / exact record',mass],['Load ownership',s('massMode',['ADDITIONAL','REPLACE'],'ADDITIONAL')],...(r.massMode==='REPLACE'?[['Footprint m',f('lengthM')],['Gross hydrotest kg',f('hydrotestMassKg')],['Gross empty kg',f('emptyMassKg')]]:[])])+'</section>';
  });
  const resolved=model.sections.map(s=>tr([esc(s.id),fmt(s.startMm/1000),fmt(s.endMm/1000),esc(s.kind),fmt(s.odMm),fmt(s.wallMm),fmt(s.effectiveWallMm),fmt(s.weightNPerM),fmt(s.EI_Nmm2/1e12),fmt(s.sectionModulusMm3),esc(s.sourceId??s.geometryBasis),esc(s.material)]));
  const componentResults=model.components.map(c=>tr([esc(c.label),fmt(c.chainageMm/1000),fmt(c.massKg),fmt(c.forceN),fmt(c.removedN),fmt(c.netForceN),esc(c.source)]));
  return {
    sections:'<div class="span-region-head"><h4>Pipe sections</h4><button type="button" id="span-section-add">+ Section</button><button type="button" id="span-reducer-add">+ Reducer</button></div>'+sectionRows.join(''),
    components:'<div class="span-region-head"><h4>Components</h4><button type="button" id="span-component-add">+ Component</button><button type="button" id="span-component-catalog">Load catalogue</button></div><small>'+ (state.spanComponentRows?.length??0)+' records'+(state.spanComponentIssues?.length?' · '+state.spanComponentIssues.length+' source issues':'')+'</small>'+
      compRows.join(''),
    sectionResults:table(['ID','Start m','End m','Kind','OD mm','Nom. wall','Eff. wall','N/m','EI (10¹² N·mm²)','Z mm³','Geometry source','Material'],resolved),
    componentResults:componentResults.length?table(['Component','Chainage m','Mass kg','Gross N','Removed N','Net N','Source'],componentResults):'<p class="span-empty">No component loads.</p>',
    notes:'Sections inherit omitted properties. Replacement mass includes contents for each gravity case and removes gravity over its footprint; section stiffness is independent.'
  };
}
export function renderVariableSectionInputs(state,model,result){
  const v=renderVariableSectionRegions(state,model,result);
  return '<section class="pipe-span-variable">'+v.sections+v.components+v.sectionResults+v.componentResults+'</section>';
}
export function bindVariableSectionEvents(host,state,actions){
  const input=state.spanInput??{},base=input.customRow??{};
  const rows=kind=>kind==='section'?(input.sectionOverrides??[]):(input.componentLoads??[]);
  const key=kind=>kind==='section'?'sectionOverrides':'componentLoads';
  const change=(kind,i,field,value)=>{
    const list=rows(kind).map((r,j)=>{
      if(j!==i)return r;
      const next={...r};
      if(value==='INHERIT'||(value===null&&kind==='section'&&!['startM','endM','endOdMm','endWallMm'].includes(field)))delete next[field];else next[field]=value;
      if(field==='kind'&&kind==='section'&&value==='REDUCER'){next.geometrySource='EXPLICIT';next.odMm??=base.odMm??Number(host.querySelector('#span-odMm')?.value);next.wallMm??=base.thicknessMm??Number(host.querySelector('#span-thicknessMm')?.value);next.endOdMm??=next.odMm;next.endWallMm??=next.wallMm;}
      if(kind==='section'&&field==='geometrySource'&&value==='ENDPOINT_DB'){next.nps??=input.nps;next.schedule??=input.schedule;next.endNps??=next.nps;next.endSchedule??=next.schedule;}
      if(field==='kind'&&kind==='component'){next.sourceId='';delete next.weightKey;}
      if(field==='sourceId'&&kind==='component')delete next.weightKey;
      return next;
    });
    actions.updateSpanInput({[key(kind)]:list});
  };
  for(const kind of ['section','component']){
    host.querySelectorAll('[data-'+kind+'-field]').forEach(el=>el.addEventListener('change',()=>{
      const i=Number(el.dataset[kind+'Index']),f=el.dataset[kind+'Field'],value=el.type==='number'?(el.value===''?null:Number(el.value)):el.value;
      change(kind,i,f,value);
    }));
    host.querySelectorAll('[data-'+kind+'-remove]').forEach(el=>el.addEventListener('click',()=>actions.updateSpanInput({[key(kind)]:rows(kind).filter((_,i)=>i!==Number(el.dataset[kind+'Remove']))})));
  }
  const addSection=kind=>{
    const existing=rows('section');
    const end=String(input.continuousSpansCsv??'6,8,4').split(/[,\s]+/).map(Number).filter(n=>n>0).reduce((s,n)=>s+n,0)+Number(input.overhangM??2.2);
    const interval=nextSectionInterval(existing,end);
    const r={kind,...interval,geometrySource:'EXPLICIT',nps:input.nps,schedule:input.schedule};
    if(kind==='REDUCER'){r.odMm=base.odMm??Number(host.querySelector('#span-odMm')?.value);r.wallMm=base.thicknessMm??Number(host.querySelector('#span-thicknessMm')?.value);r.endOdMm=r.odMm;r.endWallMm=r.wallMm;r.divisions=8;}
    actions.updateSpanInput({sectionOverrides:[...existing,r]});
  };
  host.querySelector('#span-section-add')?.addEventListener('click',()=>addSection('PIPE'));
  host.querySelector('#span-reducer-add')?.addEventListener('click',()=>addSection('REDUCER'));
  host.querySelector('#span-component-add')?.addEventListener('click',()=>actions.updateSpanInput({componentLoads:[...rows('component'),{kind:'VALVE',chainageM:0,massSource:'USER',massKg:null,massMode:'ADDITIONAL'}]}));
  host.querySelector('#span-component-catalog')?.addEventListener('click',()=>actions.loadSpanComponentCatalog?.());
}
