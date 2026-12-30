const hex = n => '#' + n.toString(16).padStart(6,'0').toUpperCase()
const key = (p,i) => p[i]*65536+p[i+1]*256+p[i+2]
function count(p){
  const counts=new Map()
  let total=0
  for(let i=0;i<p.length;i+=4){
    if(!p[i+3]) continue
    const c=key(p,i)
    counts.set(c,(counts.get(c)||0)+1)
    if(counts.size>65536) throw Error('颜色超过 65,536 种')
    total++
  }
  if(!total) throw Error('图像完全透明')
  return {total,rows:[...counts].sort(([a,x],[b,y])=>y-x||a-b)}
}
function mapPixels(p,palette){
  if(!palette.length||palette.length>16||palette.some(c=>!/^#[\da-f]{6}$/i.test(c))) throw Error('需要 1–16 个 #RRGGBB 颜色')
  const colors=palette.map(c=>c.slice(1).match(/../g).map(s=>parseInt(s,16)))
  const out=p.slice(), cache=new Map()
  for(let i=0;i<p.length;i+=4){
    if(!p[i+3]) continue
    const c=key(p,i)
    if(!cache.has(c)){
      let best=Infinity
      for(const rgb of colors){
        const d=(rgb[0]-p[i])**2+(rgb[1]-p[i+1])**2+(rgb[2]-p[i+2])**2
        if(d<best){best=d;cache.set(c,rgb)}
      }
    }
    out.set(cache.get(c),i)
  }
  return out
}
if(typeof module!=='undefined') module.exports={count,mapPixels}
