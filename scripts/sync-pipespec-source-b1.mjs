// Reproduce committed DB-B1 metric packs. Not a runtime gate.
import {readFileSync,writeFileSync} from 'node:fs';
import {splitCsvLine} from '../src/sourceParsers/csvCells.js';
import {buildDbB1Pack} from '../src/db/sourceExpansionB1.js';
const paths={FITTING:'data/normalized/fittings-swage-nipple-expanded.json',LINE_BLANK:'data/normalized/lineblanks-paddle-expanded.json',OLET:'data/normalized/olets-branch-expanded.json'};
const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
for(const [family,path] of Object.entries(paths)){
 const pack=buildDbB1Pack(family,read,splitCsvLine),text=JSON.stringify(pack,null,2)+'\n';
 if(process.argv.includes('--write'))writeFileSync(new URL(path,root),text,'utf8');
 else if(read(path)!==text)throw Error('Regenerate '+path+' with --write');
 console.log(family,pack.rows.length,'records from',pack.metadata.sourceFiles.length,'source tables');
}
