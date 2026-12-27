import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

// Identical byte archives in the portable HTML and the split web build.
const campusFiles=new Map(),transfers=new Map()
async function unpack(src){
  let bytes
  if(src.packed){
    const binary=atob(src.packed)
    bytes=new Uint8Array(binary.length)
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i)
  }else{
    const response=await fetch(src.url)
    if(!response.ok)throw Error('下载资源失败 '+response.status)
    const reader=response.body.getReader()
    bytes=new Uint8Array(src.size)
    let offset=0
    for(;;){
      const {value,done}=await reader.read()
      if(done)break
      bytes.set(value,offset);offset+=value.length
      src.update(offset/src.size)
    }
    if(offset!==src.size)throw Error('资源下载不完整')
  }
  let pos=bytes.indexOf(10)+1
  const entries=JSON.parse(new TextDecoder().decode(bytes.subarray(0,pos)))
  const files={}
  for(const [key,len] of entries){
    const type=key.endsWith('webp')?'image/webp':key.endsWith('jpg')?'image/jpeg':'application/octet-stream'
    files[key]=new Blob([bytes.subarray(pos,pos+len)],{type})
    pos+=len
  }
  if(pos!==bytes.byteLength)throw Error('资源包长度异常')
  delete src.packed
  src.update(1)
  return files
}
function transfer(part,progress){
  const src=window.SITE[part]
  src.update=x=>{src.percent=x;progress(x)}
  src.update(src.percent||0)
  if(!transfers.has(part)){
    transfers.set(part,unpack(src).catch(e=>{transfers.delete(part);src.percent=0;throw e}))
  }
  return transfers.get(part)
}
export async function loadAssets(progress,part='start',result={images:{},models:{}}) {
  // New cars have their own cache key. Load them alongside the original garage.
  if(part==='start'){
    const fractions=[0,0]
    await Promise.all(['garage','fleet'].map((key,i)=>loadAssets(v=>{
      fractions[i]=v;progress((fractions[0]+fractions[1])*.5)
    },key,result)))
    return result
  }
  const packed=await transfer(part,p=>progress(.85*p))
  const {images,models}=result
  const loader=new GLTFLoader(), textureLoader=new T.TextureLoader()
  let ready=0
  const keys=Object.keys(packed)
  await Promise.all(keys.map(async key=>{
    const file=packed[key]
    if(key.endsWith('.gz')){
      const buf=await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      if(key==='heights.gz')result.heights=new Int16Array(buf)
      else if(key==='yungu.gz')result.campus=JSON.parse(new TextDecoder().decode(buf))
      else if(key==='track.gz')result.route=JSON.parse(new TextDecoder().decode(buf))
      else models[key.split('.')[0]]=(await loader.parseAsync(buf,'')).scene
    }else{
      const raw=URL.createObjectURL(file)
      const map=await textureLoader.loadAsync(raw)
      const k=key.split('.')[0]
      if(!/Tarmac[NR]/.test(k))map.colorSpace=T.SRGBColorSpace
      map.wrapS=map.wrapT=T.RepeatWrapping
      map.anisotropy=/Tarmac/.test(k)?8:4
      images[k]=map
      if(k!=='aerial'&&!k.startsWith('preview'))URL.revokeObjectURL(raw)
    }
    progress(.85+.15*(++ready/keys.length))
  }))
  return result
}
export function warmCampus(){
  if(window.SITE.base.url)transfer('base',()=>{}).catch(()=>{})
}
export async function loadCampus(hd,progress){
  let base=0,details=0
  const update=()=>progress(hd?base*.57+details*.43:base)
  function store(entries){
    for(const [key,file] of Object.entries(entries)){
      if(!campusFiles.has(key))campusFiles.set(key,URL.createObjectURL(file))
    }
  }
  await Promise.all([transfer('base',p=>{base=p;update()}).then(store),hd&&transfer('detail',p=>{details=p;update()}).then(store)])
  return campusFiles
}
export function canvasTexture(w,h,draw){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  draw(canvas.getContext('2d'),w,h)
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}
export function random(seed=247) {
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
}

