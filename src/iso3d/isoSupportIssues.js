const supportSource = node => {
  const spring=node.meta?.unresolvedSourceSpring?.id;
  const label=node.meta?.isoSupport?.supportLabel;
  return spring ?? (label && (label.endsWith(':SUPPORT')?label:label+':SUPPORT'));
};

/** Resolve only exact, unique source identities when linking historical notices. */
export function isoSupportIssues(nodes,warnings,needsSupport,checkGaps=needsSupport) {
  const links={}, blockers=[], resolved=new Set();
  const bySource=new Map();
  for (const node of nodes) {
    const source=supportSource(node);
    if (source) bySource.set(source,bySource.has(source)?null:node);
    const {isoSupport,unresolvedSourceSpring:spring}=node.meta??{};
    const role=isoSupport?.unconfirmedGaps?.[0]?.role ?? isoSupport?.clearances?.find(r=>r.neg===null||r.pos===null)?.role;
    if (role && checkGaps) {
      const message=`Support gap at ${node.id} is unresolved. Confirm the clearance and side in Supports.`;
      links[message]={nodeId:node.id,role};
      blockers.push(message);
    }
    if (spring && !(node.meta.springs?.z>0) && needsSupport) {
      const message=`${spring.id} at ${node.id}: enter ${spring.direction} spring stiffness (N/mm) before running this check.`;
      links[message]={nodeId:node.id,role:'spring'};
      blockers.push(message);
    }
  }
  for (const message of warnings) {
    const match=message.match(/^(.+:SUPPORT): (Additional restraint\/gap retained in source|Spring stiffness missing or invalid)/);
    const node=match && bySource.get(match[1]);
    if (!node) continue;
    const {isoSupport,unresolvedSourceSpring:spring,springs}=node.meta;
    const gap=isoSupport?.unconfirmedGaps?.[0]?.role ?? isoSupport?.clearances?.find(r=>r.neg===null||r.pos===null)?.role;
    const springIssue=match[2].startsWith('Spring');
    if (springIssue ? spring && !(springs?.z>0) : gap) links[message]={nodeId:node.id,role:springIssue?'spring':gap};
    else if (springIssue ? springs?.z>0 : isoSupport?.clearances?.some(row=>row.role!=='rest')) resolved.add(message);
  }
  return {blockers,links,resolved};
}
