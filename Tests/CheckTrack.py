"""Check the terrain triangles against the full road, sampled at 10 cm lateral intervals."""
import numpy as np,json,struct
from collections import Counter
from pathlib import Path
import os
os.chdir(Path(__file__).resolve().parents[1])
palette={x['id'] for x in json.load(open('Assets/Resources/Palette.json'))['items']}
raw=open('Assets/Resources/Valley.bytes','rb')
assert raw.read(4)==b'MLV1'
G=np.full((881,901),np.nan)
while key:=raw.read(1):
    name=raw.read(key[0]).decode();n,c=struct.unpack('<ii',raw.read(8))
    v=np.frombuffer(raw.read(n*12),'<f4').reshape(-1,3)
    uv=np.frombuffer(raw.read(n*8),'<f4').reshape(-1,2)
    faces=np.frombuffer(raw.read(c*4),'<i4')
    assert name in palette and len(faces)==c and c%3==0
    assert faces.min()>=0 and faces.max()<n and np.isfinite(v).all() and np.isfinite(uv).all(),name
    if name=='Road':
        a,b,d=v[faces.reshape(-1,3)].transpose(1,0,2)
        assert np.all(np.cross(b-a,d-a)[:,1]>0)
    if name=='Hills':G[np.rint((v[:,2]+940)/3).astype(int),np.rint((v[:,0]+670)/3).astype(int)]=v[:,1]
data=json.load(open('Assets/Resources/Route.json'));pts=np.array([[p['x'],p['y'],p['z']] for p in data['points']])
delta=np.roll(pts,-1,0)-np.roll(pts,1,0)
right=delta[:,[2,0]]*[1,-1];right/=np.linalg.norm(right,axis=1)[:,None]
errs=[]
for u in np.linspace(0,.99,4):
    for x in np.arange(-5.9,5.91,.1):
        test=pts[:,[0,2]]+right*x
        test=(test*(1-u)+np.roll(test,-1,0)*u+[670,940])/3
        i,j=np.floor(test).astype(int).T
        a,b=(test%1).T
        y=G[j,i]*np.maximum(1-a-b,0)+G[j+1,i]*np.minimum(1-a,b)+G[j,i+1]*np.minimum(a,1-b)+G[j+1,i+1]*np.maximum(0,a+b-1)
        diff=y-pts[:,1]*(1-u)-np.roll(pts[:,1],-1)*u
        errs.append(diff)
print('max Y relative to tarmac:',np.max(errs),'intersection count:',(np.max(errs,axis=0)>-.02).sum())

assert np.max(errs)<-.02
assert np.isfinite(G).all()
batches=Counter((p["id"],int(p["x"]//64),int(p["z"]//64)) for p in data["props"])
assert max(batches.values())<1024
print('Largest instanced draw:', max(batches.values()),'objects')
