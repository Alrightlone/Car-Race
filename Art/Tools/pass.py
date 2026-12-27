"""Mistline / East Lake. Bake road, terrain and props in metres. Z north, Y altitude."""
import json, math, os, pathlib, struct
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates
from collections import defaultdict
root=pathlib.Path(__file__).resolve().parents[2]
os.chdir(root)
out=root/'Assets/Resources'
rng=np.random.default_rng(217)
# x, north, elevation. The lap runs from a Parisian riverside up to an alpine pass.
keys=np.array([
(0,0,9),(0,72,9),(0,135,9),(0,190,9),(8,244,9),(53,305,10),(99,366,12),(182,406,13),
(295,433,15),(366,478,16),(464,499,16),(550,500,16),(643,500,16),(710,524,17),(765,589,24),
(787,678,33),(847,729,41),(930,714,49),(983,745,56),(949,792,61),(825,813,68),
(788,868,73),(846,917,78),(982,893,86),(1040,935,92),(1095,993,98),(1175,951,103),
(1200,866,109),(1167,807,114),(1065,768,121),(1040,701,128),(1115,666,136),(1222,688,143),
(1282,643,148),(1251,551,151),(1272,461,148),(1328,391,142),(1296,317,134),(1198,301,125),
(1155,351,118),(1192,435,110),(1153,494,104),(1070,492,97),(1011,417,88),(1032,319,77),
(1111,217,64),(1108,150,55),(1044,109,48),(971,147,40),(922,126,34),(925,42,27),
(958,-48,20),(890,-113,14),(798,-116,10),(706,-117,9),(620,-117,9),(540,-145,10),
(482,-226,15),(378,-230,19),(303,-168,21),(243,-191,23),(216,-268,22),(123,-307,18),
(37,-276,14),(-32,-193,11),(-20,-118,9),(-2,-65,9),(0,0,9)],float)
d=np.r_[0,np.linalg.norm(np.diff(keys[:,:2],axis=0),axis=1).cumsum()]
temp=CubicSpline(d,keys,bc_type='periodic')(np.linspace(0,d[-1],30000))
acc=np.r_[0,np.linalg.norm(np.diff(temp[:,:2],axis=0),axis=1).cumsum()]
spline=CubicSpline(acc,temp,bc_type='periodic')
N=round(acc[-1]/24)*12
step=acc[-1]/N
D=np.arange(N)*step
q=spline(D)
v=spline(D,1); v[:,:2]/=np.linalg.norm(v[:,:2],axis=1)[:,None]
right=np.array([v[:,1],-v[:,0]]).T
turn=np.sum(spline(D,2)[:,:2]*right,axis=1)
spatial=cKDTree(q[:,:2])
def find(x,z): return spatial.query([x,z])[1]
def dist(x,z): return round(D[find(x,z)],2)
def ease(x):
    x=np.clip(x,0,1);return x*x*(3-2*x)
def orient(i):return math.degrees(math.atan2(v[i,0],v[i,1]))
def pos(i,w,h=0):
    i=i%N;x,z=q[i,:2]+right[i]*w;return np.array([x,q[i,2]+h,z])
# Each jump lands on a clear approach, while the paved route remains continuous.
parts=[("LEFT BANK","左岸商街",0),("ARC DE TRIOMPHE","凯旋门",58),("TOUR EIFFEL","埃菲尔铁塔",173),
       ("SYDNEY HARBOUR","悉尼歌剧院",421),("WESTLAKE UNIVERSITY","西湖大学",715),
       ("TORRE DI PISA","比萨斜塔",1050),("MIST RIDGE","雾岭",1430),
       ("WESTMINSTER","伦敦大本钟",1850),("CLOUD PASS","云顶山口",2190),
       ("FIVE STOREY PAGODA","山间五重塔",2540),("COLOSSEUM","罗马斗兽场",2930),
       ("NINE BENDS","九曲陡坡",3340),("HEMUDU","余姚河姆渡遗址",4510),("GIZA","吉萨金字塔",4830),("CEDAR VALE","杉林谷",5190)]
print(N,step,acc[-1],min(1/abs(turn)),max(abs(v[:,2])),parts)
check=[0,dist(0,135),dist(99,366),dist(550,500),dist(787,678),dist(788,868),dist(1175,951),dist(1040,701),dist(1282,643),dist(1296,317),dist(1153,494),dist(1111,217),dist(925,42),dist(706,-117),dist(378,-230),dist(123,-307)]
data={'length':float(acc[-1]),'step':step,'points':[dict(x=x,y=y,z=z) for x,z,y in q], 'sections':[dict(name=n,label=l,at=t) for n,l,t in parts],'gates':check,'props':[]}
def item(name,p,yaw=0,s=1):
    data['props'].append(dict(id=name,x=p[0],y=p[1],z=p[2],yaw=yaw,scale=s))
# All scenic fronts are normalized to +Z by art.py
item('Arc',[0,8.91,135],180)
item('Eiffel',[72,15,460],-114)
item('Westlake',[550,15.99,566],180)
# id, x, z, base height, yaw, scale, rectangular half-extents, approach window.
# The framing windows are also used to clear the sightlines at the side of the road.
sites=[
    ('Sydney',333,322,6.22,-35,1,68,64,413,618),
    ('Pisa',790,757,39,-164,1,20,21,1030,1240),
    ('BigBen',1135,1041,101,202,.94,19,19,1870,2100),
    ('Pagoda',1338,686,149,251,1.03,20,21,2550,2760),
    ('Colosseum',1416,326,139,-37,1.08,82,82,2930,3130),
    ('Giza',445,-360,19,9,1,108,69,4820,5050)]
for key,x,z,h,yaw,scale,*_ in sites:item(key,[x,h,z],yaw,scale)
item('Hemudu',[703,8.91,-84],180)
for side in [1,-1]:
    for z in [-24,19,62,196]:
        if side==1 and z>180:continue
        item('Shops',[side*17.7,8.93,z],-side*90,1 if z!=196 else .93)
# Tensor grid of mountain ridges with analytic road cuts and two lakes.
loX,loZ=-670,-940
sizeX,sizeZ=2700,2640
def noise(x,z,period):
    tile=rng.standard_normal((155,155))
    return map_coordinates(tile,[z/period,x/period],order=3,mode='wrap')
clearView=np.zeros((881,901),dtype=bool)
def terrain(x,z):
    delta,idx=spatial.query(np.column_stack((x.ravel(),z.ravel())),workers=4)
    dst=delta.reshape(x.shape); idx=idx.reshape(x.shape)
    h=q[idx,2]
    mtn=ease((x-670)*.0026)*ease((z+140)*.003)
    far=ease((dst-75)/510)
    ridge=abs(noise(x,z,130))*.46+abs(noise(x,z,65))*.27+abs(noise(x,z,24))*.15+abs(noise(x,z,10))*.07+abs(noise(x,z,4))*.035
    coast=(1-ease((np.sqrt(((x-391)/330)**2+((z-158)/218)**2)-.77)/.32))
    hill=mtn*(12+ridge*53)+(1-mtn)*(ridge*21-2)
    # Interpolate across valley divides instead of creating a discontinuous height field.
    from scipy.ndimage import gaussian_filter
    smooth=gaussian_filter(h,6)
    raw=smooth+hill+(.35*gaussian_filter(ridge,6)+.28)*far*238
    raw-=coast*47
    raw+=(noise(x,z,62)*21)*mtn
    Y=h-.43+ease((dst-7)/np.where(mtn>.4,32,47))*(raw-h)
    Y+=noise(x,z,3)*.24*ease((dst-8)/7)
    for a,b,r,s,level in [(0,65,38,168,8.81),(0,190,29,28,8.81),(72,460,51,51,14.92),(550,566,91,59,15.93),(703,-84,39,29,8.82)]:
        weight=1-ease(np.maximum(np.abs(x-a)-r,np.abs(z-b)-s)/19)
        Y=Y*(1-weight)+level*weight
    shore=ease((dst-10)/28)*ease((x-15)/70)*ease((880-x)/100)*ease((420-z)/56)*ease((z+108)/45)
    Y=Y*(1-shore)+np.minimum(Y,4)*shore
    # Shape the approaches as lakeside terraces, flowing into valley floors.
    for key,cx,cz,base,_,_,rx,rz,begin,end in sites:
        dx=np.abs(x-cx);dz=np.abs(z-cz)
        local=np.maximum(dx-rx,dz-rz)
        if key=='Sydney':
            weight=1-ease((local+2)/14)
            Y=Y*(1-weight)+4*weight
        else:
            reach=(1-ease((local-3)/46))*ease((dst-9)/17)
            Y=Y*(1-reach)+(base-.055)*reach
            mask=1-ease((local-1)/13)
            Y=Y*(1-mask)+(base-.055)*mask
    # Cut openings across the bends. At the harbour this opens a low foreshore.
    for key,cx,cz,base,_,_,rx,rz,begin,end in sites:
        if key not in {'Sydney','Giza','Pagoda','Colosseum','BigBen','Pisa'}:continue
        window=(np.abs(x-cx)<306)&(np.abs(z-cz)<303)
        X=x[window];Z=z[window];orig=Y[window];dd=dst[window]
        exposed=np.zeros_like(X)
        for at in np.arange(begin-16,end+20,24):
            ax,az,ah=spline(at)
            vx,vz=cx-ax,cz-az
            length=np.hypot(vx,vz)
            t=((X-ax)*vx+(Z-az)*vz)/(length**2)
            offset=np.abs((X-ax)*vz-(Z-az)*vx)/length
            spread={'Giza':103,'Sydney':66,'Pagoda':22,'Colosseum':56,'BigBen':14,'Pisa':16}[key]
            gap=offset-11-np.clip(t,0,1)*spread
            mask=(1-ease(gap/34))*ease((t+.12)/.12)*ease((1.24-t)/.19)
            exposed=np.maximum(exposed,mask)
            pad=np.maximum(np.abs(X-cx)-rx,np.abs(Z-cz)-rz)
            weight=mask*ease((dd-9)/15)*ease((pad-.4)/16)
            target=ah+(base-ah)*t-2.5
            if key=='Sydney':target=np.full_like(target,3.9)
            orig-=weight*np.maximum(0,orig-target)
        Y[window]=orig
        clearView[window]|=exposed>.76
    return np.where(dst<10,h-.43,Y)
meshfile=open(out/'Valley.bytes','wb')
meshfile.write(b'MLV1')
def mesh(name,xyz,uv,faces):
    xyz=np.asarray(xyz,dtype='<f4').reshape((-1,3))
    uv=np.asarray(uv,dtype='<f4').reshape((-1,2))
    tri=np.asarray(faces,dtype='<i4').reshape((-1,3))
    assert len(xyz)==len(uv) and tri.max()<len(xyz)
    meshfile.write(struct.pack('<B',len(name))+name.encode()+struct.pack('<ii',len(xyz),len(tri)*3))
    meshfile.write(xyz.tobytes()+uv.tobytes()+tri.tobytes())
def grid(name,points,uv):
    rows,cols=points.shape[:2]
    a=np.arange(rows*cols).reshape((rows,cols))[:-1,:-1].ravel()
    faces=np.column_stack([a,a+cols,a+1,a+cols,a+cols+1,a+1])
    mesh(name,points,uv,faces)
cell=3
X,Z=np.meshgrid(np.arange(loX,loX+sizeX+.1,cell),np.arange(loZ,loZ+sizeZ+.1,cell))
Y=terrain(X,Z)
def ground(x,z):
    return float(map_coordinates(Y,[[(z-loZ)/cell],[(x-loX)/cell]],order=1)[0])
for r in range(0,len(X)-1,52):
    for c in range(0,len(X[0])-1,52):
        s=np.s_[r:r+53,c:c+53]
        grid('Hills',np.stack([X[s],Y[s],Z[s]],axis=2),np.stack([X[s]/7,Z[s]/7],axis=2))
# Distant serrated skyline. 
ang=np.linspace(0,2*math.pi,421)
for j in range(2):
    heights=np.maximum(140,390+j*120+125*np.cos(ang*7+j*5)+np.sin(ang*17)*57+np.cos(ang*25)*40+rng.normal(0,23,len(ang)))
    heights[-1]=heights[0]
    rings=[]
    for u in np.linspace(0,1,16):
        rad=1280+j*630+u*550+np.sin(ang*13)*54+np.cos(ang*5)*135
        rings.append(np.array([600+rad*np.sin(ang),-80+u*(heights+80)+np.sin(ang*42)*18*np.sin(u*9),350+rad*np.cos(ang)]).T)
    ring=np.asarray(rings)[:,::-1,:]
    grid('Peaks',ring,ring[:,:,[0,2]]/57)
grid('Lake',np.array([[[-100,6,-200],[1000,6,-200]],[[-100,6,550],[1000,6,550]]]),np.array([[[0,0],[110,0]],[[0,75],[110,75]]]))
# Low waterfront plinth under the opera house and stone piazzas at the tower foundations.
def plaza(x,z,y,hx,hz,yaw):
    a=math.radians(yaw);s,c=math.sin(a),math.cos(a)
    def point(dx,dz,h):return [x+dx*c+dz*s,h,z+dz*c-dx*s]
    grid('Pavers',np.array([[point(-hx,-hz,y),point(hx,-hz,y)],[point(-hx,hz,y),point(hx,hz,y)]]),
         np.array([[[0,0],[hx*.55,0]],[[0,hz*.55],[hx*.55,hz*.55]]]))
    corners=[(-hx,-hz),(-hx,hz),(hx,hz),(hx,-hz)]
    for i,pt in enumerate(corners):
        p1,p2=pt,corners[(i+1)%4]
        grid('Kerb',np.array([[point(*p2,y-2),point(*p1,y-2)],[point(*p2,y),point(*p1,y)]]),
             np.array([[[0,0],[1,0]],[[0,1],[1,1]]]))
plaza(333,322,6.23,60,34,-35)
plaza(790,757,39.01,14.6,14.6,-164)
plaza(1135,1041,101.01,12,12,202)
plaza(1338,686,149.01,14,14,251)
def ribbon(name,l,r,h,tiling=4.,start=0,end=N):
    for k in range(start,end,60):
        indices=np.arange(k,min(k+60,end)+1)
        pts=np.array([[pos(i,l,h),pos(i,r,h)] for i in indices])
        uv=np.array([[[0,i*step/tiling],[(r-l)/tiling,i*step/tiling]] for i in indices])
        grid(name,pts,uv)
ribbon('Road',-5.9,5.9,0,5.6)
for side in [-1,1]:
    a,b=sorted([side*5.87,side*7.65]);ribbon('Gravel',a,b,-.024,3)
    ribbon('Stripe',side*5.43-.07,side*5.43+.07,.012)
    ribbon('Yellow',side*.13-.048,side*.13+.048,.013)
    # pavement
    a,b=sorted([side*5.86,side*13.5])
    ribbon('Pavers',a,b,.036,2.8,0,find(0,218))
    ribbon('Pavers',a,b,.036,2.8,N-24,N)
    ribbon('Pavers',a, b,.036,2.8,find(464,499),find(643,500))
    ribbon('Pavers',a, b,.036,2.8,find(798,-116),find(620,-117))
# Shared welded prop batches in 100 m chunks.
batches=defaultdict(lambda:[[],[],[]])
def box(name,center,size,i,angle=0.0):
    x,y,z=np.array(size)*.5; ang=math.radians(orient(i)+angle);c=math.cos(ang);s=math.sin(ang)
    vertices,uv,tri=batches[(i//55,name)]
    pts=[(center[0]+c*a+s*d,center[1]+b,center[2]+c*d-s*a) for a,b,d in [(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]]
    for face in [(0,3,2,1),(4,5,6,7),(0,4,7,3),(1,2,6,5),(3,7,6,2),(0,1,5,4)]:
        ix=len(vertices)
        vertices.extend(pts[j] for j in face);uv.extend([(0,0),(1,0),(1,1),(0,1)])
        tri.extend([(ix,ix+1,ix+2),(ix,ix+2,ix+3)])
def fence(name,i,l,r,h,b):
    # continuous rails, including road camber and grades
    vert,uv,idx=batches[(i//55,name)]
    a=[pos(i,l,b),pos(i,r,b),pos(i,r,h),pos(i,l,h),pos(i+1,l,b),pos(i+1,r,b),pos(i+1,r,h),pos(i+1,l,h)]
    for face in [(0,4,7,3),(1,2,6,5),(3,7,6,2),(0,1,5,4)]:
        n=len(vert);vert.extend(a[j] for j in face)
        uv.extend([(0,0),(1,0),(1,1),(0,1)]);idx.extend([(n,n+1,n+2),(n,n+2,n+3)])
def town(i):
    return D[i]<216 or D[i]>D[-1]-45 or dist(464,499)<D[i]<dist(643,500) or dist(798,-116)<D[i]<dist(620,-117)
city=[town(i) for i in range(N)]
for i in range(N):
    for side in [-1,1]:
        if city[i]:
            fence('Kerb',i,side*6.04-.13,side*6.04+.13,.152,-.08)
            if i%13==0 and abs(D[i]-135)>18 and not (715<=D[i]<=985 and side==-1) and not (4580<=D[i]<=4780 and side==1):
                w=side*7.7
                for height,width,depth in [(.27,.26,.78),(3.5,.119,6.75),(6.84,.19,.18)]:
                    box('Iron',pos(i,w,height),(width,depth,width),i)
                box('Iron',pos(i,w-side*.93,6.93),(1.93,.077,.087),i)
                box('Iron',pos(i,w-side*1.89,6.85),(.83,.125,.43),i)
                box('Lamp',pos(i,w-side*1.89,6.77),(.69,.052,.34),i)
                box('Banner' if (i//13)%2 else 'BannerBlue',pos(i,w+side*.56,4.94),(.95,2.28,.034),i)
                box('Ivory',pos(i,w+side*.56,4.29),(.98,.19,.05),i)
        else:
            if abs(turn[i])>.009 and side*turn[i]>0:
                a,b=sorted([side*5.56,side*6.3]);fence('Vermilion' if i%4<2 else 'Ivory',i,a,b,.062,-.07)
            # steel safety rails and reflective tabs
            for ht in [.53,.67]:
                fence('Rail',i,side*6.4-.09,side*6.4+.09,ht+0.103,ht-.052)
            if i%2==0:box('Iron',pos(i,side*6.48,.26),(.13,1.02,.146),i)
            if i%8==0:
                box('Ivory',pos(i,side*6.55,.65),(.12,.91,.124),i)
                box('Reflect',pos(i,side*6.55,.988),(.132,.12,.144),i)
            if i%7==0 and abs(turn[i])>.013 and side*turn[i]<0:
                box('Iron',pos(i,side*7,.82),(.09,2.2,.088),i)
                box('Ink',pos(i,side*7,1.88),(1.28,1.06,.095),i)
                # physical chevrons face oncoming drivers
                vertices,uv,tri=batches[(i//55,'Reflect')]
                index=len(vertices)
                for dx,dy in [(-.36,.44),(-.05,.44),(.41,0),(-.05,-.44),(-.36,-.44),(.09,0)]:
                    vertices.append(pos(i,side*(7-dx),1.88+dy)-np.array([v[i,0],0,v[i,1]])*.054);uv.append((0,0))
                for a,b,c in [(0,1,2),(0,2,5),(5,2,3),(5,3,4)]:
                    tri.append((index+a,index+b,index+c) if side<0 else (index+c,index+b,index+a))
    if i%5<2:
        fence('Stripe',i,2.84,2.935,.011,.004)
        fence('Stripe',i,-2.935,-2.84,.011,.004)
for i in [find(0,85),find(0,181),find(550,500)]:
    for n in range(-10,11):
        box('Stripe',pos(i,n*.52,.012),(.312,.013,3.1),i)
for a in range(-13,13):
    for b in range(2):
        box('Ink' if (a+b)%2==0 else 'Ivory', pos(0,(a+.5)*.42,.025+b*.001)+[0,0,b*.42],(.42,.022,.42),0)
for (chunk,name),(p,uv,tri) in batches.items():mesh(name,p,uv,tri)
meshfile.close()
# Placement excludes building foundations and tightly follows the baked terrain.
clearings=[(0,77,32,166),(0,190,31,35),(72,460,55,55),(550,561,97,68),(703,-84,34,26)]
clearings.extend([(x,z,rx+3,rz+3) for k,x,z,y,a,sc,rx,rz,begin,end in sites])
def plant(x,z,idx,dst,near):
    if any(abs(x-a)<r and abs(z-b)<t for a,b,r,t in clearings):return
    y=ground(x,z)
    if y<6.2:return
    if clearView[round((z-loZ)/cell),round((x-loX)/cell)]:
        if near and dst<10 and rng.random()<.34:item("Grass",[x,y-.05,z],rng.uniform(-180,180),rng.uniform(.55,.93))
        return
    if 365<x<644 and 477<z<530:return
    for key,cx,cz,base,_,_,rx,rz,begin,end in sites:
        if begin-10<D[idx]<end+66 and (cx-q[idx,0])*(x-q[idx,0])+(cz-q[idx,1])*(z-q[idx,1])>0:
            if dst<108 and rng.random()<.975:return
    if 185<z<442 and -15<x<97 and rng.random()<.91:return
    if 275<x<680 and 300<z<504 and rng.random()<.81:return
    if 625<x<834 and -114<z<-71:return
    if dst>100 and rng.random()<.68:return
    if near and dst<7.92:return
    slope=max(abs(ground(x+1,z)-y),abs(ground(x,z+1)-y))
    if dst>12 and slope>1.10:return
    cat=rng.random()
    if near and cat<.57:
        name='Grass';sc=rng.uniform(.57,1.42);e=-.047
    elif cat<(.71 if near else .085):
        name='Rock';sc=rng.uniform(.42,min(6.8,(dst-6.5)*.65));e=-.12*sc
    else:
        if slope>.75:return
        name='Pine' if (q[idx,2]>55 and rng.random()<.87) or rng.random()<.32 else 'Oak'
        sc=rng.uniform(.63,1.42) if near else rng.uniform(.74,1.85);e=-.26*sc
        if dst < 9.5 or (city[idx] and dst<16):return
    item(name,[x,y+e,z],rng.uniform(-180,180),sc)
for i in range(N):
    for s in [-1,1]:
        for k in range(2):
            p=pos(i,rng.uniform(7.95,12.3 if k==0 else 24)*s);plant(p[0],p[2],i,np.linalg.norm(p[[0,2]]-q[i,:2]),True)
for x,z in rng.uniform([-323,-553],[1688,1305],(34500,2)):
    dst,i=spatial.query([x,z])
    if 14<dst<271:plant(x,z,i,dst,False)
for i in range(1,103,9):
    if abs(D[i]-135)>25 and i%4!=3:
        for s in [-1,1]:
            if i%13!=0:item('Oak',pos(i,8.51*s,-.21),rng.integers(-170,170).item(),.705)
for n in [0,7]:
    for s in [1]:item('Oak',[468+n*21,15.66,500+10.76*s],rng.uniform(-180,180),.73)
from collections import Counter
print(Counter(p['id'] for p in data['props']))
(out/'Route.json').write_text(json.dumps(data,separators=(',',':'),default=float))
