import {selectPhysicalTab} from './benchmark-physical-workspace.mjs';
// Compare every authored matrix/load cell, including horizontally scrolled columns.
// Text is read from the actual owning UI, not the fixture-generated screenshot.
export async function readNozzleDeclaredInputs(page,b,open,physical){
 const rows=[],put=(key,expected,raw)=>{
  const actual=raw==null||String(raw).trim()===''||raw==='Not declared'||raw==='—'?null:Number(raw);
  rows.push({key,expected,actual,passed:Number.isFinite(actual)&&actual===expected});
 };
 if(physical)await selectPhysicalTab(page,'Properties');
 else await open(page.locator('[data-n3-section="advanced"]'));
 const section=page.locator('[data-n3-imported-junction="NZ"]');
 await section.waitFor({state:'visible'});
 const k=await section.locator('tbody tr').evaluateAll(rs=>rs.map(r=>[...r.querySelectorAll('td')].map(c=>c.textContent.trim())));
 const expected=b.geometry.junctions.find(j=>j.id==='NZ').stiffness;
 for(let i=0;i<6;i++)for(let j=0;j<6;j++)put('K/'+i+'/'+j,expected[i][j],k[i]?.[j]);
 if(physical)await selectPhysicalTab(page,'Loads');
 const cases=page.locator('[data-n3-section="cases"]');await open(cases);
 const actual=await cases.locator('[data-n3-nodal-action-basis] tbody tr').evaluateAll(rs=>rs.map(r=>[...r.cells].map(c=>c.textContent.trim())));
 const input=b.baseSettings.nodeOverrides.B;
 for(const [key,kind] of [['loads','Applied nodal load'],['movement','Prescribed movement']]){
  if(!input[key])continue;
  const r=actual.find(r=>r[0]==='BENCH'&&r[1]==='B'&&r[2]===kind);
  ['x','y','z','rx','ry','rz'].forEach((axis,i)=>put(key+'/'+axis,input[key][axis],r?.[i+3]));
 }
 return rows;
}
