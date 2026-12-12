import {readFileSync,writeFileSync} from 'node:fs';
import {convertSpecialtyProfile} from '../pipetools/symbols/dxf/specialty-profile-converter.mjs';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
for(const e of JSON.parse(read('pipetools/symbols/dxf/specialty-profile-sources.json'))){
 const path='pipetools/symbols/dxf/'+e.svg,value=convertSpecialtyProfile(read(e.source),e.source);
 if(process.argv.includes('--write'))writeFileSync(new URL(path,root),value.svg);else if(read(path)!==value.svg)throw Error('Regenerate '+path);
}
