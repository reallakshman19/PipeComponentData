import { editComponentRoute,emptyComponentRoute } from '../../pipetools/js/bundle/componentRouteModel.js';

export const demoNodes=[
  [0,0,0],[1000,0,0],[1150,150,0],[1150,650,0],[1150,1150,0],[1750,650,0],[1150,1450,0],
];

export function componentTableFixture() {
  let route=emptyComponentRoute();
  const edit=action=>{route=editComponentRoute(route,action);};
  for(const [index,point] of demoNodes.entries()){
    edit({kind:'addNode',support:index===3});
    for(const [axis,key] of ['x','y','z'].entries())edit({kind:'node',id:'N'+(index+1),key,value:point[axis]});
  }
  edit({kind:'node',id:'N1',key:'restraint',value:'ANCHOR'});
  edit({kind:'load',id:'N6',key:'x',value:1000});
  edit({kind:'load',id:'N7',key:'z',value:0});
  for(const [index,[type,startNodeId,endNodeId]] of [
    ['PIPE','N1','N2'],['ELBOW','N2','N3'],['PIPE','N3','N4'],['PIPE','N4','N5'],['TEE','N4','N6'],['REDUCER','N5','N7'],
  ].entries()){
    const id='M'+(index+1);
    edit({kind:'addMember',value:type});
    for(const [key,value] of Object.entries({startNodeId,endNodeId,diameter:114.3,thickness:6}))edit({kind:'member',id,key,value});
  }
  edit({kind:'elbow',id:'M2',key:'radiusMm',value:150});
  edit({kind:'outlet',id:'M6',key:'outletOdMm',value:88.9});
  edit({kind:'outlet',id:'M6',key:'outletWallMm',value:5});
  return route;
}
