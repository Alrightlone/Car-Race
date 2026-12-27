"""Export linear-light authoring parameters independent of the FBX material translator."""
import ast, json
from pathlib import Path
base=Path(__file__).resolve().parents[2]
values={}
def add(k,col,rough=.64,metal=0,lit=0):
    values[k]=dict(id=k,color=col,metal=metal,rough=rough,lit=lit)
for file in ['landmarks','car']:
    for node in ast.walk(ast.parse((base/f'Art/Tools/{file}.py').read_text())):
        if isinstance(node,ast.Call) and getattr(node.func,'id','')=='mat':
            try:
                args=list(map(ast.literal_eval,node.args))
                kws={o.arg:ast.literal_eval(o.value) for o in node.keywords}
            except ValueError:continue
            if file=='landmarks':add('Build_'+args[0],*args[1:],**kws)
            else:
                args.extend([0,.4,0,0][len(args)-2:])
                add('Car_'+args[0],args[1],args[3],args[2],kws.get('emit',args[5]))
for n,c,r,m,e in [
 ('Hills','849256',.85,0,0),('Peaks','929487',.85,0,0),('Lake','234851',.09,.34,0),('Road','545359',.6,.01,0),
 ('Gravel','767674',.9,0,0),('Pavers','bebcb3',.69,0,0),('Kerb','b2aea1',.7,0,0),('Stripe','ece8dd',.5,0,0),
 ('Yellow','f9b54d',.54,0,0),('Ivory','fffff9',.47,0,0),('Vermilion','bc3832',.52,0,0),('Iron','323d41',.37,.65,0),('Rail','ababaa',.33,.65,0),('Ink','16202a',.5,.14,0),('Reflect','ffc134',.29,.17,.39),
 ('Lamp','ffca85',.24,.15,4.8),('Banner','be4827',.77,0,0),('BannerBlue','147782',.77,0,0)]:
    add(n,c,r,m,e)
(base/'Assets/Resources/Palette.json').write_text(json.dumps({'items':list(values.values())},indent=1))
