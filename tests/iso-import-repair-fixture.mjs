import { createEmptyIsoDoc,extricateRouteFromNode } from '../src/iso3d/isoRouteModel.js';
import { isoDocToPipingAdapterGraph,serializeIsoUxmlGraph } from '../src/iso3d/isoUxmlCodec.js';
import { applyNodeSupport } from '../src/iso3d/isoSupportModel.js';

export const REST_IDS = ['SUP_N1:SUPPORT','SUP_N2:SUPPORT','SUP_N3:SUPPORT'];
export const BEND_ID = 'cii:fixture:bend20';
const section = { diameter:114.3,thickness:6.02,material:'Carbon Steel',schedule:'40',process:{} };

export function frictionRestGraph() {
  let doc = {...createEmptyIsoDoc(),activeDefaults:section};
  for (let i=0;i<3;i++) doc=extricateRouteFromNode(doc,{axis:'+X',lengthMm:1000});
  for (const [id,preset] of [['N1','REST'],['N2','REST'],['N3','REST_GUIDE']]) {
    doc=applyNodeSupport(doc,id,{preset}).doc;
  }
  const graph=isoDocToPipingAdapterGraph(doc);
  for (const support of graph.supports) support.restraint.frictionCoefficient=0.3;
  graph.supports[2].restraint.additionalRestraints[0].gap=3;
  return graph;
}

export function tangentElbowGraph(shortfall=0) {
  let doc={...createEmptyIsoDoc(),activeDefaults:section};
  doc=extricateRouteFromNode(doc,{axis:'+X',lengthMm:152.4-shortfall});
  doc=extricateRouteFromNode(doc,{axis:'+Z',lengthMm:600});
  const graph=isoDocToPipingAdapterGraph(doc);
  const bend=graph.components.find(c=>c.type==='ELBOW');
  const anchor=(role,pt)=>({id:BEND_ID+':'+role,componentId:BEND_ID,role,point:{x:pt[0],y:pt[1],z:pt[2]}});
  const corner=152.4-shortfall;
  const anchors=[anchor('EP1',[corner-152.39999999990687,0,0]),anchor('CP',[corner,0,0]),anchor('EP2',[corner,0,152.39999999990687])];
  if (bend) {
    graph.anchors=graph.anchors.filter(a=>!bend.anchorIds.includes(a.id));
    graph.components=graph.components.filter(c=>c!==bend);
  }
  graph.anchors.push(...anchors);
  graph.components.push({id:BEND_ID,type:'ELBOW',bore:100,boreUnit:'MM',segmentIds:[],anchorIds:anchors.map(a=>a.id),rawAttributes:{}});
  return graph;
}

export const frictionRestXml = () => serializeIsoUxmlGraph(frictionRestGraph());
export const tangentElbowXml = shortfall => serializeIsoUxmlGraph(tangentElbowGraph(shortfall));
