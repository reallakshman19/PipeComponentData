import {validationAsset} from '../reports/benchmarkAssets.js';
// Owner-approved benchmark library. Fixed values are independent hand references,
// not outputs recomputed by the production solver. Precision matches published reports.
const b=(id,title,mode,scopes,projects,evidence)=>({id:'PS-B'+id,title,mode,scopes,projects,evidence,pdf:'PS-B'+id+'.pdf'});
export const BENCHMARKS=Object.freeze([
 b('01','Two Equal Continuous Spans','sizing',['sizing'],['PS-B01.project.json'],'Owner screenshot; reconstructed sizing project, no original physical project.'),
 b('02','Insulated Pipe with Corrosion and Mill Tolerance','analysis',['sizing','analysis'],['PS-B02.project.json'],'Archived project, result export and browser screenshot, 2026-12-09.'),
 b('03','Pipe with Concentrated Valve Load','analysis',['analysis'],['PS-B03.project.json'],'Archived project, result export and browser screenshot, 2026-12-09.'),
 b('04','Pipe with Unsupported Overhang','analysis',['analysis'],['PS-B04.project.json'],'Archived screenshot partly clipped; exact numerical export retained.'),
 b('05','Reducer and Variable Stiffness','analysis',['analysis'],['PS-B05.project.json'],'Abrupt diameter step, not local tapered-reducer stress. Limits exceeded in archived example.'),
 b('06','Unequal Continuous Spans','analysis',['analysis'],['PS-B06.project.json'],'Archived variable-stiffness beam and screenshot; FIT not independently benchmarked.'),
 b('07','Thermal Expansion and Restraints','analysis',['analysis','compare'],['PS-B07.project.json'],'Archived thermal case; linear-elastic restraint result, not stability approval.'),
 b('08','Operating, Empty and Hydrotest','compare',['compare'],['PS-B08-OPERATING.project.json','PS-B08-EMPTY.project.json','PS-B08-HYDROTEST.project.json'],'Exact archived numerical exports; matching screenshots unavailable.')
]);
export const benchmarkScopes=[['all','All eight'],['sizing','Pipe Support Span'],['analysis','Beam analysis'],['compare','Case comparison']];
export function benchmarkScope(mode){return benchmarkScopes.some(([id])=>id===mode)?mode:'all';}
export function benchmarksFor(scope){return scope==='all'?BENCHMARKS:BENCHMARKS.filter(b=>b.scopes.includes(scope));}
export const benchmarkAsset=name=>validationAsset('benchmarks/'+name);
export function benchmarkTargetMode(benchmark,scope){return benchmark.scopes.includes(scope)?scope:benchmark.mode;}
