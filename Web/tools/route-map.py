import numpy as np,json,gzip,struct
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
data=Path(__file__).resolve().parents[1]/'campus'
course=json.loads((data/'route.json').read_text())
pts=np.array(course['points'])[:,[0,2]]
m=gzip.open(data/'map.gz').read()
w,h=struct.unpack('<2i',m[:8])
mat=np.frombuffer(m[8:],dtype=np.uint8).reshape(h,w)
x,z=np.array([-334,-264])
W,H=1792,1560
colors=['344547','203e3c','526464','737e84','44505c','195878','764856','758b9b','2d5349','395159','527458','355d4c','516774','445569','145a63','435a66','62737a','303f57']
pal=np.array([[int(a[i:i+2],16) for i in (0,2,4)] for a in colors],dtype=np.uint8)
arr=pal[mat[(z+575)*2:(z+575)*2+H,(x+547)*2:(x+547)*2+W]]
im=Image.new("RGB",(W+440,H),'#0b161e')
im.paste(Image.fromarray(arr))
dr=ImageDraw.Draw(im)
reg='/System/Library/Fonts/Supplemental/Arial.ttf'
bold='/System/Library/Fonts/Supplemental/Arial Bold.ttf'
zh='/System/Library/Fonts/STHeiti Medium.ttc'
lime='#d4ff3d'
white='#f3f7fb'
light='#a2b7c6'
dark='#0b161e'
def label(x,y,txt,font,size,fill,anchor='lm'):
 dr.text((x,y),txt,font=ImageFont.truetype(font,size),fill=fill,anchor=anchor)
xy=lambda p:tuple((2*(p-[x,z])).round().astype(int))
def piece(a,b):
 i=round(a/course['step']);j=round(b/course['step'])
 return [xy(p) for p in pts[i:j+1]]
line=[xy(p) for p in pts];line.append(line[0])
for w,c in [(23,'#071218'),(13,lime)]:
 dr.line(line,fill=c,width=w,joint='curve')
dr.line(piece(202,482),fill='#ff9143',width=13,joint='curve')
for s in [36,135,241,343,470,563,715,814,975,1095,1206,1268,1378,1445,1515,1650,1706,1812,1945,2011,2130,2215,2270,2383,2446]:
 i=round(s/course['step'])
 u=pts[i+1]-pts[i-1];u/=np.linalg.norm(u)
 v=u[[1,0]]*[1,-1]
 a=np.array(xy(pts[i]))
 dr.polygon([tuple(a+u*18),tuple(a-u*10+v*13),tuple(a-u*5),tuple(a-u*10-v*13)],fill=white,outline=dark,width=3)
def node(x,y,n):
 dr.ellipse((x-22,y-22,x+22,y+22),fill=dark,outline=lime,width=3)
 label(x,y+1,str(n),bold,23,lime,'mm')
s=W+42
label(s,64,'MISTLINE',bold,44,lime)
label(s,140,'云谷环线',zh,54,white)
label(s,203,f"{course['length']/1000:.3f} KM     /     {len(course['sections'])} 路段",zh,25,light)
for i,t in enumerate(course['sections']):
 pos=xy(pts[round(t['at']/course['step'])]);node(*pos,i+1)
 y0=290+69*i
 node(s+22,y0,i+1)
 label(s+64,y0,t['name'],zh,27,white)
 label(s+352,y0,str(t['at'])+' m',reg,23,light,'rm')
dr.line([(s,1330),(s+355,1330)],fill='#4b6172',width=2)
for i,(c,t) in enumerate([(lime,'比赛路面'),('#ff9143','跨桥赛段（含缓坡）')]):
 y0=1370+i*44
 dr.line([(s,y0),(s+50,y0)],fill=c,width=11)
 label(s+72,y0,t,zh,21,white)
label(s,1507,'非官方虚拟赛道 · 不用于导航',zh,22,light)
dr.rectangle((0,H-42,W,H),fill=dark)
label(31,H-22,'Open Campus 3D · Yungu Campus   /   CC BY-SA 4.0      ·      Route overlay adapted for MISTLINE      ·      © OpenStreetMap contributors   /   ODbL 1.0     https://www.openstreetmap.org/copyright',reg,17,light)
im.save(data.parents[1]/'Preview/Web/Yungu.jpg',quality=95,subsampling=0)
