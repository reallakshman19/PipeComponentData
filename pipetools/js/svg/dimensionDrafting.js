// SVG-space dimension primitives; coordinates are drawing coordinates, never physical defaults.
const green='#166534';
const n=v=>Number(v.toFixed(6));
export const svgEscape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export function draftingLine(a,b,{stroke=green,width=1.15,extra=''}={}){
 return `<line x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${stroke}" stroke-width="${width}" fill="none" vector-effect="non-scaling-stroke" ${extra}/>`;
}
function arrow(tip,dx,dy,size){
 const base={x:tip.x-dx*size,y:tip.y-dy*size},w=size*.32;
 return `<polygon points="${n(tip.x)},${n(tip.y)} ${n(base.x-dy*w)},${n(base.y+dx*w)} ${n(base.x+dy*w)},${n(base.y-dx*w)}" fill="${green}" data-dimension-arrow="true"/>`;
}
export function dimensionSegment(a,b,{arrowSize=7,outside=false,extra=''}={}){
 const len=Math.hypot(b.x-a.x,b.y-a.y);
 if(!(len>0))return '';
 const dx=(b.x-a.x)/len,dy=(b.y-a.y)/len;
 const external=outside||len<arrowSize*2.5;
 const aa=external?{x:a.x-dx*arrowSize*1.6,y:a.y-dy*arrowSize*1.6}:a;
 const bb=external?{x:b.x+dx*arrowSize*1.6,y:b.y+dy*arrowSize*1.6}:b;
 return `<g data-dimension-segment="true" ${extra}>${draftingLine(aa,bb)}${arrow(a,external?dx:-dx,external?dy:-dy,arrowSize)}${arrow(b,external?-dx:dx,external?-dy:dy,arrowSize)}</g>`;
}
export function draftingText(text,x,y,{size=15,anchor='middle',color='#172535',extra=''}={}){
 return `<text x="${n(x)}" y="${n(y)}" text-anchor="${anchor}" font-family="Arial, sans-serif" font-size="${size}" font-weight="600" fill="${color}" stroke="#fff" stroke-width="2.5" paint-order="stroke fill" stroke-linejoin="round" ${extra}>${svgEscape(text)}</text>`;
}
