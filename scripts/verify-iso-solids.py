"""Independent unit pressure test of the supplied local profiles. scikit-fem 11."""
import numpy as np
from skfem import MeshTri, Basis, FacetBasis, ElementTriP2, ElementVector, BilinearForm, LinearForm, asm, solve, condense
from pathlib import Path
import json, csv

def reference(case,n):
    rows=case['profile']['solidStations']
    x=np.array([s['fraction']*case['L'] for s in rows])
    b=np.array([s['odMm']/2 for s in rows])
    a=b-np.array([s['effectiveWallMm'] for s in rows])
    # Exact Lamé peak at the bore for a uniform closed cylinder.
    if np.ptp(a)==0 and np.ptp(b)==0:
        return np.sqrt(3)*b[0]**2/(b[0]**2-a[0]**2)
    z=np.unique(np.concatenate([np.linspace(l,r,n+1) for l,r in zip(x,x[1:])]))
    mesh=MeshTri.init_tensor(z,np.linspace(0,1,n//2+1))
    bore=mesh.facets_satisfying(lambda y:y[1]==0)
    inlet=mesh.facets_satisfying(lambda y:y[0]==0)
    outlet=mesh.facets_satisfying(lambda y:y[0]==x[-1])
    mesh.p[1]=np.interp(mesh.p[0],x,a)+mesh.p[1]*np.interp(mesh.p[0],x,b-a)
    el=ElementVector(ElementTriP2())
    basis=Basis(mesh,el,intorder=5)
    nu=case['profile']['poisson']
    mu=200000/(2*(1+nu))
    lam=2*mu*nu/(1-2*nu)
    def strains(u,r):
        return u.grad[0,0],u.grad[1,1],u[1]/r,(u.grad[0,1]+u.grad[1,0])/2
    @BilinearForm
    def stiffness(u,v,w):
        r=w.x[1]
        a,b,c,d=strains(u,r)
        e,f,g,h=strains(v,r)
        return r*(lam*(a+b+c)*(e+f+g)+2*mu*(a*e+b*f+c*g+2*d*h))
    @LinearForm
    def pressure(v,w):
        return -w.x[1]*(v[0]*w.n[0]+v[1]*w.n[1])
    @LinearForm
    def thrust(v,w):
        return w.x[1]*v[0]
    def edge(form,faces):
        return asm(form,FacetBasis(mesh,el,facets=faces))
    load=edge(pressure,bore)
    stress=a*a/(b*b-a*a)
    load+=stress[-1]*edge(thrust,outlet)-stress[0]*edge(thrust,inlet)
    assert abs(load[::2].sum())<1e-6
    u=solve(*condense(asm(stiffness,basis),load,D=np.array([0])))
    e,f,g,h=strains(basis.interpolate(u),basis.global_coordinates()[1])
    return float((2*mu*np.sqrt(((e-f)**2+(f-g)**2+(g-e)**2)/2+3*h*h)).max())

import sys
folder=Path(sys.argv[1])
with (folder/'pressure-reference.csv').open('w',newline='') as out:
    writer=csv.writer(out)
    writer.writerow(['Model','ID','Type','Q4 MPa','Reference coarse MPa','Reference fine MPa','Difference percent','Reference change percent'])
    for c in json.loads((folder/'benchmark-input.json').read_text()):
        first=reference(c,16)
        second=reference(c,32)
        row=[c['model'],c['id'],c['type'],c['peak'],first,second,100*abs(c['peak']/second-1),100*abs(first/second-1)]
        writer.writerow(row)
        if c['type']=='REDUCER': print(row)
