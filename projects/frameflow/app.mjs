import {setDefault,setFrame} from './timing.mjs'
import {coverage,maskedPixels} from './circle.mjs'
import {inspect,png,zip,filename} from './codec.mjs'

const $=id=>document.getElementById(id)
let frames=[],index=0,timer=null,busy=false
const current=()=>frames[index]
const pad=n=>String(n+1).padStart(2,'0')

function message(text,error=false){
  $('status').className=error?'error':''
  $('status').textContent=text
}
function show(i){
  index=i
  const {image,ms}=current()
  const canvas=$('screen')
  if(canvas.width!==image.width||canvas.height!==image.height){
    canvas.width=image.width
    canvas.height=image.height
  }
  canvas.getContext('2d').putImageData(image,0,0)
  $('position').textContent=pad(i)+' / '+frames.length
  $('delay').value=ms
  $('resetDelay').disabled=!current().custom
  $('mode').textContent=current().custom?'独立时长':'跟随默认'
  Array.from($('rows').children).forEach((row,n)=>{
    row.classList.toggle('active',i===n)
    row.firstChild.setAttribute('aria-pressed',i===n)
  })
}
let defaultMs=100,deadline=0,remaining=null
function stop(){
  clearTimeout(timer)
  timer=null
  remaining=null
  $('play').textContent='播放'
}
function pause(){
  if(timer===null) return
  const left=Math.max(0,deadline-performance.now())
  stop()
  remaining=left
  $('play').textContent='继续'
}
function tick(){
  timer=setTimeout(()=>{
    if(!$('loop').checked&&index===frames.length-1) return stop()
    show((index+1)%frames.length)
    // Compensate for rendering overhead without skipping frames after a stall.
    deadline+=current().ms
    if(deadline<=performance.now()) deadline=performance.now()+current().ms
    tick()
  },Math.max(0,deadline-performance.now()))
}
function resume(){
  $('play').textContent='暂停'
  deadline=performance.now()+(remaining??current().ms)
  remaining=null
  tick()
}
$('play').onclick=()=>{
  if(timer!==null) return pause()
  if(remaining===null&&index===frames.length-1) show(0)
  resume()
}
function timingChanged(){
  stop()
  summary()
  show(index)
  message('时长已更新')
}
for(const id of ['delay','defaultDelay']){
  const field=$(id)
  field.onfocus=pause
  field.onchange=()=>{
    if(!field.validity.valid){
      field.value=id==='delay'?current().ms:defaultMs
      return message('请输入 20–5000 之间的整数毫秒，已恢复原值。',true)
    }
    if(id==='delay') setFrame(current(),field.valueAsNumber,defaultMs)
    else{
      defaultMs=field.valueAsNumber
      setDefault(frames,defaultMs)
    }
    timingChanged()
  }
}
$('resetDelay').onclick=()=>{
  setFrame(current(),null,defaultMs)
  timingChanged()
  $('delay').focus()
}
function summary(){
  $('total').textContent=frames.length+' 帧 · '+frames.reduce((n,f)=>n+f.ms,0)+' ms'
  document.querySelectorAll('.row small').forEach((el,i)=>el.textContent=frames[i].ms+' ms'+(frames[i].custom?' · 独立':''))
}
function select(i){
  stop()
  show(i)
  const box=$('rows'),row=box.children[i]
  const top=row.getBoundingClientRect().top-box.getBoundingClientRect().top
  if(top<0||top+row.offsetHeight>box.clientHeight) box.scrollTop+=top
}
$('prev').onclick=()=>select((index+frames.length-1)%frames.length)
$('next').onclick=()=>select((index+1)%frames.length)

function render(i,focus=false){
  stop()
  const many=frames.length>1
  for(const id of ['play','next','prev','animation']) $(id).disabled=!many
  $('rows').replaceChildren()
  frames.forEach(({name,image},n)=>{
    const row=document.createElement('div')
    row.className='row'
    function action(text,label,fn,disabled=false){
      const b=document.createElement('button')
      b.textContent=text
      b.setAttribute('aria-label',label+' 第 '+(n+1)+' 帧')
      b.disabled=disabled
      b.onclick=fn
      row.append(b)
      return b
    }
    const pick=action(pad(n),name,()=>select(n))
    pick.className='pick'
    const thumb=document.createElement('canvas')
    thumb.width=image.width
    thumb.height=image.height
    thumb.getContext('2d').putImageData(image,0,0)
    const title=document.createElement('span')
    title.textContent=name
    title.title=name
    title.append(document.createElement('small'))
    pick.append(thumb,title)
    function move(to){
      ;[frames[to],frames[n]]=[frames[n],frames[to]]
      render(to,true)
      message('已移至第 '+(to+1)+' 帧')
    }
    action('↑','上移',()=>move(n-1),n===0)
    action('↓','下移',()=>move(n+1),n===frames.length-1)
    action('×','删除',()=>{
      const chosen=current()
      frames.splice(n,1)
      render(frames.includes(chosen)?frames.indexOf(chosen):Math.min(n,frames.length-1),true)
      message('已删除第 '+(n+1)+' 帧')
    },!many)
    $('rows').append(row)
  })
  $('size').textContent=frames[0].image.width+' × '+frames[0].image.height+' px'
  summary()
  select(i)
  if(focus) $('rows').children[i].firstChild.focus()
}
function updateMask(list){
  const {width,height}=list[0].original
  const mask=$('circle').checked ? coverage(width,height) : null
  for(const frame of list){
    frame.image=mask
      ? new ImageData(maskedPixels(frame.original.data,mask),width,height)
      : frame.original
  }
}
$('circle').onchange=()=>{
  updateMask(frames)
  render(index)
  message($('circle').checked?'已应用居中内接圆，画布尺寸不变。':'已恢复原图。')
}
function replace(next){
  for(const frame of next) frame.original=frame.image
  updateMask(next)
  frames=next
  render(0)
}
function sample(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const c=canvas.getContext('2d')
  replace(Array.from({length:12},(_,i)=>{
    c.resetTransform()
    c.clearRect(0,0,256,256)
    c.translate(128,128)
    c.rotate(i*Math.PI/6)
    for(let j=0;j<8;j++){
      c.fillStyle=['#cbff59','#ff996e','#92dbff','#fff6d7'][j%4]
      c.beginPath()
      c.roundRect(-14,36+8*Math.sin(i*Math.PI/6+j),28,63-j*4,14)
      c.fill()
      c.rotate(Math.PI/4)
    }
    return {image:c.getImageData(0,0,256,256),name:'风轮 '+pad(i),ms:defaultMs}
  }))
  message('示例「风轮」已就绪。点击帧名可调整该帧时长。')
}
$('sample').onclick=sample
sample()

// Serialize import and export. A failed decode never commits a partial list.
async function run(work){
  if(busy) return
  const playing=timer!==null
  pause()
  busy=$('desk').disabled=true
  message('正在本机处理…')
  try{
    await work()
  }catch(err){
    message('操作失败，序列保留。'+err.message,true)
    if(playing) resume()
  }finally{
    busy=$('desk').disabled=false
  }
}
$('open').onclick=()=>$('files').click()
$('files').onchange=()=>{
  const files=Array.from($('files').files)
  $('files').value=''
  if(!files.length) return
  run(async()=>{
    if(files.length>60||files.some(f=>f.size>8*1024**2)||files.reduce((n,f)=>n+f.size,0)>32*1024**2)
      throw Error('超出帧数或输入体积限制')
    const next=[]
    const canvas=document.createElement('canvas')
    for(const file of files.sort((a,b)=>a.name.localeCompare(b.name,'zh',{numeric:true}))){
      const data=new Uint8Array(await file.arrayBuffer())
      const [w,h]=inspect(data,files.length)
      if(next.length&&(canvas.width!==w||canvas.height!==h)) throw Error('所有帧必须等尺寸')
      canvas.width=w
      canvas.height=h
      const c=canvas.getContext('2d',{willReadFrequently:true})
      const bitmap=await createImageBitmap(new Blob([data],{type:'image/png'}))
      try{
        if(bitmap.width!==w||bitmap.height!==h) throw Error('解码尺寸异常')
        c.drawImage(bitmap,0,0)
        next.push({image:c.getImageData(0,0,w,h),name:file.name,ms:defaultMs})
      }finally{bitmap.close()}
    }
    replace(next)
    message('已按文件名自然排序。使用 ↑ ↓ 调整顺序。')
  })
}
function save(name,encode){
  run(async()=>{
    const blob=await encode()
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download=name
    try{
      a.click()
      const size=blob.size+' 字节（'+(blob.size/1000).toFixed(2)+' KB）'
      if(name==='frames.zip') $('zipSize').textContent='上次 ZIP · '+size
      message('已请求下载 '+name+' · '+size)
    }finally{setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
  })
}
$('animation').onclick=()=>save('frameflow.png',()=>png(frames,$('loop').checked))
$('single').onclick=()=>save(filename(index),()=>png([current()]))
$('batch').onclick=()=>save('frames.zip',()=>zip(frames))
