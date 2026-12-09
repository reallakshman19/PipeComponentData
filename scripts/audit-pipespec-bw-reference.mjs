import {readFileSync,writeFileSync} from 'node:fs';
import {reconcileBwReferences} from '../src/db/bwReferenceReconciliation.js';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const target='data/audit/pipespec-bw-reference-reconciliation.json',text=JSON.stringify(reconcileBwReferences(read),null,2)+'\n';
if(process.argv.includes('--write'))writeFileSync(new URL(target,root),text,'utf8');
else if(read(target)!==text)throw Error('Regenerate '+target+' with --write');
