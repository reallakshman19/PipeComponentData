// Advisory engineering review of the selected row; source values remain immutable.
// Stored-field coverage is not a complete required-property specification.
import {componentPropertyFacts} from '../componentSpecFacts.js';
import {activeFaceToFaceFact,primaryWeightFact,factFromPaths} from '../dimensionDisplay.js';
const positive=f=>f?.available&&typeof f.rawValue==='number'&&Number.isFinite(f.rawValue)&&f.rawValue>0;
export function reviewEngineeringData(row={}){
 const facts=componentPropertyFacts(row);
 const family=String(row.componentType??row.componentFamily??row.component??'').toUpperCase();
 const sourceStatus=row.sourceDataStatus??row.provenance?.dataStatus??row.dataStatus??row.status??null;
 const runtimeStatus=row.dataStatus??row.status??row.provenance?.dataStatus??null;
 const groups={source:0,other:0,unavailable:0,alternative:0,alternativeUnavailable:0,notApplicable:0,issues:0};
 const findings=[];
 for(const f of facts){
  const basis=String(f.basis).toUpperCase();
  if(f.sourceIssue){groups.issues++;findings.push({code:'SOURCE_ISSUE',path:f.path,detail:f.sourceIssue,raw:f.sourceCell});}
  if(['NOT_APPLICABLE','N/A'].includes(basis)){groups.notApplicable++;continue;}
  if(f.applicability==='ALTERNATIVE'){groups[f.available?'alternative':'alternativeUnavailable']++;continue;}
  if(!f.available){groups.unavailable++;continue;}
  if(basis==='SOURCE_VALUE')groups.source++;else groups.other++;
 }
 if(family==='VALVE'&&row.valveType!=='PRESSURE_SAFETY'&&row.endType){
  const length=activeFaceToFaceFact(row);
  // Ball valve tables explicitly retain long and short source patterns; the
  // selected connection is not itself a pattern selection.
  const end=String(row.endType).toUpperCase(),facing=String(row.facing??'').toUpperCase();
  const shortKey=end==='BUTTWELD'||end==='BW'?'shortPatternBwMm':end==='FLANGED'&&facing==='RF'?'shortPatternRfMm':end==='FLANGED'&&facing==='RTJ'?'shortPatternRtjMm':null;
  const short=shortKey?factFromPaths(row,['dimensions.'+shortKey,shortKey]):null;
  if(row.valveType==='BALL'&&shortKey&&(positive(length)||positive(short))){
   findings.push({code:'PATTERN_UNSELECTED',path:positive(length)?length.path:short.path,detail:'Long/short construction not selected; '+(positive(length)?'long source value available':'long source value unavailable')+'; '+(positive(short)?'short source value available':'short source value unavailable')});
  }else if(!positive(length))findings.push({code:'ACTIVE_LENGTH_UNAVAILABLE',path:length?.path??null,detail:'Positive selected-construction length not established'});
  // Weight is advisory: no borrowing a different construction's mass.
  const mass=primaryWeightFact(row);
  if(!positive(mass))findings.push({code:'ACTIVE_MASS_UNAVAILABLE',path:mass?.path??null,detail:'Positive selected-construction mass not established'});
 }
 if(family==='VALVE'&&row.valveType==='PRESSURE_SAFETY')findings.push({code:'UNRESOLVED_CONNECTION',path:null,detail:'PSV connection and physical endpoints are not established by the source table'});
 if(family==='REDUCER'&&row.reducerType==='UNKNOWN')findings.push({code:'UNRESOLVED_CONSTRUCTION',path:null,detail:'Concentric/eccentric construction not specified'});
 if(family==='SUPPORT')findings.push({code:'PROJECT_SUPPORT_DATA',path:null,detail:'Project support values are not manufacturer dimensions'});
 if(row.engineeringGeometry?.warnings?.length)for(const detail of row.engineeringGeometry.warnings)findings.push({code:'PIPE_GEOMETRY_REVIEW',path:null,detail});
 return {family,sourceStatus,runtimeStatus,groups,findings,readyWithFindings:runtimeStatus==='READY'&&findings.length>0};
}
