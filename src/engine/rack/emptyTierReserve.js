import { readFinite } from '../../validation/preSolveChecks.js';
import { tierElevationMm } from './tierElevation.js';

export function emptyTierReservations(count, settings, occupied, diagnostics) {
  const slots=[];
  for(let tier=1;tier<=count;tier++){
    const raw=settings.emptyTierReserveMm?.[tier];
    if(raw==null||raw==='')continue;
    const width=readFinite(raw);
    if(width===null||width<0){
      diagnostics.push({severity:'ERROR',code:'RACK_TIER_RESERVE_INVALID',message:`Tier ${tier}: enter a finite nonnegative reserve width.`});
      continue;
    }
    if(width===0)continue;
    if(occupied.has(tier)){
      diagnostics.push({severity:'WARNING',code:'RACK_TIER_RESERVE_OCCUPIED',message:`Tier ${tier}: the empty-tier reservation is inactive while the tier has pipes.`});
      continue;
    }
    const level=tierElevationMm(settings,tier);
    slots.push({id:'FUTURE_'+tier,isFutureSlot:true,emptyTierReservation:true,tier,gapWidth_mm:width,x_mm:0,y_mm:level});
  }
  return slots;
}
