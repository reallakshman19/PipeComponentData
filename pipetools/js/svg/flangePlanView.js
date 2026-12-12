import {draftingLine,dimensionSegment,draftingText,svgEscape} from './dimensionDrafting.js';
const positive=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
let witnessPromise;
export async function loadFlangePlan(row){
 if(row?.componentType!=='FLANGE'||row.sourceSeries||!row.source||!Number.isInteger(row.sourceRow))return null;
 try{
  witnessPromise??=fetch(new URL('../../data/flange-plan-witnesses.json',import.meta.url)).then(r=>{if(!r.ok)throw Error('Flange source witness '+r.status);return r.json();}).catch(e=>{witnessPromise=null;throw e;});
  return flangePlanModel(row,(await witnessPromise).entries[row.source+'#'+row.sourceRow]);
 }catch{return null;}
}
export function flangePlanModel(row,w){
 if(!w||w.source!==row.source||w.sourceRow!==row.sourceRow||w.nps!==row.nps||w.odMm!==row.flangeOdMm||w.pcdMm!==row.pcdMm||w.boltCount!==row.boltCount)return null;
 const {odMm:od,pcdMm:pcd,holeDiaMm:hole,boltCount:count}=w;
 if(![od,pcd,hole].every(positive)||!Number.isInteger(count)||count<2||count>200||pcd+hole>=od||pcd*Math.sin(Math.PI/count)<=hole)return null;
 // Angular datum absent in sources. Explicitly show an illustrative zero clocking; distances are source-backed.
 const centers=Array.from({length:count},(_,i)=>({x:pcd/2*Math.cos(i*2*Math.PI/count),y:pcd/2*Math.sin(i*2*Math.PI/count)}));
 const bore=row.subtype==='SO'&&positive(row.soBoreMm)&&row.soBoreMm<pcd-hole?row.soBoreMm:null;
 const raisedFace=row.facing==='RF'&&positive(row.rfDiaMm)&&row.rfDiaMm<pcd-hole&&(!bore||row.rfDiaMm>bore)?row.rfDiaMm:null;
 const thickness=row.subtype==='BLIND'&&positive(row.blindThicknessMm)?row.blindThicknessMm:null;
 return {...w,centers,bore,raisedFace,thickness,subtype:row.subtype};
}
const label=(text,x,y,path)=>draftingText(text,x,y,{size:15,anchor:'start',extra:'data-pipetools-source-backed="true" data-pipetools-fact-path="'+svgEscape(path)+'" data-section-fact="'+svgEscape(path)+'"'});
const fmt=v=>String(Number(v.toFixed(6)));
export function renderFlangePlan(m){
 const cx=151,cy=153,s=104/(m.odMm/2),r=104,p=m.pcdMm*s/2,h=m.holeDiaMm*s/2,pt=(x,y)=>({x,y});
 const circle=(x,y,r,extra='')=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="none" stroke="#182b3a" stroke-width="1.5" vector-effect="non-scaling-stroke" '+extra+'/>';
 let out=circle(cx,cy,r,'data-flange-od="true"')+circle(cx,cy,p,'data-flange-pcd="true" stroke-dasharray="5 4"');
 for(const [i,c] of m.centers.entries())out+=circle(cx+c.x*s,cy+c.y*s,h,'data-flange-hole="'+i+'"');
 if(m.bore)out+=circle(cx,cy,m.bore*s/2,'data-flange-bore="true"');
 if(m.raisedFace)out+=circle(cx,cy,m.raisedFace*s/2,'data-flange-rf="true"');
 out+=draftingLine(pt(cx-r,cy),pt(cx-r,26))+draftingLine(pt(cx+r,cy),pt(cx+r,26))+dimensionSegment(pt(cx-r,30),pt(cx+r,30));
 out+=label('OD Ø '+fmt(m.odMm)+' mm',67,20,'flangeOdMm');
 // Separate callout lanes keep engineering values clear of the circular body. The datum is illustrative.
 for(const [y,text,path] of [[62,'PCD Ø '+fmt(m.pcdMm)+' mm','pcdMm'],[100,m.boltCount+' × Ø '+fmt(m.holeDiaMm)+' mm','sourceBoltHoleDiaMm'],...(m.bore?[[138,'Bore Ø '+fmt(m.bore)+' mm','soBoreMm']]:[]),...(m.raisedFace?[[176,'RF Ø '+fmt(m.raisedFace)+' mm','rfDiaMm']]:[])]){
  const start=path==='pcdMm'?pt(cx+p*Math.cos(-Math.PI/4),cy+p*Math.sin(-Math.PI/4)):path==='sourceBoltHoleDiaMm'?pt(cx+p+h,cy):path==='rfDiaMm'?pt(cx+m.raisedFace*s/2*Math.cos(Math.PI/4),cy+m.raisedFace*s/2*Math.sin(Math.PI/4)):pt(cx+m.bore*s/2,cy);
  out+=draftingLine(start,pt(272,start.y))+draftingLine(pt(272,start.y),pt(286,y+5))+draftingLine(pt(286,y+5),pt(396,y+5))+label(text,290,y,path);
 }
 if(m.thickness){const y=293,t=m.thickness*s;out+='<rect x="'+(cx-r)+'" y="'+y+'" width="'+(2*r)+'" height="'+t+'" stroke="#182b3a" fill="none" data-blind-envelope="true"/>'+label('Blind thickness '+fmt(m.thickness)+' mm',290,y+15,'blindThicknessMm');}
 const height=Math.max(335,m.thickness?315+m.thickness*s:335);
 out+=draftingText('Bolt clocking illustrative; bore/face geometry only where established.',15,height-10,{size:10,anchor:'start'});
 return {markup:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 490 '+height+'" data-dxf-symbol-svg="true" data-flange-plan="true" data-source-hole-cell="'+svgEscape(m.holeCell)+'"><title>Source-dimensioned flange bolt layout; not a fabrication drawing</title><g data-source-body="true">'+out+'</g></svg>',slotPopulation:{sourceCode:'FLANGE_PLAN',slots:[],suppressedOverlayLabels:[]}};
}
