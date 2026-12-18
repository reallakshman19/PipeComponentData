/** User-editable gesture thresholds, persisted with the existing Iso session. */
import { parseTypedXYZ } from '../../../src/iso3d/isoDraftingCoords.js';
import { drawingPointFromModel, modelPointFromDrawing } from '../../../src/iso3d/isoDrawingAxes.js';

const schema={
 moveSlopPx:['Drag threshold (CSS px)',2,40,6],
 holdMs:['Hold delay (ms)',150,1500,450],
 doubleTapMs:['Double tap interval (ms)',100,1000,350],
 stepMm:['Drag snap (mm)',1,10000,100],
};
export const defaultIsoGestureSettings=()=>Object.fromEntries(Object.entries(schema).map(([k,v])=>[k,v[3]]));
export function normalizeIsoGestureSettings(values={}){
 return Object.fromEntries(Object.entries(schema).map(([k,[,lo,hi,fallback]])=>[k,Number.isFinite(values[k])&&values[k]>=lo&&values[k]<=hi?values[k]:fallback]));
}
export function renderIsoGestureSettings(iso){
 const s=normalizeIsoGestureSettings(iso.gestureSettings);
 return `<div class="iso-sheet"><div class="iso-drawer-head"><strong>Settings</strong><button type="button" class="iso-mini-btn" data-iso-close-drawer aria-label="Close settings">✕</button></div>
  <div class="iso-form-grid"><label>Drawing vertical axis<select data-iso-drawing-up><option value="Z">Z up</option><option value="Y" ${iso.drawingUpAxis === 'Y' ? 'selected' : ''}>Y up</option></select></label></div>
  <div class="iso-form-grid">${Object.entries(schema).map(([k,[label,lo,hi]])=>`<label>${label}<input type="number" data-iso-gesture="${k}" min="${lo}" max="${hi}" step="1" value="${s[k]}"></label>`).join('')}</div>
  <button type="button" class="iso-apply-btn" data-iso-apply-gestures>Apply settings</button></div>`;
}
export function bindIsoGestureSettings(host,state,rerender){
 host.querySelector('[data-iso-drawing-up]')?.addEventListener('change', e => {
  const iso = state.iso3d, drawingUpAxis = e.target.value === 'Y' ? 'Y' : 'Z';
  const typed = parseTypedXYZ(iso.xyzInput);
  const xyzInput = typed ? drawingPointFromModel(modelPointFromDrawing(typed, iso.drawingUpAxis), drawingUpAxis).join(', ') : iso.xyzInput;
  state.iso3d = { ...iso, drawingUpAxis, xyzInput, dragPreview:null };
  rerender();
 });
 host.querySelector('[data-iso-apply-gestures]')?.addEventListener('click',()=>{
  const values=Object.fromEntries([...host.querySelectorAll('[data-iso-gesture]')].map(el=>[el.dataset.isoGesture,el.value.trim()?Number(el.value):NaN]));
  const invalid=Object.entries(schema).find(([k,[,lo,hi]])=>!Number.isFinite(values[k])||values[k]<lo||values[k]>hi);
  if(invalid){const [k,[label,lo,hi]]=invalid;state.iso3d={...state.iso3d,errorBanner:`${label}: enter ${lo}–${hi}.`};return rerender();}
  state.iso3d={...state.iso3d,gestureSettings:values,errorBanner:null,infoBanner:'Gesture settings updated.'};rerender();
 });
}
