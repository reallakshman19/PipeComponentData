"""Independent XML decode of actual WT01 exports; compares every standard physical record."""
import json, sys, xml.etree.ElementTree as ET
from pathlib import Path
sections = ['Components','Anchors','Ports','Segments','Supports','Pipelines','Mappings','TopologyHints','RayEvidence','LossContract','Diagnostics']
def parse(path):
    root = ET.parse(path).getroot()
    return {section:[json.loads(item.attrib['data']) for item in root.findall(f'./{section}/Item')] for section in sections}
original = parse(sys.argv[1])
results = []
for path in sys.argv[2:]:
    out = parse(path)
    results.append({'path':Path(path).name,'counts':{k:len(out[k]) for k in sections},'equal':{k:out[k]==original[k] for k in sections}})
print(json.dumps(results,indent=2))
sys.exit(0 if all(all(row['equal'].values()) for row in results) else 1)
