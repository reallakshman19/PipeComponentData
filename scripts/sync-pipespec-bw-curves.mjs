import {readFileSync,writeFileSync} from 'node:fs';
import {buildCurvePack,BW_CURVE_GROUPS} from '../src/db/sourceExpansionBwCurves.js';
const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
for(const [type,spec] of Object.entries(BW_CURVE_GROUPS)){
 const path='data/normalized/'+spec.pack,pack=buildCurvePack(type,read),text=JSON.stringify(pack,null,2)+'\n';
 if(process.argv.includes('--write'))writeFileSync(new URL(path,root),text,'utf8');
 else if(read(path)!==text)throw Error('Regenerate '+path+' with --write');
 console.log('DB_B2A_CURVE',type,pack.rows.length,pack.metadata.sourceFiles.length);
}
