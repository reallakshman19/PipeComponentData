// Advisory inventory; never modifies source files or disables engineering operations.
import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {auditSourceCoverage} from '../src/db/sourceCoverageInventory.js';
import {canonicalCatalogRows} from '../src/db/runtimeCatalog.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const json=p=>JSON.parse(readFileSync(path.join(root,p),'utf8'));
function list(dir){return readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(e=>{const p=dir+'/'+e.name;return e.isDirectory()?list(p):/\.csv$/i.test(p)?[p]:[];});}
const index=json('pipetools/data/db-index.json');
const refs=index.families.flatMap(f=>canonicalCatalogRows(f.repositoryPaths.flatMap(p=>json(p).rows)).map(r=>[r.id,r.componentType??r.componentFamily,r.source??r.provenance?.source??null]));
const result=auditSourceCoverage(list('docs/Pipedata/Database'),refs,json('data/raw-manifest/folder-family-map.json'));
if(process.argv.includes('--write'))writeFileSync(path.join(root,'data/audit/pipespec-source-path-inventory.json'),JSON.stringify(result,null,2)+'\n','utf8');
console.log(JSON.stringify({summary:result.summary,folders:result.folders,unresolved:result.unresolved},null,2));
