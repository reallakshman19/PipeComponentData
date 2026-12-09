// Shared read-only whole-rack stress projection; selection changes source line.
import {physicalPath} from '../network3d/physicalPath.js';
import {verifyEquilibrium} from '../../../src/validation/index.js';
import {escapeSvgText,isUnsafeSvg,svgEl} from '../svg/safe.js';
const ISO_COS=.866,ISO_SIN=.5;
const proj=(x,y,z)=>[(x-y)*ISO_COS,(x+y)*ISO_SIN*.52-z*.85];
export function renderRackScene(sd,structRes,id='sd-structural-svg'){
  const r = structRes?.results || {};
  const geoms = r.geometries || {};
  const frames = r.frameResults || {};
  const selId = sd.selectedLineId;
  const pts2d = [];

  const paths=new Map();
  for (const [lineId,model] of Object.entries(geoms)) {
    const nodes=new Map((model.nodes??[]).filter(n=>[n.x,n.y,n.z].every(Number.isFinite)).map(n=>[n.id,n]));
    for(const n of nodes.values())pts2d.push(proj(n.x,n.y,n.z));
    for(const s of model.segments??[]){const a=nodes.get(s.startNodeId),b=nodes.get(s.endNodeId);if(!a||!b)continue;const path=physicalPath(s,a,b).map(v=>proj(...v));paths.set(JSON.stringify([lineId,s.id]),path);for(const p of path)pts2d.push(p);}
  }
  if (!pts2d.length) return '<div class="sd-empty-canvas">No valid 3D bay geometry to solve.</div>';

  const [minX,maxX,minY,maxY]=pts2d.reduce(([lo,hi,down,up],[x,y])=>[Math.min(lo,x),Math.max(hi,x),Math.min(down,y),Math.max(up,y)],[Infinity,-Infinity,Infinity,-Infinity]);
  const spanX = Math.max(2000, maxX - minX);
  const spanY = Math.max(2000, maxY - minY);
  const padX = spanX * 0.12;
  const padY = spanY * 0.18;
  const vb = `${minX - padX} ${minY - padY} ${spanX + padX * 2} ${spanY + padY * 2}`;
  const u = Math.max(80, spanX * 0.014);

  const stressAllow = Number(sd.globalSettings?.allowableStressPsi) * 0.00689476;
  const segParts = [];
  const nodeParts = [];

  for (const [lineId, model] of Object.entries(geoms)) {
    const fRes = frames[lineId];
    const elRes = fRes?.results?.elementResults || fRes?.results?.memberResults || {};
    const nodeMap = new Map((model.nodes || []).map((n) => [n.id, n]));
    const isSel = lineId === selId;
    const eq = verifyEquilibrium({ globalEquilibrium: fRes?.results?.globalEquilibrium, freeResidualMax: fRes?.results?.freeResidualMax, totalLoadScale: fRes?.loadScale });
    for (const seg of (model.segments || [])) {
      const a = nodeMap.get(seg.startNodeId);
      const b = nodeMap.get(seg.endNodeId);
      const path=paths.get(JSON.stringify([lineId,seg.id]));if(!a||!b||!path)continue;
      const st=elRes[seg.id]?.nominalMaxEquivalentStressMPa??elRes[seg.id]?.sampledNominalVMMPa??null;
      const ratio=Number.isFinite(st)&&stressAllow>0&&fRes?.results?.thermalLoadBasis!=='MECHANICAL_ONLY_MISSING_THERMAL'?st/stressAllow:null;
      const color = ratio===null?'#64748b':ratio >= 1 ? '#ef4444' : ratio >= 0.75 ? '#f59e0b' : isSel ? '#38bdf8' : '#10b981';
      segParts.push(`<g data-struct-line="${escapeSvgText(lineId)}" style="cursor:pointer"><title>${escapeSvgText(`${lineId} ${seg.id} | Nominal VM Stress: ${st===null?'unavailable':st.toFixed(1)+' MPa'+(ratio===null?' (utilization unavailable)':' ('+(ratio*100).toFixed(0)+'%)')} | Eq OK: ${eq.passed}`)}</title>${svgEl('polyline', { points:path.map(v=>v.join(',')).join(' '), fill:'none', stroke: color, 'stroke-width': isSel ? 3.2 : 2, 'vector-effect': 'non-scaling-stroke' })}</g>`);
    }
    for (const n of (model.nodes || [])) {
      if (n.restraint === 'FREE'||![n.x,n.y,n.z].every(Number.isFinite)) continue;
      const [nx, ny] = proj(n.x, n.y, n.z);
      const fill = n.restraint === 'ANCHOR' ? '#ef4444' : '#f59e0b';
      nodeParts.push(svgEl('circle', { cx: nx, cy: ny, r: u * 0.25, fill, stroke: '#020617', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }));
    }
  }

  const svg = `<svg id="${escapeSvgText(id)}" class="sd-section-svg" viewBox="${vb}" role="img" aria-label="3D Structural Frame Stress Map">${segParts.join('')}${nodeParts.join('')}</svg>`;
  return isUnsafeSvg(svg)?'<div class="sd-empty-canvas">Unsafe SVG blocked.</div>':svg;

}
export function bindRackScene(root,dispatch){root.querySelectorAll('[data-struct-line]').forEach(el=>el.addEventListener('click',()=>dispatch({type:'SELECT_LINE',id:el.dataset.structLine})));}
