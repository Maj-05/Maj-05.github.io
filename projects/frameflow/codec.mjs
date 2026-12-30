const bytes = (...values) => Uint8Array.of(...values)
const word = n => bytes(n>>>24,n>>>16,n>>>8,n)
const short = n => bytes(n>>>8,n)
const ascii = s => new TextEncoder().encode(s)
const signature = bytes(137,80,78,71,13,10,26,10)
const table = Uint32Array.from({length:256}, (_,n)=>{
  for(let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xedb88320:0)
  return n
})
function crc(...parts){
  let c=-1
  for(const part of parts) for(const b of part) c=(c>>>8)^table[(c^b)&255]
  return ~c>>>0
}
function check(ok,msg='PNG 数据无效'){
  if(!ok) throw Error(msg)
}
export function bounds(w,h,count){
  check(Number.isInteger(count)&&count>=1&&count<=60,'请选择 1–60 帧')
  check([w,h].every(x=>Number.isInteger(x)&&x>=1&&x<=2048)&&w*h*count<=12000000,'超出像素或边长限制')
}
export function inspect(data,count){
  const view=new DataView(data.buffer,data.byteOffset,data.length)
  check(signature.every((v,i)=>data[i]===v))
  let w,h,seen=false,parts=0
  for(let i=8;i+12<=data.length;){
    const size=view.getUint32(i), end=i+8+size
    check(++parts<=4096&&end+4<=data.length)
    const name=String.fromCharCode(...data.subarray(i+4,i+8))
    check(crc(data.subarray(i+4,end))===view.getUint32(end))
    check(!['acTL','fcTL','fdAT'].includes(name),'请使用静态 PNG 帧')
    if(i===8){
      check(name==='IHDR'&&size===13)
      w=view.getUint32(16)
      h=view.getUint32(20)
      bounds(w,h,count)
    }else check(name!=='IHDR')
    if(name==='IDAT') seen=true
    if(name==='IEND'){
      check(size===0&&seen&&end+4===data.length)
      return [w,h]
    }
    i=end+4
  }
  throw Error('PNG 不完整')
}
function chunk(name,...parts){
  const key=ascii(name)
  return [word(parts.reduce((s,p)=>s+p.length,0)),key,...parts,word(crc(key,...parts))]
}
async function compress({data,width,height}){
  const stride=width*4
  const raw=new Uint8Array((stride+1)*height)
  for(let y=0;y<height;y++)
    raw.set(data.subarray(stride*y,stride*(y+1)),(stride+1)*y+1)
  const stream=new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}
function validate(frames){
  const {width:w,height:h}=frames[0]?.image||{}
  bounds(w,h,frames.length)
  for(const {image,ms} of frames){
    check(image.width===w&&image.height===h&&image.data.length===w*h*4,'尺寸不一致')
    check(Number.isInteger(ms)&&ms>=20&&ms<=5000,'时长须为 20–5000 的整数')
  }
}
function limited(parts,type){
  const blob=new Blob(parts,{type})
  check(blob.size<=48*1024**2,'输出超过 48 MiB')
  return blob
}
export async function png(frames,loop=true){
  validate(frames)
  const {width:w,height:h}=frames[0].image
  const parts=[signature,...chunk('IHDR',word(w),word(h),bytes(8,6,0,0,0))]
  let seq=0
  if(frames.length>1) parts.push(...chunk('acTL',word(frames.length),word(loop?0:1)))
  for(const {image,ms} of frames){
    // Full-frame SOURCE replaces transparent pixels as well.
    if(frames.length>1) parts.push(...chunk('fcTL',word(seq++),word(w),word(h),word(0),word(0),short(ms),short(1000),bytes(0,0)))
    const data=await compress(image)
    parts.push(...(seq<=1?chunk('IDAT',data):chunk('fdAT',word(seq++),data)))
  }
  return limited([...parts,...chunk('IEND')],'image/png')
}
const le=n=>word(n).reverse(), small=n=>short(n).reverse()
export const filename=i=>'frame-'+String(i+1).padStart(3,'0')+'.png'
export async function zip(frames){
  validate(frames)
  const files=[],directory=[]
  let offset=0
  for(const [i,frame] of frames.entries()){
    const data=new Uint8Array(await (await png([frame])).arrayBuffer())
    const name=ascii(filename(i))
    // Stored ZIP entries, DOS epoch, ASCII names only.
    const info=[small(20),le(0),small(0),small(33),le(crc(data)),le(data.length),le(data.length),small(name.length),small(0)]
    files.push(le(0x04034b50),...info,name,data)
    directory.push(le(0x02014b50),small(20),...info,le(0),small(0),le(0),le(offset),name)
    offset+=30+name.length+data.length
  }
  const count=small(frames.length)
  return limited([...files,...directory,le(0x06054b50),le(0),count,count,le(directory.reduce((n,p)=>n+p.length,0)),le(offset),small(0)],'application/zip')
}
