"""Rotational solids with general end resultants. scikit-fem quadratic triangles.
Coordinates are axial, radial, circumferential. n=0 includes twist.
n=1 has axial and radial amplitudes in cos(theta), tangent in sin(theta).
The second bending plane is rotated by pi/2. Stress units are MPa.
"""
import numpy as np
from skfem import MeshTri, ElementTriP2, ElementVector, Basis, FacetBasis, BilinearForm, LinearForm, asm
from scipy.sparse.linalg import splu


def loads(c):
    if 'ends' in c:
        return c['L'], np.reshape(c['ends'],(2,6)), None
    # Resolve the signed outer loads from the global root wrench. The
    # component weight acts on the center section, not again at either end.
    axis=np.subtract(c['b'],c['a'])
    L=np.linalg.norm(axis)
    u=axis/L
    v=np.cross(u,np.eye(3)[np.argmin(abs(u))])
    v/=np.linalg.norm(v)
    R=np.array([u,v,np.cross(u,v)])
    F,M,W=[R@c[k] for k in ('F','M','weight')]
    d=R@np.subtract(c['center'],c['a'])
    if not np.allclose(d,[L/2,0,0],atol=1e-6):
        raise ValueError('Reference needs a centered mass plane')
    far=F-W
    return L,np.array([-np.r_[F,M],np.r_[far,M-np.cross(d,W)-np.cross([L,0,0],far)]]), W


def evaluate(cases,n,angles=48,tangential=False):
    c=cases[0]
    assert all(j['profile']==c['profile'] for j in cases)
    L=loads(c)[0]
    rows=c['profile']['solidStations']
    z0=np.array([s['fraction']*L for s in rows])
    b=np.array([s['odMm']/2 for s in rows])
    a=b-np.array([s['effectiveWallMm'] for s in rows])
    z=np.unique(np.concatenate([np.linspace(l,r,n+1) for l,r in zip(z0,z0[1:])]))
    if len(rows)==2:
        z=L*(1-np.cos(np.linspace(0,np.pi,n+1)))/2
        z[n//2]=L/2
    mesh=MeshTri.init_tensor(z,np.linspace(0,1,n//2+1))
    inner=mesh.facets_satisfying(lambda y:y[1]==0)
    outer=mesh.facets_satisfying(lambda y:y[1]==1)
    mesh.p[1]=np.interp(mesh.p[0],z0,a)+mesh.p[1]*np.interp(mesh.p[0],z0,b-a)
    el=ElementVector(ElementTriP2(),dim=3)
    basis=Basis(mesh,el,intorder=5)
    nu=c['profile']['poisson']
    mu=200000/(2*(1+nu))
    lam=2*mu*nu/(1-2*nu)
    def strain(u,r):
        return (u.grad[0,0], u.grad[1,1], (u[1]+m*u[2])/r,
                u.grad[0,1]+u.grad[1,0],u.grad[2,0]-m*u[0]/r,
                u.grad[2,1]-(u[2]+m*u[1])/r)
    @BilinearForm
    def stiffness(u,v,w):
        r=w.x[1]
        x,y=strain(u,r),strain(v,r)
        return r*(lam*sum(x[:3])*sum(y[:3])+mu*sum((2 if i<3 else 1)*x[i]*y[i] for i in range(6)))
    @LinearForm
    def pressure(v,w):
        return -w.x[1]*(v[0]*w.n[0]+v[1]*w.n[1])
    # Axial face tractions carry N, My, Mz. In-plane traction carries
    # shear and torque. Integrate energy and force over the same harmonic.
    @LinearForm
    def face(v,w):
        r=w.x[1]
        if m==0:
            return r*(v[0]*N+v[2]*r*T)
        shear=-2*v[2] if tangential and i<2 else v[1]-v[2]
        return r*(shear*V+v[0]*r*B)
    @LinearForm
    def volume(v,w):
        t=w.x[0]/L
        area=np.pi*(np.interp(w.x[0],z0,b)**2-np.interp(w.x[0],z0,a)**2)
        p=q+linear*(t-.5)+quad*(t*t-1/3)
        return w.x[1]*p/area*(v[0] if m==0 else v[1]-v[2])
    def edge(facets):
        return FacetBasis(mesh,el,facets=facets,intorder=5)
    planes=[edge(mesh.facets_satisfying(lambda y:np.isclose(y[0],x,rtol=0,atol=1e-8))) for x in [0,L,L/2]]
    P=[asm(pressure,edge(side)) for side in [inner,outer]]
    fields=[[] for _ in cases]
    residuals=np.zeros(len(cases))
    for m in [0,1]:
        K=asm(stiffness,basis)
        keep=np.ones(basis.N,dtype=bool)
        keep[[0,2 if m==0 else 1]]=False
        lu=splu(K[keep][:,keep].tocsc())
        for index,data in enumerate(cases):
            length,ends,W=loads(data)
            assert np.isclose(L,length)
            for j in ([0] if m==0 else [1,2]):
                pi,po=data['pi'],data['po']
                rhs=pi*P[0]+po*P[1] if m==0 else np.zeros(basis.N)
                if W is None:
                    q=data['q'][j]
                    linear,quad=data['variation'][j]
                    rhs+=asm(volume,basis)
                for i,force in enumerate(list(ends)+([] if W is None else [np.r_[W,0,0,0]])):
                    k=[0,-1,len(a)//2][i]
                    A=np.pi*(b[k]**2-a[k]**2)
                    I=np.pi*(b[k]**4-a[k]**4)/4
                    N=force[0]/A
                    if i<2:
                        N+=(2*i-1)*np.pi*(pi*a[k]**2-po*b[k]**2)/A
                    T=force[3]/(2*I)
                    V=force[j]/A
                    B=(-force[5] if j==1 else force[4])/I
                    rhs+=asm(face,planes[i])
                sol=np.zeros(basis.N)
                sol[keep]=lu.solve(rhs[keep])
                err=np.linalg.norm(K@sol-rhs)/max(1,np.linalg.norm(rhs))
                residuals[index]=max(residuals[index],err)
                e=strain(basis.interpolate(sol),basis.global_coordinates()[1])
                tr=lam*sum(e[:3])
                fields[index].append(np.stack([tr+2*mu*x for x in e[:3]]+[mu*x for x in e[3:]]).reshape(6,-1))
        del lu
    result=[]
    for (base,y,z),res in zip(fields,residuals):
        best=zone=None
        for angle in np.arange(angles)*(2*np.pi/angles):
            co,si=np.cos(angle),np.sin(angle)
            normal=base[:4]+co*y[:4]+si*z[:4]
            tang=base[4:]+si*y[4:]-co*z[4:]
            x,r,h,xr=normal
            vm2=((x-r)**2+(x-h)**2+(r-h)**2)/2+3*(xr*xr+tang[0]**2+tang[1]**2)
            i=vm2.argmax()
            if best is None or best<vm2[i]:
                best=vm2[i]
                zone=(*basis.global_coordinates().reshape(2,-1)[:,i],float(np.degrees(angle)))
        if not np.isfinite(best) or not res<1e-4:
            raise ValueError(f'Unbalanced or nonfinite reference {c["id"]} {res}')
        result.append(dict(peak=float(np.sqrt(best)),z=zone[0],radius=zone[1],deg=zone[2],residual=res))
    return result
