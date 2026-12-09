import {readFile,writeFile} from 'node:fs/promises';
import {convertFittingSource} from './fitting-source-converter.mjs';
const specs=JSON.parse(await readFile(new URL('./fitting-source-specs.json',import.meta.url),'utf8'));
for(const spec of specs){
  const texts=await Promise.all(spec.sources.map(p=>readFile(new URL('../../../docs/Pipedata/Database/'+p+'.dxf',import.meta.url),'utf8')));
  const r=convertFittingSource(spec,texts);
  const outputs=[['symbols/'+spec.code+'.svg',r.svg]];
  if(!spec.referenceOnly)outputs.push(['slots/'+spec.code+'.json',JSON.stringify(r.binding,null,2)+'\n']);
  for(const [p,text] of outputs){const url=new URL(p,import.meta.url);if(process.argv.includes('--write'))await writeFile(url,text);else if(await readFile(url,'utf8')!==text)throw Error('Stale source drawing '+p);}
}
