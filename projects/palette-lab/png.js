const signature=new Uint8Array([137,80,78,71,13,10,26,10])
const crcTable=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xedb88320:0)
  return n
})
function crc(bytes){
  let n=-1
  for(const b of bytes) n=crcTable[(n^b)&255]^(n>>>8)
  return ~n>>>0
}
function check(ok){
  if(!ok) throw Error('文件损坏或格式不支持，请使用非交错 8 位 RGB / RGBA PNG')
}
async function decode(file){
  if(file.size>8388608) throw Error('文件超过 8 MiB')
  const buf=await file.arrayBuffer(), data=new Uint8Array(buf), view=new DataView(buf)
  check(signature.every((v,i)=>data[i]===v))
  let w,h,bpp,end=false
  const parts=[]
  for(let i=8,k=0;i<data.length;){
    check(++k<=4096 && i+12<=data.length)
    const size=view.getUint32(i), stop=i+8+size
    check(stop+4<=data.length && crc(data.subarray(i+4,stop))===view.getUint32(stop))
    const tag=String.fromCharCode(...data.subarray(i+4,i+8))
    if(k===1){
      check(tag==='IHDR'&&size===13)
      w=view.getUint32(i+8); h=view.getUint32(i+12)
      if(!w||!h||w>2048||h>2048||w*h>1048576) throw Error('单边限 2048 px，总计限 1,048,576 像素')
      check(data[i+16]===8 && [2,6].includes(data[i+17]) && !data.slice(i+18,i+21).some(Boolean))
      bpp=data[i+17]===2?3:4
    }else if(tag==='IDAT') parts.push(data.subarray(i+8,stop))
    else if(tag==='IEND'){check(!size&&stop+4===data.length);end=true}
    else check(tag==='PLTE'||(/^[a-z]/.test(tag)&&!['tRNS','acTL','fcTL','fdAT'].includes(tag)))
    i=stop+4
  }
  check(end&&parts.length)
  const stride=w*bpp+1, raw=new Uint8Array(stride*h)
  const reader=new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate')).getReader()
  let used=0
  while(true){
    const {done,value}=await reader.read()
    if(done) break
    if(used+value.length>raw.length){await reader.cancel();check(false)}
    raw.set(value,used);used+=value.length
  }
  check(used===raw.length)
  const p=new Uint8ClampedArray(w*h*4)
  let j=0
  for(let y=0;y<h;y++){
    const f=raw[y*stride]
    check(f<=4)
    for(let x=0;x<w*bpp;x++){
      const i=y*stride+1+x
      const a=x>=bpp?raw[i-bpp]:0,b=y?raw[i-stride]:0,c=x>=bpp&&y?raw[i-stride-bpp]:0
      const da=Math.abs(b-c),db=Math.abs(a-c),dc=Math.abs(a+b-2*c)
      const paeth=da<=db&&da<=dc?a:db<=dc?b:c
      raw[i]+=f===0?0:f===1?a:f===2?b:f===3?(a+b)>>1:paeth
      p[j++]=raw[i]
      if(bpp===3&&x%3===2)p[j++]=255
    }
  }
  return {w,h,p}
}
function chunk(tag,bytes=new Uint8Array()){
  const a=new Uint8Array(bytes.length+12), v=new DataView(a.buffer)
  v.setUint32(0,bytes.length)
  a.set(new TextEncoder().encode(tag),4)
  a.set(bytes,8)
  v.setUint32(a.length-4,crc(a.subarray(4,-4)))
  return a
}
async function encode({w,h},p){
  const head=new Uint8Array(13), v=new DataView(head.buffer)
  v.setUint32(0,w);v.setUint32(4,h);head.set([8,6],8)
  const rows=new Uint8Array((4*w+1)*h)
  for(let y=0;y<h;y++)rows.set(p.subarray(y*w*4,(y+1)*w*4),y*(4*w+1)+1)
  const stream=new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'))
  return new Blob([signature,chunk('IHDR',head),chunk('IDAT',new Uint8Array(await new Response(stream).arrayBuffer())),chunk('IEND')],{type:'image/png'})
}
