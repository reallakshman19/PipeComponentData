// Native mass slots are source mappings, not dimension annotations. The selected identity
// header owns active mass; all source weights remain available in the specification dock.
import {weightFacts} from '../dimensionDisplay.js';
export function removeNativeWeightAnnotations(svg,row,population){
 const paths=new Set(weightFacts(row).map(f=>f.path));
 const slots=(population?.slots??[]).filter(s=>s.status==='populated'&&paths.has(s.factPath));
 if(!slots.length)return 0;
 const keys=new Set(slots.map(s=>s.slot));
 let removed=0;
 for(const n of svg.querySelectorAll('text,tspan')){
  const path=n.getAttribute('data-pipetools-fact-path');
  const labelFor=n.getAttribute('data-pipetools-native-static-label-for');
  if(paths.has(path)||keys.has(labelFor)){n.remove();removed++;}
 }
 for(const slot of slots)slot.presentation='identity';
 return removed;
}
