import {readFileSync,writeFileSync} from 'node:fs';
import {buildBs10References} from '../src/db/bs10SourceReference.js';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
writeFileSync(new URL('pipetools/data/source-reference-bs10.json',root),JSON.stringify(buildBs10References(read))+'\n');
