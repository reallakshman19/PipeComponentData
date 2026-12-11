import { rackProposalIssue } from '../common/designProposals.js';
import { rackCatalogAssets } from '../project/rackCatalogAssets.js';
import { reduceSectionDesignerState } from './state.js';

export function applySectionRackProposal(state,id,rerender) {
  const sd=state.sectionDesigner;
  const proposal=state.bundleState?.designProposals?.find(p=>p.id===id);
  const issue=rackProposalIssue(proposal,sd,rackCatalogAssets(state,rerender));
  if(issue)return {...sd,designRackMessage:issue,designLastProposal:null};
  return reduceSectionDesignerState(sd,{type:'APPLY_RACK_DESIGN',patch:proposal.patch,proposalId:id});
}
