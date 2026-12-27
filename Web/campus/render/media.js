// Local adapter for the upstream rendering modules, used for both static and offline builds.
let store
export function useCampusAssets(resources){store=resources}
export function asset(name){
  if (!store) return new URL('campus/'+name,document.baseURI).href
  if (!store.has(name)) throw new Error('校园文件缺失 '+name)
  return store.get(name)
}
export async function readGrid(name){
  const response=await fetch(asset(name+'.gz'))
  if (!response.ok) throw Error('无法加载 '+name)
  const bytes=new Uint8Array(await response.arrayBuffer())
  if(bytes[0]!==31||bytes[1]!==139)return bytes
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
