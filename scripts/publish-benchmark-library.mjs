import {mkdirSync,writeFileSync,existsSync,copyFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {families,familyCases} from '../src/validation/professionalLibraryCases.js';
const repo=fileURLToPath(new URL('../',import.meta.url));
const root='pipetools/data/validation/',rel='professional/';
// Publish only the pure fixture modules used by this library, not test runners,
// raw database files, CI credentials or agent documents.
export const fixtureNames=['static-engineering-benchmarks','eb13-signed-pressure','eb14-nozzle-reference','eb15-friction-history-reference','eb15-vector-reference','eb16-multisupport-project','eb16-multisupport-reference','eb17-coupled-project','eb17-coupled-reference','eb17-raw-inputs','eb18-bend-project','eb18-bend-reference','eb19-curved-project','eb19-curved-reference','eb20-multicontact-project','eb20-multicontact-reference','eb20-difficult-cases','eb20-branch-paths','eb20-reversal-paths'];
export function publishBenchmarkLibrary(dest){
 const put=(name,data)=>{const file=path.join(dest,root,name);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,JSON.stringify(data,null,2));return name;};
 const copy=(src,to)=>{const target=path.join(dest,to);mkdirSync(path.dirname(target),{recursive:true});if(path.resolve(src)!==path.resolve(target))copyFileSync(src,target);};
 for(const name of fixtureNames){const p='tests/fixtures/'+name+'.mjs';copy(path.join(repo,p),p);}
 const files=path.join(repo,'docs/pipetools/benchmarks');
 const archiveNames=existsSync(files)?readdirSync(files):[];
 const entries=families.map(([id,title])=>{
  const seen=new Set(),cases=familyCases(id).map(c=>{
   if(seen.has(c.id))throw Error('Duplicate benchmark '+id+'/'+c.id);seen.add(c.id);
   const stem=rel+id+'/'+c.id;
   return {id:c.id,title:c.title,project:c.project?put(stem+'.project.json',c.project()):null,reference:put(stem+'.reference.json',c.reference()),live:!!c.run};
  });
  const referenceName=archiveNames.find(n=>n===id+'-reference-evidence.json'||n===id+'-reference-audit.json');
  let reference=null;if(referenceName){reference=rel+referenceName;copy(path.join(files,referenceName),root+reference);}
  const report=rel+'evidence/'+id+'.pdf',packaged=existsSync(path.join(dest,root,report)),zip=rel+'evidence/'+id+'.zip',archive=existsSync(path.join(dest,root,zip))?zip:null;
  return {id,title,count:cases.length,file:put(rel+id+'.json',{id,cases}),reference,report:packaged?report:null,archive,scope:'Reference configuration and independent analytical comparison. Open native project where supported; no change to active project for live comparisons.',evidenceNote:packaged||archive?'Archived paired hand calculation and actual UI evidence; not a fresh browser replay.':'Independent references and live kernel comparison available. Paired historical PDF is not packaged in this deployment.'};
 });
 return put(rel+'index.json',{schema:'pipetools-professional-benchmarks/v1',families:entries});
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(publishBenchmarkLibrary(path.resolve(process.argv[2]??repo)));
