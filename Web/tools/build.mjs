import {build} from 'esbuild'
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
assets['track.gz']=base64(gzipSync(JSON.stringify(data)))
assets['heights.gz']=base64(gzipSync(Buffer.from(heights.buffer)))
for(let f of ls('assets')){
  if(f.endsWith('.glb')) assets[f+'.gz']=base64(gzipSync(read('assets/'+f),{level:6}))
  if(/\.(jpg|webp)$/.test(f)) assets[f]='data:image/'+(f.endsWith('.jpg')?'jpeg':'webp')+';base64,'+base64(read('assets/'+f))
}
const faces=[['barlow-condensed',800,'italic'],['barlow',900,'italic'],['barlow',600,'normal'],['barlow',700,'italic']]
const fonts=faces.map(([name,w,style])=>{
  const path='node_modules/@fontsource/'+name+'/files/'+name+'-latin-'+w+'-'+style+'.woff2'
  return '@font-face{font-family:'+name+';src:url(data:font/woff2;base64,'+base64(read(path))+') format("woff2");font-weight:'+w+';font-style:'+style+';font-display:swap}'
}).join('\n')
const result=await build({entryPoints:['src/main.js'],bundle:true,write:false,minify:true,format:'iife',target:['chrome100','safari16.4'],legalComments:'inline'})
let licenses=['three/LICENSE','@fontsource/barlow/LICENSE','@fontsource/barlow-condensed/LICENSE'].map(x=>read('node_modules/'+x,'utf8')).join('\n')
let html=read('src/game.html','utf8').replace('/*styles*/',()=>fonts+'\n'+read('src/style.css','utf8')).replace('<!--game-->',()=>'<script>window.PACK='+JSON.stringify(assets)+';<\/script>\n<script>'+result.outputFiles[0].text+'<\/script>\n<!--\n'+licenses+'\n-->')
write('../index.html',html)
// Publish only the playable artifact from main:/docs. Keep the desktop file portable.
mkdirSync('../docs',{recursive:true})
write('../docs/.nojekyll','')
write('../docs/index.html',html)
console.log('Built index.html and docs/index.html', (Buffer.byteLength(html)/1048576).toFixed(2),'MiB each')
