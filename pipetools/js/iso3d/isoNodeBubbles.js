const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const icons={
  pipe:'M5 7h7m-7 10h7M5 7c-4 0-4 10 0 10s4-10 0-10Zm7 0c3 0 4 4 3 7m4 1v6m-3-3h6',
  support:'M3 7h18M12 19V8m-4 4 4-4 4 4M7 19h10',
  rigids:'M2 12h4m12 0h4M6 7h12v10H6zM10 9v6m4-6v6',
  FLANGE:'M3 12h5m8 0h5M8 5h3v14H8zm5 0h3v14h-3z',
  VALVE:'M3 7l18 10V7L3 17zm9 5V4m-4 0h8',
  RIGID:'M2 12h4m12 0h4M6 6h12v12H6zm6 3v6m-3-3h6',
};
const icon=key=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[key]+'"/></svg>';
const rigids=[['FLANGE','Flange'],['VALVE','Valve'],['RIGID','Custom rigid']];
const labels={pipe:'Draw pipe',support:'Support',rigids:'Rigids'};
export const isoBubbleOrigin=iso=>iso.editMode && !iso.bubbleHandleHidden && !iso.gestureDraft && !iso.placementDraft && !iso.gestureContext &&
  !iso.gestureReadout && (!iso.drawToolArmed || iso.drawType==='PIPE') ? iso.extendNodeId ?? iso.doc.selectedNodeId : null;

const insideAnchor=(view,p)=>p.x>=0 && p.y>=0 && p.x<=view.width && p.y<=view.height;

export function planIsoBubbleLayout(view,anchor,obstacles) {
  const inside=({x,y})=>x>=27 && x<=view.width-27 && y>=28 && y<=view.height-29;
  const candidates=[[1,-1],[-1,-1],[1,1],[-1,1]].map(([sx,sy])=>[
    {x:anchor.x+38*sx,y:anchor.y+36*sy},
    {x:anchor.x+94*sx,y:anchor.y+30*sy},
    {x:anchor.x+40*sx,y:anchor.y+92*sy},
  ]);
  const free=insideAnchor(view,anchor) && candidates.find(points=>points.every(p=>inside(p)&&obstacles.every(other=>distance(p,other)>28)));
  if (free) return {points:free,docked:false};
  return {points:[-54,0,54].map(dx=>({x:view.width/2+dx,y:view.height-27})),docked:true};
}

export function renderIsoNodeBubbles(host,iso,nodeProj,segs,view) {
  const layer=host.querySelector('[data-iso-node-bubbles]');
  if (!layer) return '';
  const nodeId=isoBubbleOrigin(iso), anchor=nodeProj.get(nodeId);
  const menu=host._isoBubbleMenu;
  const current=menu?.nodeId===nodeId && menu?.segments===iso.doc.segments && menu?.nodes===iso.doc.nodes ? menu : null;
  if (!current) host._isoBubbleMenu=null;
  if (!anchor) {
    layer.hidden=true;
    return '';
  }
  layer.hidden=false;
  const others=[...nodeProj].filter(([id])=>id!==nodeId).map(([,p])=>p);
  for (const item of segs) if (item.a && item.b) {
    others.push(...[.25,.5,.75].map(t=>({x:item.a.x+(item.b.x-item.a.x)*t,y:item.a.y+(item.b.y-item.a.y)*t})));
  }
  const {points,docked}=planIsoBubbleLayout(view,anchor,others);
  const key=[nodeId,Boolean(current),current?.type,current?.spans?.map(s=>s.id).join(',')].join('|');
  if (layer._isoBubbleKey!==key) {
    layer.innerHTML=Object.keys(labels).map(type=>
      '<button type="button" class="iso-node-bubble iso-bubble-'+type+'" data-iso-bubble="'+type+
      '" aria-label="'+labels[type]+' at '+esc(nodeId)+'" title="'+labels[type]+' at '+esc(nodeId)+'"'+
      (type==='pipe'?' data-iso-hit="extend" data-iso-hit-id="'+esc(nodeId)+'"':
        type==='rigids'?' aria-expanded="'+Boolean(current)+'" aria-controls="iso-rigid-choices"':'')+'>'+
      icon(type)+'</button>').join('')+
      (current?'<div class="iso-bubble-choices'+(current.spans?'':' iso-rigid-icons')+'" id="iso-rigid-choices" role="group" aria-label="'+(current.spans?'Choose connected pipe':'Rigid components')+'">'+
        (current.spans?current.spans.map(s=>'<button type="button" class="iso-mini-btn" data-iso-bubble-span="'+esc(s.id)+'">'+esc(s.id+' · '+s.startNodeId+'–'+s.endNodeId)+'</button>').join('') ||
        '<span>Choose a node at a straight pipe.</span>':
        rigids.map(([id,label])=>'<button type="button" class="iso-node-bubble iso-bubble-rigids" data-iso-bubble-type="'+id+
          '" aria-label="'+label+'" title="'+label+'">'+icon(id)+'</button>').join(''))+'</div>':'');
    layer._isoBubbleKey=key;
  }
  layer.dataset.docked=String(docked);
  layer.querySelectorAll('[data-iso-bubble]').forEach((button,index)=>{
    Object.assign(button.style,{left:points[index].x+'px',top:points[index].y+'px'});
  });
  const choices=layer.querySelector('.iso-bubble-choices');
  if (choices) {
    const width=Math.min(view.width-12,current.spans?264:170);
    choices.style.width=width+'px';
    const height=choices.offsetHeight, green=points[2];
    const centered=clamp(green.x-width/2,6,view.width-width-6);
    const above={x:centered,y:green.y-height-28}, below={x:centered,y:green.y+28};
    const sideY=clamp(green.y-height/2,6,view.height-height-6);
    const options=[green.y<anchor.y?above:below,green.y<anchor.y?below:above,
      {x:green.x+28,y:sideY},{x:green.x-width-28,y:sideY}];
    const avoids=(box,p,gap)=>p.x<box.x-gap || p.x>box.x+width+gap || p.y<box.y-gap || p.y>box.y+height+gap;
    const free=options.find(box=>box.x>=6 && box.y>=6 && box.x+width<=view.width-6 && box.y+height<=view.height-6 &&
      points.every(p=>avoids(box,p,24)) && avoids(box,anchor,12));
    const fallback=green.y>view.height/2?above:below;
    choices.style.left=(free?.x ?? centered)+'px';
    choices.style.top=(free?.y ?? clamp(fallback.y,6,view.height-height-6))+'px';
  }
  return docked?'':'<path class="iso-bubble-leaders" pointer-events="none" d="'+points.map(p=>'M'+anchor.x+' '+anchor.y+'L'+p.x+' '+p.y).join(' ')+'"/>';
}
