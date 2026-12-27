// Geometry shared by the race-only scenery filter and the offline mesh check.
// Only these movable / instanced groups participate. Architecture, bridge
// meshes and the inscription garden are always retained.
export function propMargin(name) {
  if (name === '花境与低矮灌木') return 1.45
  if (/^(Timber[ _]bench|Bollard)/.test(name)) return .65
  if (/^(Trunks|Flared[ _]lamp|Street[ _]light|Camphor|Elm|Plane[ _]\||Zelkova|Myrtle|Osmanthus|Salix|Photinia|Redwood)/.test(name)) return 1.3
  return null
}

// Index overlapping route segments once. Each is a swept disc whose radius
// varies linearly from one sample to the next, including the closing segment.
export function makeCorridor(track) {
  const grid = new Map()
  const cell = 8, pad = 2
  const key = (i,j) => i*65536+j
  const tile = value => Math.floor(value/cell)
  const {points,widths} = track
  for (let i=0; i<points.length; i++) {
    const j=(i+1)%points.length, a=points[i], b=points[j]
    const dx=b.x-a.x, dz=b.z-a.z, w=widths[i], dw=widths[j]-w
    const seg={x:a.x,z:a.z,dx,dz,w,dw,k:dx*dx+dz*dz-dw*dw}
    const r=Math.max(w,widths[j])+pad
    const east=tile(Math.max(a.x,b.x)+r),south=tile(Math.max(a.z,b.z)+r)
    for(let u=tile(Math.min(a.x,b.x)-r);u<=east;u++){
      for(let v=tile(Math.min(a.z,b.z)-r);v<=south;v++){
        const id=key(u,v)
        if(!grid.has(id))grid.set(id,[])
        grid.get(id).push(seg)
      }
    }
  }
  return function inside(x,z,margin=0) {
    const u=tile(x),v=tile(z)
    const n=Math.max(0,Math.ceil((margin-pad)/cell))
    for(let i=u-n;i<=u+n;i++)for(let j=v-n;j<=v+n;j++){
      const list=grid.get(key(i,j))
      if(!list)continue
      for(const s of list){
        const a=x-s.x, b=z-s.z, r=s.w+margin
        // Minimise squared distance minus squared radius along the segment.
        // Adjacent segments also test each endpoint, even for a zero-length span.
        if(r>=0&&a*a+b*b<=r*r)return true
        if(s.k<=0)continue
        const t=(a*s.dx+b*s.dz+r*s.dw)/s.k
        if(t<=0||t>=1)continue
        const h=r+t*s.dw
        if(h>=0&&(a-t*s.dx)**2+(b-t*s.dz)**2<=h*h)return true
      }
    }
    return false
  }
}
