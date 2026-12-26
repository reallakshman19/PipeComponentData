"""Check both load transfers against independent harmonic P2 triangular solves."""
import sys,json,csv,hashlib
from pathlib import Path
from combined_elasticity import evaluate
from collections import defaultdict

data=Path(sys.argv[1])
out=Path(sys.argv[2]) if len(sys.argv)>2 else data
dest=out/'combined-reference.json'
groups=defaultdict(list)
for f in sorted(data.glob('*-loads.json')):
    project=f.name.split('_')[0]
    mode='AUTO' if '-AUTO-' in f.name else 'ISO_CASES'
    receipt=json.loads(f.read_text())
    for c in receipt['inputs']:
        groups[project,c['id']].append(dict(c,project=project,mode=mode,fingerprint=receipt['fingerprint']))

def signature(row):
    keys=['type','pi','po','a','b','F','M','weight','center','ends','L','q','variation']
    payload=[n,'graded-v1']+[row.get(k) for k in keys]+[row['profile'][k] for k in ('solidStations','poisson')]
    return hashlib.sha256(json.dumps(payload).encode()).hexdigest()

cache=json.loads(dest.read_text()) if dest.exists() and '--reuse' in sys.argv[3:] else {}
rows=[]
for (project,id),cases in sorted(groups.items(),key=lambda item:item[0][1]!='S41'):
    n=32 if project=='SYS-177A' and id=='S41' else 16 if cases[0]['type']=='REDUCER' else 24 if cases[0]['type']=='VALVE' else 16
    unseen={signature(c):c for c in cases if signature(c) not in cache}
    if unseen:
        jobs=list(unseen.values())
        levels={}
        for count in (n//2,n):
            for tag in ('uniform','tangential'):
                levels[count,tag]=evaluate(jobs,count,96 if n==32 else 48,tag=='tangential')
        for i,key in enumerate(unseen):
            cache[key]={}
            for tag in ('uniform','tangential'):
                ref=levels[n,tag][i]
                ref['coarse']=levels[n//2,tag][i]['peak']
                ref['changePct']=100*abs(ref['peak']-ref['coarse'])/max(1e-10,ref['peak'])
                cache[key][tag]=ref
        dest.write_text(json.dumps(cache))
    for c in cases:
        for tag,ref in cache[signature(c)].items():
            peak=c.get(tag)
            dif=100*abs(peak-ref['peak'])/max(1e-10,ref['peak']) if peak is not None else None
            rows.append(dict(project=project,mode=c['mode'],case=c['name'],id=id,component=c['type'],
                transfer=tag,ptsMPa=peak,referenceMPa=ref['peak'],differencePct=dif,
                referenceMeshChangePct=ref['changePct'],referenceZmm=ref['z'],referenceRadiusMm=ref['radius'],
                referenceAngleDeg=ref['deg'],residual=ref['residual'],limitMPa=c['limit'],
                refExceeds=ref['peak']>c['limit'],ptsExceeds=peak>c['limit'] if peak is not None else None,
                retainedMPa=c['retainedMPa'],status=c['caseStatus'],fingerprint=c['fingerprint'],signature=signature(c)))
    if id=='S41': print('S41',cache[signature(cases[1])],flush=True)
dest.write_text(json.dumps({r['signature']:cache[r['signature']] for r in rows}))
assert len(groups)==78 and len(rows)==936, (len(groups),len(rows))
with (out/'combined-comparison.csv').open('w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=list(rows[0]))
    w.writeheader()
    w.writerows(rows)
assert all(r['differencePct'] is not None for r in rows)
assert all(len({(c['mode'],c['name']) for c in cases})==6 for cases in groups.values())
outside=[r for r in rows if r['differencePct']>5]
missed=[r for r in rows if r['refExceeds'] and r['status']!='FAILED']
print('Checks',len(rows),'outside target',len(outside),'reference exceedances without case failure',len(missed))
if missed or outside:
    raise SystemExit('Review combined-comparison.csv for failed comparisons.')
