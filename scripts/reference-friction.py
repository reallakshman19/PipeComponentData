"""Stand-alone static FE assembly and incremental friction equilibrium. SI-derived N, mm."""
import os
from math import fsum
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np, json,sys
from pathlib import Path
from scipy.sparse import coo_matrix, bmat, diags
from scipy.sparse.linalg import splu
from scipy.optimize import root,least_squares

def assemble(d):
    nodes={n[0]:i for i,n in enumerate(d['nodes'])}
    xyz=np.array([n[1:] for n in d['nodes']])
    nd=6*len(nodes)
    i,j,k=[],[],[]
    for e in d['elements']:
        ix=e['ix']
        t=np.asarray(e['T'])
        i.extend(np.repeat(ix,12));j.extend(np.tile(ix,12))
        k.extend((t.T@e['kl']@t).ravel())
    K=coo_matrix((k,(i,j)),shape=(nd,nd)).tocsc()+diags(d['spring'],dtype=float)
    equations=[]
    for dof,val in d['fixed']:
        if val!=0:raise ValueError('Prescribed motion unsupported')
        equations.append({dof:1})
    for a,b in d['links']:
        p,q=nodes[a],nodes[b]
        x,y,z=xyz[q]-xyz[p]
        cross=np.array([[0,-z,y],[z,0,-x],[-y,x,0]])
        for h in range(6):
            eq={6*q+h:1,6*p+h:-1}
            if h<3:eq.update({6*p+3+j:v for j,v in enumerate(cross[h])})
            equations.append(eq)
    rows=[(r,c,v) for r,eq in enumerate(equations) for c,v in eq.items()]
    i,j,v=zip(*rows)
    B=coo_matrix((v,(i,j)),shape=(len(equations),nd)).tocsc()
    matrix=bmat([[K,B.T],[B,None]],format='csc')
    contacts=d['contacts']
    ids=np.array([6*nodes[c['nodeId']]+np.arange(3) for c in contacts]).ravel()
    forces=np.zeros((matrix.shape[0],2+len(ids)))
    forces[:nd,0]=d['mechanical']
    forces[:nd,1]=np.subtract(d['rhs'],d['mechanical'])
    forces[ids,2+np.arange(len(ids))]=1
    return contacts,ids,nd,matrix,forces

def solve(file):
    d=json.loads(file.read_text())
    cs,ids,nd,A,P=assemble(d)
    n=np.array([c['normal'] for c in cs])
    kn=np.array([1/(c['normalStiffnessNPerMm'] or np.inf) for c in cs])
    kt=np.array([1/(c['tangentialStiffnessNPerMm'] or np.inf) for c in cs])
    mu=np.array([c['frictionCoefficient'] for c in cs])
    gap=np.array([c['gapMm']-c['settlementMm'] for c in cs])
    bilateral=np.array([c.get('bilateral',False) for c in cs])
    if not np.all((np.abs(n)==1).sum(axis=1)==1) or not np.all(np.linalg.norm(n,axis=1)==1):
        raise ValueError('Only Cartesian contacts supported')
    # A second ideal bilateral normal can constrain a friction direction
    # identically. Assign that redundant force to the normal multiplier.
    locked={ids[3*i+np.argmax(abs(n[i]))] for i in range(len(cs)) if bilateral[i] and not kn[i]}
    dot=lambda a,b:(a*b).sum(axis=1)
    from functools import lru_cache
    @lru_cache(16)
    def constrained(active_key):
        I=np.flatnonzero(np.frombuffer(active_key,dtype=bool))
        idx=ids.reshape(-1,3)[I]
        B=coo_matrix((n[I].ravel(),(np.repeat(np.arange(len(I)),3),idx.ravel())),shape=(len(I),len(P))).tocsc()
        matrix=bmat([[A,B.T],[B,-diags(kn[I])]],format='csc')
        lu=splu(matrix)
        loads=np.vstack([P,np.zeros((len(I),P.shape[1]))])
        loads=np.column_stack((loads,np.r_[np.zeros(len(P)),-gap[I]]))
        columns=np.r_[0,1,(3*I[mu[I]>0,None]+np.arange(3)).ravel()+2,loads.shape[1]-1]
        reduced=loads[:,columns].copy()
        response=lu.solve(reduced)
        for _ in range(2):response+=lu.solve(reduced-matrix@response)
        sol=np.zeros_like(loads)
        sol[:,columns]=response
        return sol[ids],-sol[len(P):],sol[:len(P)]
    def project(factors,ref,guess,cold=False):
        # Eliminate the seated normal equations before solving the friction disks.
        active=bilateral|(dot(guess.reshape(-1,3),n)>1e-7)
        alternatives=[]
        seen=set()
        seated=not cold
        for _ in range(120):
            if active.tobytes() in seen: raise ValueError("chatter")
            seen.add(active.tobytes())
            I=np.where(active)[0]
            N=np.zeros((len(I),len(ids)))
            for row,i in enumerate(I):N[row,3*i:3*i+3]=n[i]
            disp,reaction,solution=constrained(active.tobytes())
            p=reaction[:,:2]@factors+reaction[:,-1]
            J=np.where(active&(mu>0)&seated)[0]
            T=np.zeros((2*len(J),len(ids)))
            for row,i in enumerate(J):T[row*2:row*2+2,3*i:3*i+3]=np.eye(3)[n[i]==0]
            D=-reaction[:,2:-1]@T.T
            Q=T.T-N.T@D
            M=T@disp[:,2:-1]@T.T+np.diag(np.repeat(kt[J],2))
            b=T@(disp[:,:2]@factors+disp[:,-1]-ref.ravel())
            precise=[]
            def motion(w):
                a=disp@w
                for j in precise:
                    a[j]=fsum(disp[j]*w)
                return a
            blocked=np.array([ids[k] in locked and kt[k//3]==0 for k in T.argmax(axis=1)],dtype=bool)
            if blocked.any() and max(abs(b[blocked]))<=1e-7:
                b[blocked]=0
                M[blocked]=0
            else:blocked[:]=False
            idx=np.searchsorted(I,J)
            s=1/np.maximum(1e-5,np.diag(M).reshape(-1,2).mean(axis=1))
            def disk(x,weight=1):
                y=x.reshape(-1,2)-s[:,None]*(b+M@x).reshape(-1,2)
                y.ravel()[blocked]=0
                normal=(p-D@x)[idx]
                limit=weight*mu[J]*np.where(bilateral[J],abs(normal),np.maximum(normal,0))
                return x-(y*np.minimum(1,limit/np.maximum(1e-30,np.linalg.norm(y,axis=1)))[:,None]).ravel()
            def jac(x):
                y=x.reshape(-1,2)-s[:,None]*(b+M@x).reshape(-1,2)
                y.ravel()[blocked]=0
                length=np.linalg.norm(y,axis=1)
                normal=(p-D@x)[idx]
                r=mu[J]*np.where(bilateral[J],abs(normal),np.maximum(normal,0))
                sign=mu[J]*np.where(bilateral[J],np.sign(normal),normal>0)
                dy=np.eye(len(x))-np.repeat(s,2)[:,None]*M
                dy[blocked]=0
                result=dy.reshape(-1,2,len(x)).copy()
                slide=length>r
                if slide.any():
                    v=y[slide]/length[slide,None]
                    tangent=np.eye(2)-v[:,:,None]*v[:,None,:]
                    result[slide]=(r[slide]/length[slide])[:,None,None]*(tangent@result[slide])-v[:,:,None]*(sign[slide,None]*D[idx[slide]])[:,None,:]
                return np.eye(len(x))-result.reshape(len(x),len(x))
            x=T@guess
            if len(x):
                x=root(disk,x,jac=jac,options={'xtol':1e-11}).x
                if max(abs(disk(x)))>1e-7:
                    candidate=least_squares(disk,np.zeros_like(x),jac=jac,xtol=1e-14,ftol=1e-14,gtol=1e-12,max_nfev=80).x
                    if max(abs(disk(candidate)))<max(abs(disk(x))):x=candidate
                if max(abs(disk(x)))>1e-7:
                    original=s.copy()
                    for factor in [1,10,100,0.1,1000,0.01]:
                        s=original*factor
                        candidate=least_squares(disk,x,jac=jac,method='lm',x_scale='jac',xtol=1e-14,ftol=1e-14,gtol=1e-12,max_nfev=160).x
                        s=original
                        if max(abs(disk(candidate)))<max(abs(disk(x))):x=candidate
                        if max(abs(disk(x)))<1e-7:break
            # At incipient sliding the disk residual can be much smaller
            # than the error in the direction of a nearly zero slip.
            if len(x) and max(abs(disk(x)))<1e-6:
                original=s.copy()
                distance=np.linalg.norm((b+M@x).reshape(-1,2),axis=1)
                near=(distance>1e-7)&(mu[J]*abs((p-D@x)[idx])>1e5*distance)
                if near.any():
                    precise=np.where(np.isin(ids,ids.reshape(-1,3)[J[near]].ravel()))[0]
                    s=np.where(near,np.maximum(s,mu[J]*abs((p-D@x)[idx])/np.maximum(distance,1e-7)),s)
                    base=b.copy()
                    best=None
                    for _ in range(12):
                        displacement=motion(np.r_[factors,T.T@x,1])
                        trueSlip=T@(displacement-ref.ravel())+np.repeat(kt[J],2)*x
                        b=trueSlip-M@x
                        b[blocked]=0
                        score=max(abs(disk(x)))
                        if best is None or score<best[0]:best=score,x
                        if score<1e-8:break
                        dx=np.linalg.lstsq(jac(x),-disk(x),rcond=1e-12)[0]
                        x=x+dx
                    x=best[1]
                    b=base
                s=original
            f=N.T@p+Q@x
            neg=np.where(~bilateral[I],p-D@x,np.inf)
            weights=np.r_[factors,T.T@x,1]
            penetration=np.where(active,np.inf,gap+dot((disp@weights).reshape(-1,3),n))
            candidates=[I[j] for j in neg.argsort() if neg[j]<-1e-6]+[j for j in penetration.argsort() if penetration[j]<-1e-8]
            if candidates:
                for j in reversed(candidates):
                    trial=active.copy()
                    trial[j]=not trial[j]
                    alternatives.append((trial,f))
                while alternatives:
                    active,guess=alternatives.pop()
                    if active.tobytes() not in seen:break
                continue
            else:
                if not seated:
                    seated=True;seen.clear();alternatives.clear();guess=f;continue
                if max(abs(disk(x)),default=0)>1e-6:
                    if os.environ.get('PTS_DEBUG'):
                        print('disk',cs[J[np.argmax(abs(disk(x)))//2]]['id'],max(abs(disk(x))),flush=True)
                    raise ValueError('disk residual')
                full=solution@weights
                full[ids]=motion(weights)
                return f,max(abs(disk(x)),default=0),full
        raise ValueError('Iteration limit')
    def advance(start,end,ref,f,depth=0):
        try:return project(end,ref,f)
        except ValueError:
            try:return project(end,ref,np.zeros_like(f),True)
            except ValueError:pass
            if depth>=3:raise
            mid=(start+end)/2
            seed,_,_=advance(start,mid,ref,f,depth+1)
            return advance(mid,end,ref,seed,depth+1)
    print(file.name,'DOFs',nd,flush=True)
    name=file.name.removesuffix('-deck.json')
    for count in map(int,sys.argv[2:]):
        ref=np.array([c['referenceDisplacementMm'] for c in cs],float)
        f=np.zeros(len(ids));history=[]
        base=json.loads((file.parent/(name+'-schedule.json')).read_text())
        stages=[(m,0) for m in base]
        for a,b in zip([0,1,0,-.1],[1,0,-.1,1]):
            stages.extend((1,t) for t in np.linspace(a,b,count+1)[1:])
        for step,(m,t) in enumerate(stages):
            try:f,err,full=advance(np.array(stages[step-1] if step else [0,0]),np.array([m,t]),ref,f)
            except ValueError:
                print('failure',step,m,t,flush=True);raise
            w=np.r_[m,t,f]
            balance=max(abs(A@full-P@w))
            backward=max(abs(A@full-P@w)/(abs(A)@abs(full)+abs(P@w)+1))
            if not np.isfinite(full).all() or not np.isfinite(w).all() or not backward<=1e-6:
                raise ValueError(('frame backward error',step,backward))
            a=full[ids].reshape(-1,3)
            force=f.reshape(-1,3)
            normal=dot(force,n)
            tangent=force-normal[:,None]*n
            clear=gap+dot(a,n)+kn*normal
            if not np.all(np.where(bilateral|(abs(normal)>1e-6),abs(clear),-clear)<=1e-7):
                raise ValueError(('contact clearance',step))
            delta=a-ref+kt[:,None]*tangent
            slip=delta-dot(delta,n)[:,None]*n
            length=np.linalg.norm(slip,axis=1)
            radius=mu*abs(normal)
            cone=np.linalg.norm(tangent,axis=1)-radius
            slide=length>1e-7
            oppose=np.linalg.norm(tangent[slide]+radius[slide,None]*slip[slide]/length[slide,None],axis=1)
            physical=max(0,max(cone),max(oppose,default=0))
            if physical>1e-6:
                j=np.where(slide)[0][np.argmax(oppose)] if len(oppose) else np.argmax(cone)
                raise ValueError(('physical residual N',physical,step,cs[j]['id'],length[j],radius[j],a[j]))
            ref=a+kt[:,None]*tangent
            history.append(dict(m=m,t=t,residual=err,physical=physical,equilibrium=balance,backward=backward,
              displacement=full[:nd].reshape(-1,6)[:,:3].tolist(),
              contacts={c['id']:[float(x),*y.tolist()] for c,x,y in zip(cs,normal,tangent)}))
        print(name,count,'max residual',max(r['residual'] for r in history),'balance',max(r['equilibrium'] for r in history),flush=True)
        (file.parent/f'{name}-reference-{count}.json').write_text(json.dumps(history))

for file in sorted(Path(sys.argv[1]).glob(os.environ.get('PTS_MODEL','*')+'-deck.json')):solve(file)
