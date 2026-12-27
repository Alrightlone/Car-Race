"""Get CC0 environment maps and surfaces at fixed resolutions from Poly Haven."""
import concurrent.futures, subprocess, json, os, pathlib, hashlib, tempfile
os.chdir(pathlib.Path(__file__).resolve().parents[2])
base=pathlib.Path('Assets/Resources/Textures')
base.mkdir(exist_ok=True,parents=True)
assets={'kloofendal_48d_partly_cloudy_puresky':'Clouds','kloofendal_28d_misty_puresky':'Dawn','kloofendal_overcast_puresky':'Overcast','asphalt_track':'Tarmac','grass_ground':'Meadow','rock_face_03':'Cliff','concrete_pavement_02':'Pavers','asphalt_snow':'Frost','rocky_gravel':'Gravel'}
def fetch(k):
    name=assets[k]
    inf=json.loads(subprocess.check_output(['curl','-fLsS','--retry','3','https://api.polyhaven.com/files/'+k]))
    for key,suffix in ([('hdri','')] if 'hdri' in inf else [('Diffuse',''),('nor_gl','N'),('Rough','R')]):
        ext='hdr' if 'hdri' in inf else 'jpg'
        res='2k' if key=='hdri' or key=='Diffuse' and name in ['Tarmac','Cliff','Meadow'] else '1k'
        if key not in inf: print(k,inf.keys());continue
        data=inf[key][res][ext];dest=base/(name+suffix+'.'+ext)
        if dest.exists() and dest.stat().st_size==data['size']: continue
        with tempfile.NamedTemporaryFile() as f:
            subprocess.run(['curl','-fLsS','--retry','2','--max-time','90',data['url'],'-o',f.name],check=True)
            b=f.read()
            assert len(b)==data['size'] and hashlib.md5(b).hexdigest()==data['md5']
            dest.write_bytes(b)
            print(dest,len(b),flush=True)
with concurrent.futures.ThreadPoolExecutor(5) as pool:
    for fut in concurrent.futures.as_completed(pool.submit(fetch,k) for k in assets):
        if fut.exception():print(fut.exception())
