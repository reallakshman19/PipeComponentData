import {splitCsvLine as split} from '../sourceParsers/csvCells.js';
export const flangePlanSources=["docs/Pipedata/Database/Flan/Flg150.csv","docs/Pipedata/Database/Flan/Flg300.csv","docs/Pipedata/Database/Flan/Flg400.csv","docs/Pipedata/Database/Flan/Flg600.csv","docs/Pipedata/Database/Flan/Flg900.csv","docs/Pipedata/Database/Flan/Flg1500.csv","docs/Pipedata/Database/Flan/Flg2500.csv","docs/Pipedata/Database/Flap/FlgAp150.csv","docs/Pipedata/Database/Flaa/FLA150.csv","docs/Pipedata/Database/Flaa/FLA300.csv","docs/Pipedata/Database/Flaa/FLA400.csv","docs/Pipedata/Database/Flaa/FLA600.csv","docs/Pipedata/Database/Flaa/FLA900.csv","docs/Pipedata/Database/Flap/FlgAp300.csv","docs/Pipedata/Database/Flap/FlgAp400.csv","docs/Pipedata/Database/Flap/FlgAp600.csv","docs/Pipedata/Database/Flap/FlgAp900.csv"];
function inch(s){let m=/^(\d+)\+(\d+)\/(\d+)$/.exec(s.trim());if(m&&Number(m[3])>0)return (Number(m[1])+Number(m[2])/Number(m[3]))*25.4;return null}
export function geometryWitnesses(sources,read){const entries={},rejects={};const fail=k=>rejects[k]=(rejects[k]??0)+1;
 for(const source of sources){const csv=read(source).replace(/^\uFEFF/,"").split(/\r?\n/).map(split),h=csv[1];const find=names=>h.findIndex(v=>names.includes(v.trim().toLowerCase()));
 const od=find(["od"]),pcd=find(["pcd"]),count=find(["no of bolts","no bolts"]),hole=find(["hole size","bolt hole dia"]);
 if([od,pcd,count,hole].some(i=>i<0))throw Error("Unrecognized source headings "+source);
 for(let i=2;i<csv.length;i++){const c=csv[i];if(!c[0]?.trim())continue;
 const O=Number(c[od]),P=Number(c[pcd]),n=Number(c[count]),d=inch(c[hole]??"");
 if(!(O>0&&P>0&&d>0&&Number.isInteger(n)&&n>=2&&n<=200)){fail("unavailable");continue}
 if(!(P+d<O&&P*Math.sin(Math.PI/n)>d)){fail("geometry");continue}
 entries[source+"#"+(i+1)]={source,sourceRow:i+1,nps:c[0].trim(),odMm:O,pcdMm:P,boltCount:n,holeDiaMm:d,holeColumn:hole+1,holeCell:c[hole],holeHeader:h[hole],basis:"SOURCE_INCH_FRACTION_TO_MM"};
 }}return {schema:"flange-plan-source-witness/v1",entries,rejects};}
