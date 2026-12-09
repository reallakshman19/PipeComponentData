import { readFile, writeFile } from 'node:fs/promises';
import { convertSourceDrawing } from './source-line-converter.mjs';
const specs=JSON.parse(await readFile(new URL('./bw-source-drawing-specs.json',import.meta.url),'utf8'));
for(const spec of specs){
  const source=await readFile(new URL('../../../docs/Pipedata/Database/Ftbw/'+spec.source+'.dxf',import.meta.url),'utf8');
  const result=convertSourceDrawing(source,spec);
  for(const [path,text] of [['symbols/'+spec.code+'.svg',result.svg],['slots/'+spec.code+'.json',JSON.stringify(result.binding,null,2)+'\n']]){
    const url=new URL(path,import.meta.url);
    if(process.argv.includes('--write')) await writeFile(url,text);
    else if(await readFile(url,'utf8')!==text) throw Error('Stale generated original drawing '+path);
  }
}
