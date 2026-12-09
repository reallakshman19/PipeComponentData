import {sharedOwnerPatches,ownerInputKeys} from './physicalOwnerEdits.js';
import {resolveMemberCatalogSection} from '../../../src/engine/props/catalogSection.js';
import {catalogRowMatchesMember} from '../../../src/engine/props/componentMass.js';
import {renderBoundaryInputs,bindBoundaryInputs} from './boundaryInputs.js';
import { loadComponentRows } from '../loaders/componentLoader.js';
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const num=v=>Number.isFinite(v)?v.toFixed(3):'—';
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const opt=(arr,value)=>arr.map(x=>{const [k,label]=Array.isArray(x)?x:[x,x];return `<option value="${esc(k)}" ${k===value?'selected':''}>${esc(label)}</option>`;}).join('');
const ninput=(attr,key,label,v)=>`<label>${esc(label)}<input type="number" step="any" ${attr}="${esc(key)}" value="${esc(v)}"></label>`;
const sel=(attr,key,label,choices,v)=>`<label>${esc(label)}<select ${attr}="${esc(key)}">${opt(choices,v)}</select></label>`;
const caseTypes=['OPERATING','SUSTAINED','OCCASIONAL','HYDROTEST'];
export function defaultNetworkCases(){
 return [{id:'OPE',category:'OPERATING',thermalEnabled:true,az:-9806.65},{id:'SUS',category:'SUSTAINED',thermalEnabled:false,az:-9806.65}];
}
// Empty ordinary inputs inherit the source property. Arc null is an explicit
// geometry removal command, not a blank field. Preserve zero and false.
const supplied=v=>v!==null&&v!==undefined&&v!=='';
// Each nonblank line is an explicit temperature,value record; malformed input remains invalid, never silently dropped.
export function parseMaterialCurve(text){return String(text??'').trim().split(/\r?\n/).filter(l=>l.trim()).map(l=>l.trim().split(/[,;\s]+/).map(v=>v.trim()===''?NaN:Number(v)));}
export function applyNetworkComponents(geometry,n3={}){
 const owner=sharedOwnerPatches(geometry,n3.componentOverrides);
 return {...geometry,warnings:[...(geometry.warnings??[]),...owner.warnings],segments:(geometry.segments??[]).map(s=>{
  const original=s.meta??{},raw=n3.componentOverrides?.[s.id]??{};
  const group=owner.patches.get(s.id),overrides=Object.fromEntries(Object.entries(raw).filter(([k,v])=>(k==='arc'||supplied(v))&&(!group||!ownerInputKeys.includes(k)||(raw.massScope??original.massScope)==='CHILD'&&['massKg','massKgPerM'].includes(k))));
  if(overrides.bendFactors){const fields=Object.fromEntries(Object.entries(overrides.bendFactors).filter(([,v])=>supplied(v)));overrides.bendFactors={...original.bendFactors,...fields};}
  const meta={...original,...overrides};
  const changedId=Object.hasOwn(overrides,'catalogRowId')&&overrides.catalogRowId!==original.catalogRowId;
  const changedWeight=Object.hasOwn(overrides,'catalogWeightKey')&&overrides.catalogWeightKey!==original.catalogWeightKey;
  if(changedId&&!Object.hasOwn(overrides,'catalogWeightKey'))delete meta.catalogWeightKey;
  if((changedId||changedWeight)&&['ENRICHED_SOURCE','SOURCE_VALUE'].includes(original.massBasis)){
   for(const key of ['massKg','massKgPerM','massBasis','massSource','massSourceRow','massWeightKey'])delete meta[key];
  }
  if(Object.hasOwn(overrides,'massKg')){meta.massKg=overrides.massKg;meta.massBasis='USER_OVERRIDE';meta.massSource=null;meta.massSourceRow=null;meta.massWeightKey=null;}
  if(Object.hasOwn(overrides,'modulusMPa'))meta.explicitModulusOverride=true;
  if(Object.hasOwn(overrides,'thermalStrain'))meta.explicitStrainOverride=true;
  if(meta.materialOverride&&meta.materialOverride!==s.material&&!Object.hasOwn(overrides,'materialCurves')){delete meta.materialCurves;delete meta.materialOptions;}
  if(overrides.curveDraft){const draft=overrides.curveDraft;const curves={...meta.materialCurves,...(draft.source!==undefined?{source:draft.source}:{})};for(const key of ['modulusPsi','expansion'])if(Object.hasOwn(draft,key)){if(draft[key].trim())curves[key]=parseMaterialCurve(draft[key]);else delete curves[key];}meta.materialCurves=curves;}
  if(overrides.codeDraft){const draft=overrides.codeDraft;meta.codeProperties={...original.codeProperties,...draft};if(Object.hasOwn(draft,'allowableCurveText'))meta.codeProperties.allowableCurveMPa=parseMaterialCurve(draft.allowableCurveText);}
  if(group){
   const p=group.patch,spec={...original.massOwnerSpec};
   if(Object.hasOwn(p,'catalogRowId')&&p.catalogRowId!==spec.catalogRowId){delete spec.catalogWeightKey;delete meta.catalogWeightKey;}
   if(Object.hasOwn(p,'catalogRowId')||Object.hasOwn(p,'catalogWeightKey'))for(const k of ['massKg','massKgPerM','massBasis','massSource','massSourceRow','massWeightKey']){delete spec[k];delete meta[k];}
   if(Object.hasOwn(p,'massKg')||Object.hasOwn(p,'massKgPerM')){delete spec.massKg;delete spec.massKgPerM;Object.assign(spec,{massBasis:'USER_OVERRIDE',massSource:null,massSourceRow:null,massWeightKey:null});}
   for(const [k,v] of Object.entries(p)){if(['catalogRowId','catalogWeightKey','massKg','massKgPerM'].includes(k))spec[k]=v;else meta[k]=v;}
   if(Object.hasOwn(p,'catalogRowId'))meta.catalogRowId=p.catalogRowId;if(Object.hasOwn(p,'catalogWeightKey'))meta.catalogWeightKey=p.catalogWeightKey;
   if(Object.keys(p).some(k=>['catalogRowId','catalogWeightKey','massKg','massKgPerM'].includes(k))){if((raw.massScope??original.massScope)!=='CHILD'){delete meta.massKg;delete meta.massKgPerM;}}meta.massOwnerSpec=spec;if(group.conflict)meta.ownerEditConflict=true;
  }
  return {...s,material:meta.materialOverride??s.material,meta};
 })};
}
export function networkFrameSettings(n3={},geometry={}){
 const base={...Object.fromEntries(Object.entries(n3.frameSettings??{}).filter(([,v])=>supplied(v))),arcMaxAngleDeg:n3.arcMaxAngleDeg??5};
 if(n3.pressureSurfaces)base.pressureSurfaces=n3.pressureSurfaces.filter(s=>s.segmentId||s.kind!=='CLOSED_END');
 if(finite(n3.framePressureMPa))base.pressureMPa=n3.framePressureMPa;
 const contacts=n3.contacts?.map(c=>c.axis==='CUSTOM'?{...c,normal:c.normal??[c.nx??null,c.ny??null,c.nz??null]}:['x','y','z'].includes(c.axis)?{...c,normal:undefined}:{...c});
 if(contacts){
  base.contacts=contacts;
  base.nodeOverrides={...base.nodeOverrides};
  for(const c of contacts){if(!['x','y','z'].includes(c.axis)||!(geometry.nodes??[]).some(n=>n.id===c.nodeId))continue;const old=base.nodeOverrides[c.nodeId]??{};base.nodeOverrides[c.nodeId]={...old,restraint:{...old.restraint,[c.axis]:false}};}
 }
 return base;
}
export function networkCaseSpec(n3={},geometry={},inheritedSettings={}){
 const baseSettings=networkFrameSettings(n3,geometry),baseAcceleration=baseSettings.accelerationMmS2??inheritedSettings.accelerationMmS2??[0,0,-9806.65];
 if(n3.sourceMode==='editableRoute'&&n3.projectCaseSpec)return {geometry,baseSettings,cases:n3.projectCaseSpec.cases,ranges:n3.projectCaseSpec.ranges};
 const rows=n3.cases??defaultNetworkCases();
 const cases=rows.map(row=>{
  const settings={thermalEnabled:row.thermalEnabled!==false,...(n3.caseNodeOverrides?.[row.id]?{nodeOverrides:n3.caseNodeOverrides[row.id]}:{})};
  if([row.ax,row.ay,row.az].some(finite))settings.accelerationMmS2=[row.ax,row.ay,row.az].map((v,i)=>v??baseAcceleration[i]);
  if(finite(row.temperatureF))settings.tOperateOverrideF=row.temperatureF;
  if(finite(row.fluidDensity))settings.fluidDensityOverrideKgM3=row.fluidDensity;
  return {id:row.id,category:row.category,pressureMPa:row.pressureMPa,pressureAxialBasis:row.pressureAxialBasis,allowableMPa:row.allowableMPa,settings,pressureDesign:row.pressureDesignEnabled?(n3.pressureDesign??{}):undefined};
 });
 const range=n3.range??{from:'SUS',to:'OPE'};
 return {geometry,baseSettings,cases,ranges:range.from&&range.to?[{id:'RANGE',...range}]:[]};
}
const cache=new WeakMap();
export function networkCatalogState(state){return [...(cache.get(state)??new Map())].map(([family,r])=>({family,loading:r.loading===true,issues:r.issues??[],conflicts:r.conflicts??0}));}
export function retryNetworkCatalog(state){const c=cache.get(state);if(c)for(const [key,r] of c)if(!r.loading&&r.issues?.length)c.set(key,{...r,retry:true});}
export function networkCatalogRows(state,geometry,rerender){
 let c=cache.get(state);if(!c){c=new Map();cache.set(state,c);}
 const allowed=new Set(['PIPE','VALVE','FLANGE','FITTING','REDUCER','OLET','GASKET','SUPPORT']);
 const selected=geometry.segments?.find(s=>s.id===state.network3d?.selectedComponentId)??geometry.segments?.[0];
 const familyFor=s=>['ELBOW','BEND','TEE'].includes(s?.type)?'FITTING':s?.type;
 for(const family of new Set([...(geometry.segments??[]).map(s=>s.meta?.catalogRowId?.split('|')[0]),familyFor(selected),...((geometry.segments??[]).some(s=>s.meta?.useCatalogSection===true)||['REDUCER','ELBOW','BEND'].includes(selected?.type)?['PIPE']:[])].filter(f=>allowed.has(f)))){
  const previous=c.get(family);if(previous&&!previous.retry)continue;
  c.set(family,{...previous,rows:previous?.rows??[],loading:true,retry:false});
  void loadComponentRows(family,{root:'..',dbIndex:state.dbIndex}).then(r=>{c.set(family,{rows:r.rows??[],issues:r.issues??[],conflicts:r.metadata?.identityConflicts?.length??0});rerender?.();}).catch(e=>{c.set(family,{rows:previous?.rows??[],issues:[{message:e.message}]});rerender?.();});
 }
 return [...c.values()].flatMap(x=>x.rows);
}
export function renderNetworkInputs(n3,geometry,catalogRows=[],catalogState=[]){
 const nodes=(geometry.nodes??[]).map(n=>n.id),segs=(geometry.segments??[]),id=n3.selectedComponentId??segs[0]?.id,s=segs.find(x=>x.id===id)??segs[0],m=s?.meta??{},contacts=n3.contacts??[],cases=n3.cases??defaultNetworkCases(),range=n3.range??{from:'SUS',to:'OPE'};
 const fields=(attr,items,obj)=>items.map(([key,label])=>ninput(attr,key,label,obj[key])).join('');
 const contactRows=contacts.map((c,i)=>`<tr data-n3-contact-row="${i}"><td><select data-n3-contact="nodeId">${opt(['',...nodes],c.nodeId)}</select></td><td><select data-n3-contact="axis">${opt(['x','y','z','CUSTOM'],c.axis)}</select></td><td><select data-n3-contact="sign">${opt([['1','Positive'],['-1','Negative']],String(c.sign))}</select></td><td><input type="number" step="any" min="0" data-n3-contact="gapMm" value="${esc(c.gapMm)}"></td><td><input type="number" step="any" min="0" data-n3-contact="frictionCoefficient" value="${esc(c.frictionCoefficient)}"></td><td><input type="number" step="any" data-n3-contact="settlementMm" value="${esc(c.settlementMm)}"></td><td><input type="number" step="any" min="0" data-n3-contact="normalStiffnessNPerMm" value="${esc(c.normalStiffnessNPerMm)}" placeholder="Ideal"></td><td>${c.axis==='CUSTOM'?['nx','ny','nz'].map((k,j)=>`<input type="number" step="any" data-n3-contact="${k}" placeholder="${'XYZ'[j]}" value="${esc(c[k]??c.normal?.[j])}">`).join(''):'—'}</td><td><button type="button" data-n3-remove-contact="${i}">Remove</button></td></tr>`).join('');
 const caseRows=cases.map((c,i)=>`<tr data-n3-case-row="${i}"><td>${esc(c.id)}</td><td><select data-n3-case="category">${opt(caseTypes,c.category)}</select></td><td><input type="checkbox" data-n3-case="thermalEnabled" ${c.thermalEnabled!==false?'checked':''}></td>${[['temperatureF','°F'],['fluidDensity','kg/m³'],['pressureMPa','MPa'],['allowableMPa','MPa'],['ax','mm/s²'],['ay','mm/s²'],['az','mm/s²']].map(([key])=>`<td><input type="number" step="any" data-n3-case="${key}" value="${esc(c[key])}"></td>`).join('')}<td><select data-n3-case="pressureAxialBasis">${opt([['','Not specified'],['MEMBRANE','Add membrane axial'],['ALREADY_IN_FRAME','Already in frame']],c.pressureAxialBasis??'')}</select></td><td><input type="checkbox" data-n3-case="pressureDesignEnabled" ${c.pressureDesignEnabled?'checked':''}></td><td><button type="button" data-n3-remove-case="${i}">Remove</button></td></tr>`).join('');
 const arc=m.arc??{},df=m.bendFactors??{};
 const curveDraft=n3.componentOverrides?.[s?.id]?.curveDraft??{},curves=m.materialCurves??m.materialOptions?.materialCurves??{};
 const curveText=k=>curveDraft[k]??(Array.isArray(curves[k])?curves[k].map(row=>row.join(', ')).join('\n'):'');
 const cp=m.codeProperties??{},fs=n3.frameSettings??{},family=['ELBOW','BEND','TEE'].includes(s?.type)?'FITTING':s?.type;
 const matching=catalogRows.filter(r=>String(r.id??'').split('|')[0]===family&&catalogRowMatchesMember(s,r));
 const selectedRow=matching.find(r=>r.id===m.catalogRowId),sectionPreview=m.catalogRowId?resolveMemberCatalogSection(s,catalogRows):null;
 const weights=Object.entries({...selectedRow?.weights,...(selectedRow?.weightKg!=null?{weightKg:selectedRow.weightKg}:{}),...(selectedRow?.weightKgPerM!=null?{weightKgPerM:selectedRow.weightKgPerM}:{})}).filter(([k])=>/Kg$|^weightKgPerM$/.test(k));
 const arcValues={cx:arc.centerMm?.[0],cy:arc.centerMm?.[1],cz:arc.centerMm?.[2],nx:arc.normal?.[0],ny:arc.normal?.[1],nz:arc.normal?.[2],sweepDeg:finite(arc.sweepRad)?arc.sweepRad*180/Math.PI:null,...n3.arcDrafts?.[s?.id]};
 return `<details class="bundle-card" data-n3-section="engineering-settings"><summary><strong>Engineering settings — project defaults</strong></summary><div class="bundle-form-grid">${sel('data-n3-frame','taperPressureModel','Reducer pressure extension',[['MECHANICAL_ONLY','Mechanical only'],['LOCAL_CYLINDER_SCREEN','Local cylinder extension screen']],fs.taperPressureModel??'MECHANICAL_ONLY')}${sel('data-n3-frame','codeEdition','Stress equations',[['SCREENING','Nominal screening'],['ASME B31.3-2022','ASME B31.3-2022 equations']],fs.codeEdition??'SCREENING')}<label>Default material (if unspecified)<input data-n3-frame="defaultMaterial" value="${esc(fs.defaultMaterial??'Carbon Steel')}"></label>${sel('data-n3-frame','allowFamilyScreening','Family screening',[['true','Allow (screening only)'],['false','Use explicit/source properties only']],String(fs.allowFamilyScreening!==false))}${sel('data-n3-frame','materialRangePolicy','Outside temperature table',[['endpoint','Endpoint screening'],['unavailable','Unavailable']],fs.materialRangePolicy??'endpoint')}${fields('data-n3-frame',[['tOperate','Operating °F'],['tInstall','Installation °F'],['modulusMPa','Elastic modulus MPa'],['thermalStrain','Differential thermal strain'],['poisson','Poisson ratio'],['densityKgM3','Material density kg/m³'],['fluidDensityKgM3','Fluid density kg/m³'],['insulationMm','Insulation mm'],['insulationDensityKgM3','Insulation density kg/m³'],['corrosionMm','Corrosion mm'],['millTolerance','Mill tolerance %'],['sparseThresholdDof','Sparse solver crossover DOF'],['taperRecoverySamples','Reducer stress sample count'],['rigidMassCenterFraction','Default COG fraction when offset supplied'],['factorCacheSize','Factorization cache size (0 disables)'],['contactLoadSteps','Contact increments per stage'],['contactMaxStepCuts','Contact adaptive subdivisions'],['screenAllowablePsi','Nominal stress screen allowable psi']],{tOperate:70,tInstall:70,poisson:0.3,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,insulationDensityKgM3:0,corrosionMm:0,millTolerance:0,sparseThresholdDof:180,taperRecoverySamples:64,rigidMassCenterFraction:.5,factorCacheSize:16,contactLoadSteps:12,contactMaxStepCuts:6,...fs})}</div><div class="bundle-form-grid">${ninput('data-n3-pressure-state','internalMPa','Internal pressure (MPa)',fs.pressure?.internalMPa)}${ninput('data-n3-pressure-state','externalMPa','External pressure (MPa)',fs.pressure?.externalMPa)}${sel('data-n3-pressure-state','axialBasis','Mechanical pressure basis',[['','Select basis'],['MEMBRANE_ONLY','Membrane only'],['CLOSED_END_EXTENSION','Closed-end free extension'],['OPEN_END','Open-end Poisson strain'],['AXIAL_INCLUDED_IN_FRAME','Axial thrust supplied to frame']],fs.pressure?.axialBasis??'')}</div><p class="muted">Component inputs take precedence unless an explicit load-case override applies. Family properties are screening data, not verified grade allowables.</p></details><details class="bundle-card" data-n3-section="components"><summary><strong>Components — geometry, mass and stiffness</strong></summary>
 <div class="bundle-form-grid">${sel('data-n3-setting','selectedComponentId','Component',segs.map(s=>s.id),s?.id)}
 ${catalogState.map(r=>`<p class="muted">${esc(r.family)}: ${r.loading?'loading':r.issues.length?esc(r.issues.map(i=>i.message).join('; ')):'loaded'}${r.conflicts?' · '+r.conflicts+' conflicting identities (documented source precedence retained)':''}</p>`).join('')}${catalogState.some(r=>r.issues.length)?'<button type="button" data-n3-retry-catalog>Retry missing catalog sources</button>':''}
 <label>Catalog row ID<input list="n3-catalog-rows" data-n3-component="catalogRowId" value="${esc(m.catalogRowId)}"></label><datalist id="n3-catalog-rows">${matching.map(r=>`<option value="${esc(r.id)}"></option>`).join('')}</datalist>
 ${selectedRow?`<p class="muted">Source: ${esc(selectedRow.source??selectedRow.provenance?.source??'Unavailable')} · ${esc(selectedRow.subtype??selectedRow.reducerType??selectedRow.componentType)} · ${esc(selectedRow.dataStatus??'')}</p>`:''}
 ${['PIPE','ELBOW','BEND','REDUCER'].includes(s?.type)?`${sel('data-n3-component','useCatalogSection','Section dimensions',[['false','Use model / explicit dimensions'],['true','Use exact catalog pipe section']],String(m.useCatalogSection===true))}${s.type==='REDUCER'?sel('data-n3-component','catalogSectionOrientation','Reducer start end',[['LARGE_TO_SMALL','Large to small'],['SMALL_TO_LARGE','Small to large']],m.catalogSectionOrientation??'LARGE_TO_SMALL'):''}${sectionPreview?`<p class="muted">Inlet ${sectionPreview.inlet?esc(sectionPreview.inlet.od+' × '+sectionPreview.inlet.wall+' mm · '+sectionPreview.inlet.id):'unavailable'}${s.type==='REDUCER'?' · Outlet '+(sectionPreview.outlet?esc(sectionPreview.outlet.od+' × '+sectionPreview.outlet.wall+' mm · '+sectionPreview.outlet.id):'unavailable'):''}</p>${sectionPreview.warnings.map(w=>'<p class="muted">'+esc(w)+'</p>').join('')}`:''}`:''}
 <label>Weight field (if multiple)<input list="n3-catalog-weights" data-n3-component="catalogWeightKey" value="${esc(m.catalogWeightKey)}"></label><datalist id="n3-catalog-weights">${weights.map(([k,v])=>`<option value="${esc(k)}" label="${esc(v?.value??v)} ${k==="weightKgPerM"?"kg/m":"kg"}"></option>`).join('')}</datalist>
 <label>Material override<input data-n3-component="materialOverride" value="${esc(m.materialOverride??s?.material)}"></label>${fields('data-n3-component',[['modulusMPa','Elastic modulus MPa'],['thermalStrain','Differential thermal strain'],['poisson','Poisson ratio'],['densityKgM3','Material density kg/m³'],['fluidDensityKgM3','Fluid density kg/m³'],['tOperate','Operating °F'],['tInstall','Installation °F']],m)}
 ${sel('data-n3-component','rigid','Mechanical model',[['false','Elastic'],['true','Exact rigid link']],String(m.rigid===true||s?.type==='RIGID'))}
 ${s?.meta?.massOwnerId?sel('data-n3-component','massScope','Mass ownership',[['OWNER','Physical component total'],['CHILD','This member only']],m.massScope??'OWNER'):''}
 ${fields('data-n3-component',[['massKg','Explicit mass (kg)'],['massCenterFraction','COG fraction from start'],['bendingFlexibility','Bending flexibility k'],['bendingStressFactor','Bending stress factor'],['outletOdMm','Reducer outlet OD (mm)'],['outletWallMm','Reducer outlet wall (mm)'],['envelopeOdMm','Local body / flange envelope OD (mm)']],{...m,massKg:m.massKg??(m.massScope!=='CHILD'?m.massOwnerSpec?.massKg:undefined)})}
 ${ninput('data-n3-setting','arcMaxAngleDeg','Max bend mesh angle (°)',n3.arcMaxAngleDeg??5)}
 ${fields('data-n3-cog',[['0','COG offset X (mm)'],['1','COG offset Y (mm)'],['2','COG offset Z (mm)']],m.massCenterOffsetMm??[0,0,0])}
 ${fields('data-n3-arm',[['0','Rigid inlet arm (mm)'],['1','Rigid outlet arm (mm)']],m.rigidEndOffsetsMm??[0,0])}
 </div><p class="muted">Blank values use model/source properties. No catalog mass or component factors are manufactured.</p>
 <h4>Material temperature curves (optional, per component)</h4><label>Source / edition / grade<input data-n3-curve="source" value="${esc(curveDraft.source??curves.source)}"></label><div class="bundle-form-grid"><label>Modulus: °F, psi — one pair per line<textarea rows="4" data-n3-curve="modulusPsi">${esc(curveText('modulusPsi'))}</textarea></label><label>Expansion: °F, in/100 ft — one pair per line<textarea rows="4" data-n3-curve="expansion">${esc(curveText('expansion'))}</textarea></label></div><p class="muted">Supply either or both curves. Temperatures strictly increasing; use the same reference for all expansion values. Missing or invalid data is reported independently.</p>
 <h4>Code properties (per component)</h4><div class="bundle-form-grid">${sel('data-n3-code','edition','Property edition',[['','Select edition'],['ASME B31.3-2022','ASME B31.3-2022']],cp.edition??'')}<label>Exact material / product form<input data-n3-code="material" value="${esc(cp.material)}"></label><label>Allowable source<input data-n3-code="allowableSource" value="${esc(cp.allowableSource)}"></label><label>Stress index source<input data-n3-code="factorSource" value="${esc(cp.factorSource)}"></label>${fields('data-n3-code',[['internalAllowanceMm','Internal allowance mm'],['externalAllowanceMm','External allowance mm'],['referenceModulusMPa','Reference E at 70°F MPa'],['sustainedAllowableMPa','Sustained allowable MPa'],['rangeAllowableMPa','Displacement range allowable MPa'],...['sustained','range'].flatMap(p=>['Axial','InPlane','OutOfPlane','Torsion'].map(k=>[p+k,p+' '+k+' index']))],cp)}</div><label>Basic allowable curve: °F, MPa<textarea rows="4" data-n3-code="allowableCurveText">${esc(cp.allowableCurveText??cp.allowableCurveMPa?.map(r=>r.join(', ')).join('\n'))}</textarea></label><p class="muted">Material identity must match the component material. Straight pipe uses unity indices unless supplied; bends require four sourced indices. Separate sustained and displacement allowables; no grade-family substitution.</p>
 <div class="bundle-form-grid">${fields('data-n3-arc',[['cx','Arc centre X (mm)'],['cy','Arc centre Y (mm)'],['cz','Arc centre Z (mm)'],['nx','Arc normal X'],['ny','Arc normal Y'],['nz','Arc normal Z'],['sweepDeg','Signed sweep (°)']],arcValues)}</div>
 <div class="bundle-form-grid">${sel('data-n3-component','bendFactorMethod','Bend factor method',[['','Supplied / nominal'],['B31J2017_UNFLANGED_90','B31J-2017 unflanged 90° welding elbow']],m.bendFactorMethod??'')}${sel('data-n3-component','bendPressureCorrection','B31J pressure correction',[['','Select'],['YES','Apply using case pressure and modulus'],['NO','Uncorrected factors']],m.bendPressureCorrection??'')}</div><p class="muted">Automatic method uses nominal dimensions and arc radius; only the selected unflanged 90° model is implemented. Other end conditions require supplied factors.</p>
 <div class="bundle-form-grid">${fields('data-n3-bend',[['flexibilityInPlane','In-plane k'],['flexibilityOutOfPlane','Out-of-plane k'],['sifInPlane','In-plane SIF'],['sifOutOfPlane','Out-of-plane SIF']],df)}<label>Factor source / edition<input data-n3-bend="source" value="${esc(df.source)}"></label></div><button type="button" data-n3-apply-arc>Apply circular arc</button> <button type="button" data-n3-clear-arc>Clear arc</button>
 </details><details class="bundle-card" data-n3-section="contact"><summary><strong>Unilateral support and friction</strong></summary>${sel('data-n3-frame','contactLoadPath','Contact load path',[['SINGLE_INCREMENT','Single increment'],['PROPORTIONAL','Proportional increments'],['MECHANICAL_THEN_THERMAL','Mechanical then thermal']],fs.contactLoadPath??'SINGLE_INCREMENT')}<div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Node</th><th>Normal axis</th><th>Reaction direction</th><th>Gap mm</th><th>μ</th><th>Settlement mm</th><th>Normal stiffness N/mm</th><th>Custom normal X/Y/Z</th><th></th></tr></thead><tbody>${contactRows}</tbody></table></div>
 <button type="button" data-n3-add-contact>Add bearing</button><p class="muted">Axis mode overrides the selected model DOF. Custom normal retains other restraints; use the nodal restraints panel to release any conflicting DOF. Multiple stops and compliant contacts use the general constraint solver. Select a load path above; ordered case history remains separate.</p></details>
 <details class="bundle-card" data-n3-section="cases"><summary><strong>Load cases, displacement range and pressure design</strong></summary>
 ${n3.projectCaseSpec?'<p>Captured case definitions own case loads. Edit definitions in Engineering project or select actual case IDs in the boundary editor.</p>':''}<div ${n3.projectCaseSpec?'hidden':''}><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>ID</th><th>Category</th><th>Thermal</th><th>Temp °F</th><th>Fluid kg/m³</th><th>Pressure MPa</th><th>Allow MPa</th><th>aX mm/s²</th><th>aY mm/s²</th><th>aZ mm/s²</th><th>Axial pressure basis</th><th>Pressure design</th><th></th></tr></thead><tbody>${caseRows}</tbody></table></div>
 <button type="button" data-n3-add-case>Add load case</button>
 <div class="bundle-form-grid">${sel('data-n3-range','from','Range from',['',...cases.map(c=>c.id)],range.from)}${sel('data-n3-range','to','Range to',['',...cases.map(c=>c.id)],range.to)}${ninput('data-n3-range','allowableMPa','Range allowable MPa',range.allowableMPa)}<label><input type="checkbox" data-n3-range="displacementOnly" ${range.displacementOnly?'checked':''}>Endpoint force differences represent displacement loading only</label></div>
 <h4>Straight pipe pressure equation — supplied factors</h4><div class="bundle-form-grid">${fields('data-n3-pressure',[['allowableMPa','Pressure allowable S (MPa)'],['qualityFactor','Quality E'],['weldStrengthFactor','Weld factor W'],['coefficientY','Y'],['corrosionMm','Corrosion allowance (mm)'],['millTolerancePct','Mill tolerance (%)']],n3.pressureDesign??{})}<label>Source / edition<input data-n3-pressure="source" value="${esc(n3.pressureDesign?.source)}"></label></div>
 <p class="muted">Pressure membrane stresses are not pressure-thrust boundary loads. Supply actual thrust loads separately where required. Nominal stress screening only.</p></div></details>${renderBoundaryInputs(n3,geometry,n3.projectCaseSpec?.cases??cases)}`;
}
export function bindNetworkInputs(host,n3,geometry,actions){
 const patch=p=>actions.updateNetwork3d?.(p),value=el=>el.type==='checkbox'?el.checked:el.type==='number'?(el.value===''?null:Number(el.value)):el.value;
 const id=geometry.segments?.find(s=>s.id===n3.selectedComponentId)?.id??geometry.segments?.[0]?.id;
 const component=(key,v)=>{
  const next={...n3.componentOverrides?.[id]},s=geometry.segments?.find(s=>s.id===id),owner=s?.meta?.massOwnerId;
  if(owner&&['massKg','massKgPerM'].includes(key))next.massScope=next.massScope??s.meta.massScope??'OWNER';
  if(key==='catalogRowId'&&v!==next.catalogRowId)delete next.catalogWeightKey;
  if(key==='arc'||supplied(v))next[key]=v;else delete next[key];
  if(key==='massKg')delete next.massKgPerM;if(key==='massKgPerM')delete next.massKg;
  const all={...n3.componentOverrides,[id]:next};
  if(owner&&s.meta?.massOwnerSpec&&ownerInputKeys.includes(key)&&!(next.massScope==='CHILD'&&['massKg','massKgPerM'].includes(key)))for(const sibling of geometry.segments.filter(x=>x.id!==id&&x.meta?.massOwnerId===owner)){const o={...all[sibling.id]};if((o.massScope??sibling.meta?.massScope)==='CHILD'&&['massKg','massKgPerM'].includes(key))continue;delete o[key];if(key==='catalogRowId')delete o.catalogWeightKey;if(key==='massKg')delete o.massKgPerM;if(key==='massKgPerM')delete o.massKg;all[sibling.id]=o;}
  patch({componentOverrides:all});
 };
 const bind=(attr,fn)=>host.querySelectorAll('['+attr+']').forEach(el=>el.addEventListener('change',()=>fn(el.getAttribute(attr),value(el),el)));
 bind('data-n3-setting',(k,v)=>patch({[k]:v}));
 bind('data-n3-frame',(k,v)=>{const fs={...n3.frameSettings};if(supplied(v))fs[k]=k==='allowFamilyScreening'?v==='true':v;else delete fs[k];patch({frameSettings:fs});});
 bind('data-n3-pressure-state',(k,v)=>{const fs={...n3.frameSettings},p={...fs.pressure};if(supplied(v))p[k]=v;else delete p[k];fs.pressure=Object.keys(p).length?p:undefined;patch({frameSettings:fs});});
 bind('data-n3-component',(k,v)=>component(k,['rigid','useCatalogSection'].includes(k)?v==='true':v));
 bind('data-n3-code',(k,v)=>{const prior=n3.componentOverrides?.[id]?.codeDraft??{};component('codeDraft',{...prior,[k]:v});});
 bind('data-n3-curve',(k,v)=>{const prior=n3.componentOverrides?.[id]?.curveDraft??{};component('curveDraft',{...prior,[k]:v});});
 bind('data-n3-bend',(k,v)=>{const df={...n3.componentOverrides?.[id]?.bendFactors};if(v==null||v==='')delete df[k];else df[k]=v;component('bendFactors',Object.keys(df).length?df:null);});
 bind('data-n3-arm',(k,v)=>{const s=geometry.segments.find(s=>s.id===id),a=[...(s?.meta?.rigidEndOffsetsMm??[0,0])];a[Number(k)]=v??0;component('rigidEndOffsetsMm',a);});
 bind('data-n3-cog',(k,v)=>{const s=geometry.segments.find(s=>s.id===id);const a=[...(s?.meta?.massCenterOffsetMm??[0,0,0])];a[Number(k)]=v??0;component('massCenterOffsetMm',a);});
 bind('data-n3-arc',(k,v)=>patch({arcDrafts:{...n3.arcDrafts,[id]:{...n3.arcDrafts?.[id],[k]:v}}}));
 host.querySelector('[data-n3-apply-arc]')?.addEventListener('click',()=>{const a=Object.fromEntries([...host.querySelectorAll('[data-n3-arc]')].map(el=>[el.dataset.n3Arc,value(el)]));component('arc',{centerMm:[a.cx,a.cy,a.cz],normal:[a.nx,a.ny,a.nz],sweepRad:finite(a.sweepDeg)?a.sweepDeg*Math.PI/180:null});});
 host.querySelector('[data-n3-clear-arc]')?.addEventListener('click',()=>patch({arcDrafts:{...n3.arcDrafts,[id]:{}},componentOverrides:{...n3.componentOverrides,[id]:{...n3.componentOverrides?.[id],arc:null}}}));
 const contacts=n3.contacts??[];
 bind('data-n3-contact',(k,v,el)=>{const i=Number(el.closest('[data-n3-contact-row]').dataset.n3ContactRow);patch({contacts:contacts.map((c,j)=>i===j?{...c,[k]:k==='sign'?Number(v):v,...(['nx','ny','nz'].includes(k)?{normal:undefined}:{})}:c)});});
 host.querySelector('[data-n3-add-contact]')?.addEventListener('click',()=>patch({contacts:[...contacts,{nodeId:'',axis:'z',sign:1,gapMm:0,frictionCoefficient:0}]}));
 host.querySelectorAll('[data-n3-remove-contact]').forEach(el=>el.addEventListener('click',()=>patch({contacts:contacts.filter((_,i)=>i!==Number(el.dataset.n3RemoveContact))})));
 const cases=n3.cases??defaultNetworkCases();
 bindBoundaryInputs(host,n3,geometry,n3.projectCaseSpec?.cases??cases,actions);
 bind('data-n3-case',(k,v,el)=>{const i=Number(el.closest('[data-n3-case-row]').dataset.n3CaseRow);patch({cases:cases.map((c,j)=>i===j?{...c,[k]:v}:c)});});
 host.querySelector('[data-n3-add-case]')?.addEventListener('click',()=>{let i=1;while(cases.some(c=>c.id==='CASE'+i))i++;patch({cases:[...cases,{id:'CASE'+i,category:'OCCASIONAL',thermalEnabled:false,az:-9806.65}]});});
 host.querySelectorAll('[data-n3-remove-case]').forEach(el=>el.addEventListener('click',()=>patch({cases:cases.filter((_,i)=>i!==Number(el.dataset.n3RemoveCase))})));
 bind('data-n3-range',(k,v)=>patch({range:{...(n3.range??{from:'SUS',to:'OPE'}),[k]:v}}));
 bind('data-n3-pressure',(k,v)=>patch({pressureDesign:{...n3.pressureDesign,[k]:v}}));
}
export function renderNetworkCaseResults(result){
 const rows=[...Object.values(result?.cases??{}),...Object.values(result?.ranges??{})].flatMap(c=>Object.entries(c.members??{}).map(([id,m])=>`<tr><td>${esc(c.id)}</td><td>${esc(id)}</td><td>${esc(m.category??'DISPLACEMENT_RANGE')}</td><td>${num(m.stressMPa)}</td><td>${num(m.allowableMPa)}</td><td>${num(m.ratio)}</td><td>${num(m.codeStress?.stressMPa)}</td><td>${num(m.codeStress?.allowableMPa)}</td><td>${num(m.codeStress?.ratio)}</td><td>${esc(m.codeStress?.status??'—')}</td><td>${num(m.pressureDesign?.requiredNominalMm)}</td><td>${num(m.pressureDesign?.pressureCapacityMPa)}</td><td>${esc(m.pressureDesign?.status??'—')}</td><td>${esc(m.status)}</td><td>${esc([...(m.warnings??[]),...(m.codeStress?.warnings??[])].join('; '))}</td></tr>`));
 const warnings=[...Object.values(result?.cases??{}),...Object.values(result?.ranges??{})].flatMap(c=>(c.warnings??[]).map(w=>c.id+': '+w));
 return `<div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Case</th><th>Member</th><th>Category</th><th>Stress MPa</th><th>Allow MPa</th><th>Screen ratio</th><th>Code equation MPa</th><th>Code allowable MPa</th><th>Code ratio</th><th>Equation result</th><th>Required wall mm</th><th>Capacity MPa</th><th>Pressure design</th><th>Result</th><th>Basis warnings</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>${warnings.map(w=>`<p class="warn">${esc(w)}</p>`).join('')}`;
}
export function renderSupportResults(result){
 const contacts=result?.contact?.records??[],rigids=Object.entries(result?.rigidResults??{});
 return `${contacts.length?`<h4>Contact state</h4><table class="bundle-table"><thead><tr><th>Node</th><th>State</th><th>Normal N</th><th>Clearance mm</th><th>Friction N</th></tr></thead><tbody>${contacts.map(c=>`<tr><td>${esc(c.nodeId)}</td><td>${esc(c.mode)}</td><td>${num(c.normalReactionN)}</td><td>${num(c.clearanceMm)}</td><td>${num(Math.hypot(...c.frictionN))}</td></tr>`).join('')}</tbody></table>`:''}
 ${rigids.length?`<h4>Rigid body load transfer</h4><table class="bundle-table"><thead><tr><th>Component</th><th>Mass kg</th><th>Force N</th><th>Moment Nmm</th><th>Mass basis</th></tr></thead><tbody>${rigids.map(([id,r])=>`<tr><td>${esc(id)}</td><td>${num(r.mass.totalKg)}</td><td>${esc(r.forceAtRootN.map(num).join(', '))}</td><td>${esc(r.momentAtRootNmm.map(num).join(', '))}</td><td>${esc(r.mass.basis)}</td></tr>`).join('')}</tbody></table>`:''}`;
}
