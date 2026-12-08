// Rebuild the compact source table without duplicating OD cells across historical reducer packs.
import {readFileSync,writeFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const schedules=['10','100','10S','120','140','160','20','30','40','40S','5S','60','80','80S','STD','XS','XXS'];
const entries=schedules.map(schedule=>{
 const source='docs/Pipedata/Database/Ftbw/Reducers'+schedule+'.csv';
 const rows=readFileSync(new URL(source,root),'utf8').replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/).map(l=>l.split(',').map(x=>x.trim()));
 if(rows[1][0]!=='Size'||rows[1][2]!=='od')throw Error('Unexpected source schema '+source);
 const facts={};
 for(let i=2;i<rows.length;i++){
  const [nps,,raw]=rows[i];if(!nps)continue;
  if(Object.hasOwn(facts,nps))throw Error('Duplicate source NPS '+source+' '+nps);
  facts[nps]=[i+1,raw,/^\d+(?:\.\d+)?$/.test(raw)&&Number(raw)>0?Number(raw):null];
 }
 return '  '+JSON.stringify(source)+': '+JSON.stringify(facts);
});
const expected='// Generated from committed metric reducer CSV left-half Size/od columns.\n// Tuple = [1-based CSV row, original cell text, numeric OD in mm or null].\nexport const REDUCER_MATRIX_OD = Object.freeze({\n'+entries.join(',\n')+'\n});\n';
const output=new URL('src/db/reducerMatrixOd.generated.js',root);
if(process.argv.includes('--write'))writeFileSync(output,expected,'utf8');
else if(readFileSync(output,'utf8')!==expected)throw Error('Reducer OD table stale; run node pipetools/data/sync-reducer-matrix-od.mjs --write');
else console.log('REDUCER_MATRIX_OD source table synchronized');
