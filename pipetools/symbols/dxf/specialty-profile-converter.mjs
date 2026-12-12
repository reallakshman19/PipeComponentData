export function convertSpecialtyProfile(text,source){
 const lines=text.split(/\r?\n/),entities=[];let section="",e=null;
 function flush(){if(!e||section!=="ENTITIES"||e["67"]==="1"||!["LINE","ARC","CIRCLE"].includes(e.type)||![4,7].includes(Number(e["62"])))return;entities.push(e);}
 for(let i=0;i+1<lines.length;i+=2){const k=lines[i].trim(),v=lines[i+1].trim();if(k==="0"){flush();if(v==="SECTION")section=lines[i+3]?.trim();e={type:v};}else if(e)e[k]=v;}flush();
 const xs=[],ys=[],n=x=>Number(x.toFixed(6)),pt=(x,y)=>{if(!Number.isFinite(x)||!Number.isFinite(y))throw Error("Invalid source coordinate "+source);xs.push(x);ys.push(-y);return [n(x),n(-y)]};
 let count={LINE:0,ARC:0,CIRCLE:0};
 const markup=entities.map(e=>{const color=Number(e["62"]),attrs=`stroke="${color===7?"#172535":"#8baab8"}" stroke-width="${color===7?1.25:.65}" vector-effect="non-scaling-stroke" fill="none" data-source-entity="${e["5"]??""}"`;
  count[e.type]++;const x=Number(e["10"]),y=Number(e["20"]);
  if(e.type==="LINE"){const a=pt(x,y),b=pt(Number(e["11"]),Number(e["21"]));return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" ${attrs}/>`;}
  const rad=Number(e["40"]);if(!(rad>0))throw Error("Invalid source radius "+source);
  if(e.type==="CIRCLE"){pt(x-rad,y-rad);pt(x+rad,y+rad);return `<circle cx="${n(x)}" cy="${n(-y)}" r="${n(rad)}" ${attrs}/>`;}
  const start=Number(e["50"]),end=Number(e["51"]),sweep=((end-start)%360+360)%360;
  if(!Number.isFinite(sweep)||sweep===0)throw Error("Unsupported source arc "+source);
  const at=ang=>pt(x+rad*Math.cos(ang*Math.PI/180),y+rad*Math.sin(ang*Math.PI/180));
  const a=at(start),b=at(start+sweep);for(const c of [0,90,180,270])if(((c-start)%360+360)%360<=sweep)at(c);
  return `<path d="M${a.join(" ")} A${n(rad)} ${n(rad)} 0 ${sweep>180?1:0} 0 ${b.join(" ")}" ${attrs}/>`;
 });
 if(!markup.length)throw Error("No original body geometry "+source);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys),w=maxX-minX,h=maxY-minY,pad=Math.max(w,h)*.06;
 const safe=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
 return {svg:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[minX-pad,minY-pad,w+2*pad,h+2*pad].map(n).join(" ")}" preserveAspectRatio="xMidYMid meet" data-original-dxf="${safe(source.split("/").at(-1))}" role="img"><title>${safe(source)} — original reference, NTS</title><g data-source-body="true">${markup.join("")}</g></svg>\n`,count};
}
