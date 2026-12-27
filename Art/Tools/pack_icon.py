"""Package the Blender icon as native PNG chunks of a macOS icon family."""
import pathlib, tempfile, subprocess, struct
art=pathlib.Path(__file__).resolve().parents[1]
def section(tag, content):
    return struct.pack('>4sI',tag.encode('ascii'),len(content)+8)+content
chunks=[]
with tempfile.TemporaryDirectory() as d:
    for tag,size in [('icp4',16),('icp5',32),('icp6',64),('ic07',128),('ic08',256),('ic09',512),('ic10',1024),('ic11',32),('ic12',64),('ic13',256),('ic14',512)]:
        f=pathlib.Path(d)/(tag+'.png')
        subprocess.run(['sips','-z',str(size),str(size),str(art/'MistlineIcon.png'),'--out',str(f)],stdout=subprocess.DEVNULL,check=True)
        content=f.read_bytes()
        assert content[1:4]==b'PNG'
        chunks.append(section(tag,content))
(art/'Mistline.icns').write_bytes(section('icns',b''.join(chunks)))
