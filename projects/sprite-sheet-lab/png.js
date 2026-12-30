// Preserve straight alpha, including RGB under fully transparent pixels.
const u32=n=>new Uint8Array([n>>>24,n>>>16,n>>>8,n])
const signature=new Uint8Array([137,80,78,71,13,10,26,10])
const table=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++) n=n&1?0xedb88320^(n>>>1):n>>>1
  return n
})
function crc(bytes){
  let n=-1
  for(const b of bytes)n=table[(n^b)&255]^(n>>>8)
  return (~n)>>>0
}
function chunk(name,data){
  const bytes=new Uint8Array(4+data.length)
  bytes.set(new TextEncoder().encode(name))
  bytes.set(data,4)
  return new Blob([u32(data.length),bytes,u32(crc(bytes))])
}
async function pixels(file,w,h){
  const buffer=await file.arrayBuffer(), view=new DataView(buffer)
  const blocks=[]
  let end=false
  for(let i=8;i<buffer.byteLength;){
    const n=view.getUint32(i),type=view.getUint32(i+4)
    check(n<=buffer.byteLength-i-12&&crc(new Uint8Array(buffer,i+4,n+4))===view.getUint32(i+8+n),'PNG 校验失败')
    check(type!==0x6163544c,'请先把动画 PNG 转为静态帧')
    if(type===0x49444154){
      check(blocks.length<16384,'PNG 数据块过多')
      blocks.push(new Uint8Array(buffer,i+8,n))
    }
    i+=n+12
    if(type===0x49454e44){end=n===0&&i===buffer.byteLength;break}
  }
  check(end&&blocks.length,'PNG 结构不完整')
  if(view.getUint8(24)!==8||view.getUint8(25)!==6||view.getUint8(28)!==0)return null
  const stride=w*4+1, bytes=new Uint8Array(h*stride)
  const stream=new Blob(blocks).stream().pipeThrough(new DecompressionStream('deflate'))
  let offset=0
  for await(const block of stream){
    check(offset+block.length<=bytes.length,'解压尺寸异常')
    bytes.set(block,offset);offset+=block.length
  }
  check(offset===bytes.length,'像素数据不完整')
  for(let row=0;row<bytes.length;row+=stride){
    const f=bytes[row]
    check(f<=4,'PNG 滤镜无效')
    for(let j=row+1;f&&j<row+stride;j++){
      const a=j>row+4?bytes[j-4]:0,b=row?bytes[j-stride]:0,c=row&&j>row+4?bytes[j-stride-4]:0
      const pa=Math.abs(b-c),pb=Math.abs(a-c),pc=Math.abs(a+b-2*c)
      bytes[j]+=f===1?a:f===2?b:f===3?(a+b)>>1:pa<=pb&&pa<=pc?a:pb<=pc?b:c
    }
  }
  return bytes
}
function assemble({split,images,k,grid}){
  const {x,y,boxes}=grid,w=split?x:grid.w,h=split?y:grid.h
  const raw=new Uint8Array((4*w+1)*h)
  images.forEach((frame,i)=>{
    const [a,b]=boxes[split?k-1:i]
    const source=frame.raw||ctx(frame).getImageData(0,0,frame.width,frame.height).data
    const pad=frame.raw?1:0
    for(let j=0;j<y;j++){
      const start=(j+(split?b:0))*(4*frame.width+pad)+pad+(split?4*a:0)
      raw.set(source.subarray(start,start+4*x),(j+(split?0:b))*(4*w+1)+1+(split?0:4*a))
    }
  })
  return {w,h,raw}
}
async function encode(state){
  const {w,h,raw}=assemble(state)
  const stream=new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))
  const compressed=new Uint8Array(await new Response(stream).arrayBuffer())
  return new Blob([signature,chunk('IHDR',new Uint8Array([...u32(w),...u32(h),8,6,0,0,0])),
    chunk('IDAT',compressed),chunk('IEND',[])],{type:'image/png'})
}
