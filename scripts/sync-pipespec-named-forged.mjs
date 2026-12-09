import {readFileSync,writeFileSync} from 'node:fs';
import {buildNamedForgedPack} from '../src/db/sourceExpansionNamedForged.js';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const p='data/normalized/fittings-forged-named-expanded.json',text=JSON.stringify(buildNamedForgedPack(read),null,2)+'\n';
if(process.argv.includes('--write'))writeFileSync(new URL(p,root),text,'utf8');
else if(read(p)!==text)throw Error('Regenerate '+p+' with --write');
