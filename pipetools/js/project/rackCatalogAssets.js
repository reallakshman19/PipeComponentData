import {physicalRackRoute} from '../../../src/engine/rack/physicalRoute.js';
import {isLiveCatalog} from '../../../src/engine/project/catalogAuthority.js';
import {networkCatalogRows,networkCatalogState} from '../network3d/networkCatalog.js';
// Use one family cache for all live rack owners across all application views.
export function rackCatalogAssets(state,rerender){
 const pipeRows=state.pipeCatalogRows??[],flangeRows=state.flangeCatalogRows??[];
 const live=(state.sectionDesigner?.lines??[]).filter(l=>isLiveCatalog(l.physicalRoute?.settings));
 if(!live.length)return {pipeRows,flangeRows};
 const segments=live.flatMap(l=>physicalRackRoute(l)?.geometry?.segments??[]);
 const componentRows=networkCatalogRows(state,{segments},rerender);
 return {pipeRows,flangeRows,componentRows,catalogState:networkCatalogState(state)};
}
