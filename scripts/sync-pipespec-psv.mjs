import {readFileSync,writeFileSync} from 'node:fs';
import {buildPsvPack,PSV_SOURCE} from '../src/db/sourceExpansionPsv.js';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const p='data/normalized/valves-psv-expanded.json',text=JSON.stringify(buildPsvPack(read(PSV_SOURCE)),null,2)+'\n';
if(process.argv.includes('--write'))writeFileSync(new URL(p,root),text,'utf8');
else if(read(p)!==text)throw Error('Regenerate '+p+' with --write');
