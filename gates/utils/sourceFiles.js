import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function listJsFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await listJsFiles(path));
    if (entry.isFile() && path.endsWith('.js')) files.push(path);
  }
  return files.sort();
}

export async function readSourceFile(path) {
  return readFile(path, 'utf8');
}

const FORBIDDEN_GLOBALS = ['document.', 'window.', 'DOMParser', 'localStorage'];
// Match actual static/dynamic module specifiers, not ordinary English prose.
export function forbiddenDependencies(source) {
  const hits=FORBIDDEN_GLOBALS.filter(token=>source.includes(token));
  const pattern=/(?:\b(?:import|export)\s+(?:[\s\S]*?\bfrom\s*)?|\b(?:import|require)\s*\(\s*)['"](three|zustand|react|react-dom)(?:\/[^'"]*)?['"]/g;
  for(const match of source.matchAll(pattern))hits.push(match[1]);
  return [...new Set(hits)];
}
