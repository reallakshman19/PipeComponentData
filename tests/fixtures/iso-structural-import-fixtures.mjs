import fs from 'node:fs';
import { parseIsoUxmlGraph, serializeIsoUxmlGraph } from '../../src/iso3d/isoUxmlCodec.js';
export const rich = fs.readFileSync(new URL('./iso-structural-import/structure-rich-v1.uxml',import.meta.url),'utf8');
export const native = fs.readFileSync(new URL('./iso-structural-import/structure-native-v21.uxml',import.meta.url),'utf8');
export const wt01 = fs.readFileSync(new URL('../../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8');
export function mixedUxml() {
  const g=parseIsoUxmlGraph(wt01), s=parseIsoUxmlGraph(rich), c=s.components[0];
  g.components.push(c);
  for (const group of ['anchors','ports','segments']) g[group].push(...s[group].filter(x=>x.componentId===c.id));
  return serializeIsoUxmlGraph(g);
}