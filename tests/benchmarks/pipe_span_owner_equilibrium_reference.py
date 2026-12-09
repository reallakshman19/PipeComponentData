"""Independent reference for PR25 owner-equilibrium tests; no app imports.
Run with Python 3, NumPy and SciPy. SI for FE; reported deflection in mm.
"""
import json
from math import pi, sqrt
import numpy as np
from scipy.integrate import quad
from scipy.optimize import minimize_scalar
from scipy.linalg import eigh
from numpy.polynomial.legendre import leggauss

def reference(ratio, n=96):
    length, od, E, g = 6., .4, 2e11, 9.81
    h = 1/ratio-1
    rho = pi*(.05*.95*7850 + .9**2*1000/4)
    q0 = g*rho*od**2
    force = q0*length*(1+h+h*h/3)
    rb = q0*length*(.5+2*h/3+h*h/4)
    ra = force-rb
    def diameter(x): return od*(1+h*x/length)
    def ei(x): return E*pi/64*diameter(x)**4*(1-.9**4)
    def mass(x): return rho*diameter(x)**2
    def moment(x):
        return ra*x-q0*(x*x/2+h*x**3/(3*length)+h*h*x**4/(12*length**2))
    slope = -quad(lambda x:(length-x)*moment(x)/ei(x),0,length,epsabs=1e-13)[0]/length
    def disp(x): return slope*x+quad(lambda t:(x-t)*moment(t)/ei(t),0,x,epsabs=1e-13)[0]
    minimum = minimize_scalar(disp,bounds=(0,length),method='bounded',options={'xatol':1e-13})
    # Independent cubic Hermite FE, six-point Gaussian integration.
    K=np.zeros((2*n+2,2*n+2)); M=K.copy(); le=length/n
    gp,gw=leggauss(6)
    for i in range(n):
        ix=np.arange(2*i,2*i+4)
        for g0,w in zip(gp,gw):
            t=(g0+1)/2; x=(i+t)*le
            b=np.array([-6+12*t,le*(-4+6*t),6-12*t,le*(-2+6*t)])/le**2
            H=np.array([1-3*t*t+2*t**3,le*(t-2*t*t+t**3),3*t*t-2*t**3,le*(-t*t+t**3)])
            K[np.ix_(ix,ix)]+=w*le/2*ei(x)*np.outer(b,b)
            M[np.ix_(ix,ix)]+=w*le/2*mass(x)*np.outer(H,H)
    free=np.setdiff1d(np.arange(2*n+2),[0,2*n])
    k=K[np.ix_(free,free)]; m=M[np.ix_(free,free)]
    scale=1/np.sqrt(np.diag(k))
    k=k*scale[:,None]*scale; m=m*scale[:,None]*scale
    frequency=sqrt(eigh(k,m,subset_by_index=[0,0],eigvals_only=True)[0])/(2*pi)
    return dict(ratio=ratio,reference_elements=n,RA_N=ra,RB_N=rb,
                deflection_mm=-minimum.fun*1000,peak_x_m=minimum.x,frequency_Hz=frequency)

if __name__=='__main__':
    print(json.dumps([reference(r,n) for r in [1.5,2,4] for n in [96,192]],indent=2))
