// Values remain source facts. The source sheets do not resolve the geometric
// endpoints/roles, so never create dimension arrows or infer a construction.
import {makePropertyFact} from '../engineeringProperty.js';
import {appendReferenceFactPanel} from './nippleReferencePanel.js';
import {projectReducerMatrixRow} from '../../../src/db/reducerMatrixDimensions.js';
const specs={
 Ftsc13:{family:'FITTING',subtype:'FLUSH_BUSHING',kind:'bushing',heading:'Source thread lengths — roles unspecified',note:'Mating size and thread roles not established',fields:[['Thread length (col 3)','dimensions.sourceThreadLength1Mm'],['Thread length (col 4)','dimensions.sourceThreadLength2Mm'],['Thread length (col 5)','dimensions.sourceThreadLength3Mm'],['Mass','weights.weightKg']]},
 Wbol3:{family:'OLET',subtype:'LATROLET',kind:'latrolet',heading:'Original branch table — source facts',note:'Connection and dimension endpoints unspecified',fields:[['Height A','dimensions.heightAMm'],['OD','dimensions.odMm'],['Hole','dimensions.holeMm'],['D','dimensions.socketBoreMm'],['E','dimensions.socketDepthMm'],['Mass','weights.weightKg']]},
 FtbwReducerReference:{family:'REDUCER',subtype:'UNKNOWN',kind:'reducer',heading:'Source reducer dimensions — type unspecified',note:'No selected concentric/eccentric type or offset',fields:[['Large OD','dimensions.largeEndOdMm'],['Small OD','dimensions.smallEndOdMm'],['Length H','dimensions.overallLengthMm'],['Approx. mass','weights.weightKg']]}
};
export function remainingReferenceFacts(row,code){
 const s=specs[code];
 if(!s||row?.componentType!==s.family||(row.reducerType??row.oletType??row.subtype)!==s.subtype)return [];
 if(code==='FtbwReducerReference'){
  if(row.source!=='docs/Pipedata/Database/Ftbw/Reducers80.csv')return [];
  row=projectReducerMatrixRow(row);
 }
 return s.fields.map(([label,path])=>({label,path,fact:makePropertyFact(row,path,{label})}));
}
export function addRemainingReferencePanel(svg,row,code){
 const facts=remainingReferenceFacts(row,code);
 if(facts.length)appendReferenceFactPanel(svg,row,facts,specs[code]);
}
