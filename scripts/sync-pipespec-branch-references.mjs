import {readFileSync,writeFileSync} from 'node:fs';
import {buildBranchSourceReference} from '../src/db/branchSourceReference.js';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const pack=buildBranchSourceReference(JSON.parse(read('data/audit/pipespec-source-path-inventory.json')),read);
writeFileSync(new URL('pipetools/data/source-reference-branch.json',root),'{\n  "schema": '+JSON.stringify(pack.schema)+',\n  "note": '+JSON.stringify(pack.note)+',\n  "tables": [\n'+pack.tables.map(t=>'    '+JSON.stringify(t)).join(',\n')+'\n  ]\n}\n');
console.log(JSON.stringify({files:pack.tables.length,sourceRows:pack.tables.reduce((n,t)=>n+t.rows.length,0),sampleWitnesses:pack.tables.reduce((n,t)=>n+t.witnesses.length,0)}));
