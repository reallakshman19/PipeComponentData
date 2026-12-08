// Keep the dependency rule focused on actual imports rather than prose.
export function forbiddenDependencies(source,{core=true}={}){
  const hits=core?['document.','window.','DOMParser','localStorage'].filter(token=>source.includes(token)):[];
  const pattern=/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\brequire\s*\(\s*)['"]((?:three|zustand|react|react-dom)(?:\/[^'"]*)?|@react-three\/[^'"]+)['"]/gi;
  for(const match of source.matchAll(pattern)){
    const module=match[1];
    if(!core&&!/^(three|zustand)(\/|$)|^@react-three\//i.test(module))continue;
    if(!hits.includes(module))hits.push(module);
  }
  return hits;
}
