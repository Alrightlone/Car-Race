import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {readFileSync as read,writeFileSync as write,readdirSync as ls,mkdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
// Extract the authored terrain and route from the original project, without Unity runtime data.
const resources='../Assets/Resources/'
const d=read(resources+'Valley.bytes'), heights=new Int16Array(901*881)
if(d.toString('ascii',0,4)!=='MLV1')throw Error('Unknown grid version')
for(let i=4;i<d.length;){
  let n=d[i++], label=d.toString('ascii',i,i+n);i+=n
  const v=d.readInt32LE(i),t=d.readInt32LE(i+4);i+=8
  if(label==='Hills') for(let j=i;j<i+v*12;j+=12){
    let x=Math.round((d.readFloatLE(j)+670)/3),y=Math.round((d.readFloatLE(j+8)+940)/3)
    heights[x+y*901]=Math.round(d.readFloatLE(j+4)*40)
  }
  i+=v*20+t*4
}
let route=JSON.parse(read(resources+'Route.json'))
const fixed=(v)=>Math.round(v*1000)/1000
const data={length:route.length,step:route.step,points:route.points.map(p=>[fixed(p.x),fixed(p.y),-fixed(p.z)]),trees:route.props.filter(o=>['Grass','Pine','Rock','Oak'].includes(o.id)).map(p=>[p.id,fixed(p.x),fixed(p.y),-fixed(p.z),fixed(p.scale),fixed(p.yaw)])}
const assets={},base64=x=>Buffer.from(x).toString('base64')
assets['track.gz']=gzipSync(JSON.stringify(data))
assets['heights.gz']=gzipSync(Buffer.from(heights.buffer))
for(let f of ls('assets')){
  if(f.endsWith('.glb')) assets[f+'.gz']=gzipSync(read('assets/'+f),{level:6})
  if(/\.(jpg|webp)$/.test(f)) assets[f]=read('assets/'+f)
}

const campusRoute = JSON.parse(read('campus/route.json','utf8'))
assets['yungu.gz']=gzipSync(JSON.stringify(campusRoute))
// Identical geometry for the portable game and the static site. The web build
// downloads the stage and two levels of campus detail independently.
const bundle={garage:{},fleet:{},valley:{},base:{},detail:{},giza:{},london:{},kamakura:{}}
bundle.valley['horizon.webp']=read('campus/sky/day.webp')
bundle.valley['overcast.webp']=read('campus/sky/snow.webp')
for(const [key,bytes] of Object.entries(assets)){
  if(key==='CliffN.jpg')continue
  if(/^car[3-6]\.glb\.gz$/.test(key)){bundle.fleet[key]=bytes;continue}
  const destination={'Giza.glb.gz':'giza','BigBen.glb.gz':'london','Pagoda.glb.gz':'kamakura'}[key]
  if(destination){bundle[destination][key]=bytes;continue}
  const group=/^(heights|Cliff|Grass|Gravel|Meadow|Oak|Pine|Rock|forest)/.test(key)?'valley':'garage'
  bundle[group][key]=bytes
}
for(const name of ['campus.glb','lighting.gz','trees.webp','trees.json','district.bin','district.webp','roads.webp','streetlights.bin','architecture.gz','understory.bin','understory.webp','sunlight.gz',...['sky','surface'].flatMap(dir=>ls('campus/'+dir).filter(f=>f.endsWith('.webp')).map(f=>dir+'/'+f))]){
  const key=name==='campus.glb'?name+'.gz':name
  const bytes=read('campus/'+name)
  const part=/architecture|understory|sunlight/.test(key)?'detail':'base'
  bundle[part][key]=name==='campus.glb'?gzipSync(bytes,{level:7}):bytes
}
function archive(files){
  const table=Object.entries(files).map(([key,buf])=>[key,buf.length])
  const head=Buffer.from(JSON.stringify(table)+'\n')
  return Buffer.concat([head,...Object.values(files)])
}
const faces=[['barlow-condensed',800,'italic'],['barlow',900,'italic'],['barlow',600,'normal'],['barlow',700,'italic']]
const fonts=faces.map(([name,w,style])=>{
  const path='node_modules/@fontsource/'+name+'/files/'+name+'-latin-'+w+'-'+style+'.woff2'
  return '@font-face{font-family:'+name+';src:url(data:font/woff2;base64,'+base64(read(path))+') format("woff2");font-weight:'+w+';font-style:'+style+';font-display:swap}'
}).join('\n')
const result=await build({entryPoints:['src/main.js'],bundle:true,write:false,minify:true,format:'iife',target:['chrome100','safari16.4'],legalComments:'inline'})
let licenses=['three/LICENSE','@fontsource/barlow/LICENSE','@fontsource/barlow-condensed/LICENSE'].map(x=>read('node_modules/'+x,'utf8')).join('\n')

licenses+='\n'+['LICENSE','LICENSES/CC-BY-SA-4.0.txt','LICENSES/Apache-2.0.txt','NOTICE.md'].map(n=>read('campus/'+n,'utf8')).join('\n')
licenses+='\n'+['Vehicle-Credits.md','Lamborghini-Credits.md'].map(n=>read('design/'+n,'utf8')).join('\n')
const baseHTML=read('src/game.html','utf8').replace('/*styles*/',()=>fonts+'\n'+read('src/style.css','utf8'))
function html(campus){
 return baseHTML.replace('<!--game-->',()=>'<script>window.SITE='+JSON.stringify(campus)+';</script>\n<script>'+result.outputFiles[0].text+'</script>\n<!--\n'+licenses.replaceAll('-->','-- >')+'\n-->')
}
mkdirSync('../docs',{recursive:true})
write('../docs/.nojekyll','')
const offline={},site={}
for(const [key,files] of Object.entries(bundle)){
 const blob=archive(files),name='yungu-'+key+'.bin'
 offline[key]={packed:base64(blob)}
 site[key]={url:name+'?v='+createHash('sha256').update(blob).digest('hex').slice(0,12),size:blob.length}
 write('../docs/'+name,blob)
}
write('../docs/index.html',html(site))
if(!process.argv.includes('--online-only'))write('../index.html',html(offline))
console.log('Built Yungu race. MiB per archive',Object.fromEntries(Object.entries(site).map(([name,f])=>[name,(f.size/1048576).toFixed(2)])))
