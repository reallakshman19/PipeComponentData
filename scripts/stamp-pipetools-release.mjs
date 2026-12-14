// Build-scoped browser module identities. A versioned entry alone does not refresh
// relative imports; the document import map covers the transitive runtime graph.
// The checked-in application and engineering data remain untouched.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import path from 'node:path';
const posix=path.posix;
function files(root,dir){
 return readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(e=>{
  const p=posix.join(dir,e.name);return e.isDirectory()?files(root,p):e.isFile()?[p]:[];
 });
}
const local=s=>! /^(?:[a-z][a-z\d+.-]*:|\/\/|\/|#)/i.test(s);
function relativeToApp(rel){const p=posix.relative('pipetools',rel);return p.startsWith('.')?p:'./'+p;}
export function stampPipeToolsRelease(root,{moduleSpecs,resolveLocal}){
 const htmlFile=path.join(root,'pipetools/index.html');
 const html=readFileSync(htmlFile,'utf8');
 const runtime=files(root,'pipetools').concat(files(root,'src')).filter(p=>/\.(?:js|mjs|css|html)$/i.test(p)).sort();
 const hash=createHash('sha256');
 for(const rel of runtime)hash.update(rel+'\0').update(readFileSync(path.join(root,rel))).update('\0');
 const revision=hash.digest('hex');
 const modules=runtime.filter(p=>/\.(?:js|mjs)$/i.test(p));
 const moduleSet=new Set(modules),imports={};
 const versioned=spec=>{const u=new URL(spec,'https://release.invalid/pipetools/index.html');u.searchParams.delete('v');u.searchParams.set('rev',revision);return relativeToApp(u.pathname.slice(1))+u.search+u.hash;};
 for(const rel of modules){
  const key=relativeToApp(rel);imports[key]=versioned(key);
 }
 // Preserve existing explicit query aliases on static and literal dynamic imports.
 for(const rel of modules){
  for(const spec of moduleSpecs(readFileSync(path.join(root,rel),'utf8'),rel)){
   if(!local(spec)||!spec.startsWith('.')||!/[?#]/.test(spec))continue;
   const target=resolveLocal(rel,spec,true);
   if(!moduleSet.has(target))continue;
   const suffix=spec.slice(spec.search(/[?#]/));
   const alias=relativeToApp(target)+suffix;
   imports[alias]=versioned(alias);
  }
 }
 const stamped=html.replace(/<(?:script|link)\b[^>]*>/gi,tag=>{
  if(!/\btype\s*=\s*['"]module['"]|\brel\s*=\s*['"]stylesheet['"]/i.test(tag))return tag;
  return tag.replace(/\b(src|href)\s*=\s*(['"])([^'"]+)\2/i,(all,key,quote,spec)=>local(spec)?key+'='+quote+versioned(spec)+quote:all);
 });
 const map='<script type="importmap" data-runtime-import-map>'+JSON.stringify({imports}).replace(/</g,'\\u003c')+'</script>';
 const banner='<meta name="pipetools-build" content="'+revision+'">';
 // Place before all module scripts. A visible, copyable identifier makes stale tabs diagnosable.
 const output=stamped.replace('</head>',banner+'\n'+map+'\n</head>').replace('<div data-drawing-profile-host></div>','<div data-drawing-profile-host></div><small data-runtime-build title="'+revision+'">Build '+revision.slice(0,12)+'</small>');
 writeFileSync(htmlFile,output);
 writeFileSync(path.join(root,'pipetools/build-info.json'),JSON.stringify({revision,sourceCommit:/^[a-f0-9]{40}$/.test(process.env.GITHUB_SHA??'')?process.env.GITHUB_SHA:null,modules:modules.length},null,2)+'\n');
 return {revision,modules:modules.length};
}
