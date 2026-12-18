import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from levels import *
import numpy as np
S=0.25
def grid(props,extra=[]):
    n=int(W/S); g=np.zeros((n,n),bool)
    for p in props:
        if p[4]:
            x0,y0,x1,y1=p[2]; g[int(y0/S):int(np.ceil(y1/S)),int(x0/S):int(np.ceil(x1/S))]=True
    return g
def inflate(g,r):
    k=int(np.ceil(r/S)); out=g.copy(); n=g.shape[0]
    ys,xs=np.nonzero(g)
    for dy in range(-k,k+1):
        for dx in range(-k,k+1):
            if dx*dx+dy*dy<=k*k:
                yy=np.clip(ys+dy,0,n-1); xx=np.clip(xs+dx,0,n-1); out[yy,xx]=True
    out[:int(r/S)+0,:]=True if False else out[:int(r/S),:]
    return out
def ov(a,b):
    return a[0]<b[2] and a[2]>b[0] and a[1]<b[3] and a[3]>b[1]
bad=0
for lv in LEVELS+[dict(num='8B',props=ROOF['props'],spawn=ROOF['spawn'],boss=('x',ROOF['boss']),exit=None)]:
    P=lv['props']; sol=[p for p in P if p[4]]
    for i,a in enumerate(sol):
        x0,y0,x1,y1=a[2]
        if x0<0 or y0<0 or x1>W or y1>W: print(lv['num'],'OUT',a[0]); bad+=1
        for b in sol[i+1:]:
            if ov(a[2],b[2]): print(lv['num'],'OVERLAP',a[0],b[0]); bad+=1
    g=grid(P); inf=inflate(g,0.45)
    # edges
    m=int(0.45/S)
    inf[:m,:]=True;inf[-m:,:]=True;inf[:,:m]=True;inf[:,-m:]=True
    from collections import deque
    def cell(p): return (int(p[1]/S),int(p[0]/S))
    s=cell(lv['spawn']); 
    if inf[s]: print(lv['num'],'SPAWN BLOCKED'); bad+=1
    seen=np.zeros_like(inf); q=deque([s]); seen[s]=True
    while q:
        y,x=q.popleft()
        for dy,dx in((1,0),(-1,0),(0,1),(0,-1)):
            yy,xx=y+dy,x+dx
            if 0<=yy<inf.shape[0] and 0<=xx<inf.shape[1] and not inf[yy,xx] and not seen[yy,xx]: seen[yy,xx]=True;q.append((yy,xx))
    bp=lv['boss'][1]
    # boss 3x3 clear
    bx0,by0=bp[0]-1.5,bp[1]-1.5
    clear=not any(ov([bx0,by0,bx0+3,by0+3],p[2]) for p in sol)
    free=(~inf).sum(); reach=seen.sum()
    ex=None
    if lv['exit']:
        t=lv['exit'][1]; ex=(t,0.9) if lv['exit'][0]=='a' else (0.9,t)
        er=seen[cell(ex)]
    else: er=True
    print(lv['num'],'boss3x3 clear',clear,'boss reach',seen[cell(bp)],'exit reach',er,'walkable% reachable',round(100*reach/free),'free% of floor',round(100*free/inf.size))
    for mk in lv.get('markers',[]):
        if not seen[cell(mk)]: print('  marker unreachable',mk); bad+=1
print('BAD',bad)
