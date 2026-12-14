import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { SourceTextModule } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { auditPublicData } from './pages-public-policy.mjs';
import { publishBenchmarkLibrary } from './publish-benchmark-library.mjs';
import {stampPipeToolsRelease} from './stamp-pipetools-release.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const contract = JSON.parse(readFileSync(path.join(repo, 'data/audit/pages-artifact-contract.json'), 'utf8'));
const posix = path.posix;
const local = spec => !/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(spec);
const moduleFile = p => /\.(?:js|mjs)$/i.test(p);
function files(root, dir = '') {
  return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(e => {
    const p = posix.join(dir, e.name);
    return e.isDirectory() ? files(root, p) : e.isFile() ? [p] : [];
  });
}
function copy(source, dest, rel) {
  const from = path.join(source, rel), to = path.join(dest, rel);
  mkdirSync(path.dirname(to), { recursive: true });
  cpSync(from, to, { recursive: true });
}
function copyPolicy(dest, policy) {
  if (!policy.includes('*')) return copy(repo, dest, policy);
  if (!policy.endsWith('/*.json')) throw Error('Unsupported Pages copy policy: ' + policy);
  const dir = posix.dirname(policy);
  for (const name of readdirSync(path.join(repo, dir))) {
    if (name.endsWith('.json')) copy(repo, dest, posix.join(dir, name));
  }
}
function resolveLocal(owner, spec, module = false) {
  if (!local(spec)) return null;
  if (module && !spec.startsWith('.')) throw Error(owner + ': unsupported browser module specifier ' + spec);
  if (spec.startsWith('/')) throw Error(owner + ': origin-root URL is unsafe for project Pages: ' + spec);
  const target = posix.normalize(posix.join(posix.dirname(owner), decodeURIComponent(spec.split(/[?#]/)[0])));
  if (target === '..' || target.startsWith('../')) throw Error(owner + ': dependency escapes publish root: ' + spec);
  return target;
}
function moduleSpecs(code, owner) {
  const parsed = new SourceTextModule(code, { identifier: owner });
  const staticSpecs = parsed.moduleRequests ? parsed.moduleRequests.map(r => r.specifier) : parsed.dependencySpecifiers;
  // Literal dynamic imports are copied as well; browser smoke covers computed runtime URLs.
  const dynamic = [...code.matchAll(/\bimport\s*\(\s*(['"])([^'"\r\n]+)\1\s*[,)]/g)].map(m => m[2]);
  return [...new Set([...staticSpecs, ...dynamic])];
}
function htmlSpecs(code) {
  const deps = [];
  for (const tag of code.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
    const m = tag[0].match(/\b(?:src|href)\s*=\s*(['"])(.*?)\1/i);
    if (m) deps.push({ spec: m[2], module: false });
  }
  return deps;
}
function cssSpecs(code) {
  return [...code.matchAll(/\burl\(\s*(?:(['"])(.*?)\1|([^'")\s]+))\s*\)/gi)]
    .map(m => ({ spec: m[2] ?? m[3], module: false }));
}
function catalogResources(dest, missing) {
  const refs = new Set();
  const expect = (owner, target) => {
    if (!target) return;
    refs.add(target);
    if (!existsSync(path.join(dest, target)) || !statSync(path.join(dest, target)).isFile()) missing.add(owner + ' -> ' + target);
  };
  const read = rel => {
    expect('runtime manifest', rel);
    return existsSync(path.join(dest, rel)) ? JSON.parse(readFileSync(path.join(dest, rel), 'utf8')) : null;
  };
  const dbPath = 'pipetools/data/db-index.json';
  for (const family of read(dbPath)?.families || []) {
    for (const target of family.repositoryPaths || []) expect(dbPath, target);
    for (const url of family.runtimeUrls || []) expect(dbPath, resolveLocal('pipetools/index.html', url));
  }
  const symbolPath = 'pipetools/symbols/dxf/dxf-symbol-manifest.json';
  for (const symbol of read(symbolPath)?.symbols || []) {
    expect(symbolPath, resolveLocal('pipetools/symbols/dxf/index.html', symbol.svg));
    if (!symbol.referenceOnly) expect(symbolPath, 'pipetools/symbols/dxf/slots/' + symbol.sourceCode + '.json');
  }
  return refs.size;
}
export function auditPages(dest, { complete = false } = {}) {
  const initial = files(dest);
  // Scan shipped browser JS, not repository-only Node tooling copied with legacy folders.
  const queue = initial.filter(p => p.endsWith('.js') || /\.(html|css)$/i.test(p));
  const seen = new Set(), missing = new Set(), copied = new Set();
  let edges = 0;
  for (let i = 0; i < queue.length; i++) {
    const owner = queue[i];
    if (seen.has(owner)) continue;
    seen.add(owner);
    const code = readFileSync(path.join(dest, owner), 'utf8');
    let deps = [];
    if (moduleFile(owner)) deps = moduleSpecs(code, owner).map(spec => ({ spec, module: true }));
    else if (owner.endsWith('.html')) {
      deps = htmlSpecs(code);
      for (const m of code.matchAll(/<script\b[^>]*\btype\s*=\s*(['"])module\1[^>]*>([\s\S]*?)<\/script>/gi)) {
        deps.push(...moduleSpecs(m[2], owner).map(spec => ({ spec, module: true })));
      }
    } else if (owner.endsWith('.css')) deps = cssSpecs(code);
    for (const dep of deps) {
      const target = resolveLocal(owner, dep.spec, dep.module);
      if (!target) continue;
      edges++;
      const targetFile = path.join(dest, target);
      if (!existsSync(targetFile) && complete && target.startsWith('src/') && /\.(?:js|mjs|json)$/i.test(target)
        && existsSync(path.join(repo, target)) && statSync(path.join(repo, target)).isFile()) {
        copy(repo, dest, target);
        copied.add(target);
      }
      if (!existsSync(targetFile) || !statSync(targetFile).isFile()) {
        missing.add(owner + ' -> ' + target);
        continue;
      }
      if (moduleFile(target) || /\.(html|css)$/i.test(target)) queue.push(target);
    }
  }
  for (const rel of contract.requiredPublishedArtifacts) {
    if (!existsSync(path.join(dest, rel))) missing.add('required artifact -> ' + rel);
  }
  for (const rel of contract.forbiddenPublishedPaths) {
    if (existsSync(path.join(dest, rel))) missing.add('Raw source database tree must not be published: ' + rel);
  }
  const catalogAssets = catalogResources(dest, missing);
  const publicArtifacts = auditPublicData(repo, dest, contract, missing);
  if (missing.size) throw Error('Pages artifact audit:\n' + [...missing].sort().join('\n'));
  return { files: files(dest).length, scanned: seen.size, edges, catalogAssets, publicArtifacts, copied: [...copied].sort() };
}
export function buildPages(dest) {
  const resolved = path.resolve(dest);
  if (resolved === path.resolve(repo) || path.resolve(repo).startsWith(resolved + path.sep)) throw Error('Unsafe Pages output directory');
  rmSync(resolved, { recursive: true, force: true });
  mkdirSync(resolved, { recursive: true });
  for (const policy of contract.requiredCopyPolicies) copyPolicy(resolved, policy);
  publishBenchmarkLibrary(resolved);
  writeFileSync(path.join(resolved, '.nojekyll'), '');
  writeFileSync(path.join(resolved, 'index.html'), '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" type="image/svg+xml" href="./favicon.svg"><title>PipeTools</title><script>const target=new URL("./pipetools/",location.href);target.search=location.search;target.hash=location.hash;location.replace(target.href);</script><noscript><meta http-equiv="refresh" content="0; url=./pipetools/"></noscript></head><body><noscript><a href="./pipetools/">Open PipeTools</a></noscript></body></html>\n');
  const audit=auditPages(resolved, { complete: true });
  const release=stampPipeToolsRelease(resolved,{moduleSpecs,resolveLocal});
  return {...audit,release};
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), verify = args[0] === '--verify';
  const dest = path.resolve(args[verify ? 1 : 0] || contract.publishRoot);
  console.log(JSON.stringify(verify ? auditPages(dest) : buildPages(dest), null, 2));
}
