import {readFileSync,writeFileSync} from 'node:fs';
import {buildStubEndPack} from '../src/db/sourceExpansionStubEnd.js';
const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const path='data/normalized/fittings-stub-end-expanded.json',pack=buildStubEndPack(read),text=JSON.stringify(pack,null,2)+'\n';
if(process.argv.includes('--write'))writeFileSync(new URL(path,root),text,'utf8');
else if(read(path)!==text)throw Error('Regenerate '+path+' with --write');
console.log('DB_B2A_STUB',pack.rows.length,pack.metadata.sourceFiles.length);
