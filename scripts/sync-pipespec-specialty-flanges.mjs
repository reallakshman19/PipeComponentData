import {readFileSync,writeFileSync} from 'node:fs';
import {buildSpecialtyFlanges} from '../src/db/sourceExpansionSpecialtyFlanges.js';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const path='data/normalized/flanges-specialty-source-expanded.json',pack=buildSpecialtyFlanges(read),text=JSON.stringify(pack)+'\n';
if(process.argv.includes('--write'))writeFileSync(new URL(path,root),text);else if(read(path)!==text)throw Error('Regenerate '+path+' with --write');
console.log(pack.rows.length+' specialty flange records');
