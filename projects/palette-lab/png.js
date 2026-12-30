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
  if(!ok) throw Error('文件损坏或格式不支持，请使用非交错、支持的位深的静态 PNG')
}
async function decode(file){
  if(file.size>8388608) throw Error('文件超过 8 MiB')
  const buf=await file.arrayBuffer(), data=new Uint8Array(buf), view=new DataView(buf)
  check(signature.every((v,i)=>data[i]===v))
  let w,h,bpp,depth,type,table,alpha,end=false,closed=false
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
      depth=data[i+16]
      type=data[i+17]
      check(!data.slice(i+18,i+21).some(Boolean))
      check(depth===16 ? [0,2,4,6].includes(type) : type===0||type===3 ? [1,2,4,8].includes(depth) : [2,4,6].includes(type)&&depth===8)
      bpp=[1,0,3,1,2,0,4][type]*(depth===16?2:1)
    }else if(tag==='IDAT'){
      check(!closed && (type!==3||table))
      parts.push(data.subarray(i+8,stop))
    }else{
      if(parts.length)closed=true
      const bytes=data.subarray(i+8,stop)
      if(tag==='PLTE'){
        check(!closed&&!table&&!alpha&&[2,3,6].includes(type))
        check(size>0&&size%3===0&&size<=3*(1<<Math.min(depth,8)))
        table=bytes
      }else if(tag==='tRNS'){
        check(!closed&&!alpha)
        if(type===3)check(table&&size>0&&size<=table.length/3)
        else{
          check((type===0&&size===2)||(type===2&&size===6))
          for(let j=i+8;j<stop;j+=2)check(view.getUint16(j)<(1<<depth))
        }
        alpha=bytes
      }else if(tag==='IEND'){check(!size&&stop+4===data.length);end=true}
      else check(/^[a-z]/.test(tag)&&!['acTL','fcTL','fdAT'].includes(tag))
    }
    i=stop+4
  }
  check(end&&parts.length)
  const stride=Math.ceil(w*bpp*Math.min(depth,8)/8)+1, raw=new Uint8Array(stride*h)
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
  const samples=new DataView(raw.buffer)
  const narrow=value=>Math.round(value/257)
  let j=0
  for(let y=0;y<h;y++){
    const f=raw[y*stride]
    check(f<=4)
    for(let x=0;x<stride-1;x++){
      const i=y*stride+1+x
      const a=x>=bpp?raw[i-bpp]:0,b=y?raw[i-stride]:0,c=x>=bpp&&y?raw[i-stride-bpp]:0
      const da=Math.abs(b-c),db=Math.abs(a-c),dc=Math.abs(a+b-2*c)
      const paeth=da<=db&&da<=dc?a:db<=dc?b:c
      raw[i]+=f===0?0:f===1?a:f===2?b:f===3?(a+b)>>1:paeth
    }
    // Filters operate on packed bytes. Each row restarts at the high bit.
    const row=y*stride+1, mask=(1<<depth)-1
    for(let x=0;x<w;x++){
      const i=row+x*bpp
      if(depth===16){
        const gray=type===0||type===4
        const r=samples.getUint16(i)
        const g=gray?r:samples.getUint16(i+2)
        const b=gray?r:samples.getUint16(i+4)
        // Match the original big-endian bytes before rounding any channel.
        const hidden=alpha&&alpha.every((v,k)=>raw[i+k]===v)
        p[j++]=narrow(r);p[j++]=narrow(g);p[j++]=narrow(b)
        p[j++]=type===4||type===6?narrow(samples.getUint16(i+bpp-2)):hidden?0:255
      }else if(type===0||type===3){
        const sample=(raw[row+(x*depth>>3)]>>(8-depth-x*depth%8))&mask
        if(type===3){
          const t=sample*3
          check(t<table.length)
          p[j++]=table[t];p[j++]=table[t+1];p[j++]=table[t+2]
          p[j++]=alpha?.[sample]??255
        }else{
          const gray=sample*255/mask
          p[j++]=gray;p[j++]=gray;p[j++]=gray
          p[j++]=sample===alpha?.[1]?0:255
        }
      }else if(type===4){
        p[j++]=raw[i];p[j++]=raw[i];p[j++]=raw[i];p[j++]=raw[i+1]
      }else{
        p[j++]=raw[i];p[j++]=raw[i+1];p[j++]=raw[i+2]
        const hidden=alpha&&raw[i]===alpha[1]&&raw[i+1]===alpha[3]&&raw[i+2]===alpha[5]
        p[j++]=type===6?raw[i+3]:hidden?0:255
      }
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
if(typeof module!=='undefined') module.exports={decode,chunk,signature}
