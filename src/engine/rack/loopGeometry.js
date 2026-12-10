import { solveGc3dKernel } from '../screening/gc3d.js';

export function evaluateLoopGeometry({anchorFt,widthFt,heightFt,odIn,wallIn,modulusPsi,expansionInPer100ft,allowablePsi,corrosionIn=0,millTolerance=0,staticAnalysisMethod,installTempF,operateTempF,endRestraint='ANCHOR'}={}){
 const valid=[anchorFt,widthFt,heightFt,odIn,wallIn,modulusPsi,expansionInPer100ft,allowablePsi].every(Number.isFinite)&&anchorFt>0&&widthFt>0&&widthFt<anchorFt&&heightFt>=0&&odIn>2*wallIn&&wallIn>0&&modulusPsi>0&&allowablePsi>0;
 if(!valid||!['ANCHOR','FREE'].includes(endRestraint))return {status:'MISSING_DATA',stressPsi:null,ratio:null,warnings:['Invalid loop geometry or unavailable material properties.']};
 const x=(anchorFt-widthFt)/2;
 const points=heightFt>0?[[0,0,0],[x,0,0],[x,heightFt,0],[x+widthFt,heightFt,0],[x+widthFt,0,0],[anchorFt,0,0]]:[[0,0,0],[anchorFt,0,0]];
 const nodes=points.map((pos,i)=>({id:'N'+i,pos,type:i===0?'anchor':i===points.length-1?endRestraint.toLowerCase():'free'}));
 const segments=points.slice(1).map((_,i)=>({id:'S'+i,startNode:'N'+i,endNode:'N'+(i+1)}));
 const r=solveGc3dKernel({unit:'ft',nodes,segments,includeSIF:false,settings:{staticAnalysisMethod},params:{od_in:odIn,wt_in:wallIn,E_psi:modulusPsi,expansionInPer100ft,Sa_psi:allowablePsi,corrosionAllowance_in:corrosionIn,millTolerance_pct:millTolerance,tInstall:installTempF,tOperate:operateTempF}});
 const output=r.results??{},nodeResults=output.nodeResults??[];
 const anchorReactions=nodeResults.filter(n=>nodes.find(x=>x.id===n.nodeId)?.type==='anchor').map(n=>({nodeId:n.nodeId,reaction:Array.isArray(n.reaction)&&n.reaction.length===6&&n.reaction.every(Number.isFinite)?n.reaction:null}));
 const end=nodeResults.find(n=>n.nodeId===nodes.at(-1).id);
 const stresses=(r.results?.legResults??[]).map(l=>l.SE_psi).filter(Number.isFinite),stressPsi=stresses.length?Math.max(...stresses):null;
 return {status:r.status,methodId:r.results?.frame?.methodId??r.methodId,stressPsi,ratio:r.results?.maxRatio??null,heightFt,widthFt,geometry:heightFt===0?'STRAIGHT':'U_LOOP',anchorReactions,endDisplacementMm:end?.displacementMm?.slice(0,3)??null,centerlineLengthFt:anchorFt+2*heightFt,stressBasis:'NOMINAL_STRAIGHT_MEMBER',endRestraint,warnings:[...(r.warnings||[]),'Nominal straight-member frame screening; elbow flexibility/SIF and actual support contact not included.']};
}

export function sizeLoopGeometry(input={},options={}){
 if(options.heightFt!=null)return {...evaluateLoopGeometry({...input,heightFt:options.heightFt}),sizingMode:'USER_HEIGHT'};
 const maxHeight=options.maxHeightFt??input.anchorFt;
 if(!(maxHeight>0)||!Number.isFinite(maxHeight))return {status:'MISSING_DATA',stressPsi:null,heightFt:null,warnings:['Provide a positive maximum loop height.']};
 const run=h=>evaluateLoopGeometry({...input,heightFt:h});
 const straight=run(0);
 if(!Number.isFinite(straight.ratio))return straight;
 if(straight.ratio<=1)return {...straight,sizingMode:'STRAIGHT_SUFFICIENT',searchMaxFt:maxHeight};
 // Sample physical heights, then refine the first sampled crossing; not a global optimum guarantee.
 const samples=32;let prev=straight,best=straight;
 for(let i=1;i<=samples;i++){
   let cur=run(maxHeight*i/samples);
   if(!Number.isFinite(cur.ratio))continue;
   if(cur.ratio<best.ratio)best=cur;
   if(cur.ratio<=1){
      let lo=prev.heightFt,hi=cur.heightFt;
      for(let k=0;k<24;k++){const mid=(lo+hi)/2,c=run(mid);if(c.ratio!==null&&c.ratio<=1){hi=mid;cur=c;}else lo=mid;}
      return {...cur,sizingMode:'FIRST_SAMPLED_FEASIBLE',searchMaxFt:maxHeight};
   }
   prev=cur;
 }
 return {...best,sizingMode:'NO_FEASIBLE_HEIGHT_IN_SEARCH',searchMaxFt:maxHeight,warnings:[...best.warnings,'No feasible height found in sampled search; adjust width, height limit or engineering basis.']};
}
