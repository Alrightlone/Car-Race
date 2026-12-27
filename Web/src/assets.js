import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

export async function loadAssets(progress) {
  const packed=window.PACK, images={}, models={}, data={}
  const loader=new GLTFLoader(), textureLoader=new T.TextureLoader()
  let ready=0
  const keys=Object.keys(packed)
  await Promise.all(keys.map(async key=>{
    let raw=packed[key]
    if(key.endsWith('.gz')){
      const bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0))
      const buf=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      if(key==='heights.gz')data.heights=new Int16Array(buf)
      else if(key==='track.gz')data.route=JSON.parse(new TextDecoder().decode(buf))
      else models[key.split('.')[0]]=(await loader.parseAsync(buf,'')).scene
    } else {
      const map=await textureLoader.loadAsync(raw)
      const k=key.split('.')[0]
      if(!/Tarmac[NR]|CliffN/.test(k))map.colorSpace=T.SRGBColorSpace
      map.wrapS=map.wrapT=T.RepeatWrapping
      map.anisotropy=/Tarmac/.test(k)?8:4
      images[k]=map
    }
    delete packed[key]
    progress(++ready/keys.length)
  }))
  return {...data,images,models}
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
