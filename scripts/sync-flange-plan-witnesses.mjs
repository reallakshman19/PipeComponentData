import {readFileSync,writeFileSync} from 'node:fs';
import {geometryWitnesses,flangePlanSources} from '../src/db/flangePlanWitnesses.js';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root),'utf8');
const p='pipetools/data/flange-plan-witnesses.json',value=JSON.stringify(geometryWitnesses(flangePlanSources,read))+'\n';if(process.argv.includes('--write'))writeFileSync(new URL(p,root),value);else if(read(p)!==value)throw Error('Regenerate '+p);
