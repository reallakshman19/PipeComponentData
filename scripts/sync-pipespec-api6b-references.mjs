import {readFileSync,writeFileSync} from 'node:fs';
import {buildApi6bReferences} from '../src/db/api6bSourceReference.js';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
writeFileSync(new URL('pipetools/data/source-reference-api6b.json',root),JSON.stringify(buildApi6bReferences(read))+'\n');
