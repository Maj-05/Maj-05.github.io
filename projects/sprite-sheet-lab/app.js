'use strict'
const $=id=>document.getElementById(id)
const ctx=canvas=>canvas.getContext('2d',{willReadFrequently:true})
function surface(w,h){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  return canvas
}
function garden(){
  return ['#fb805d','#ffbf37','#cb94ef','#54bcdb','#89c649','#f391c7','#809ef5','#fb6941'].map((color,i)=>{
    const tile=surface(20,20), pen=ctx(tile)
    function rect(fill,...args){pen.fillStyle=fill;pen.fillRect(...args)}
    rect('#185749',9,8,2,10)
    rect('#278666',5,12,4,2);rect('#278666',7,14,2,2)
    rect('#59ad52',11,14,4,2);rect('#59ad52',13,12,3,2)
    pen.translate(0,i%3)
    const d=i%2
    rect('#243532',6+d,1,8-2*d,10);rect('#243532',4,3+d,12,6-2*d)
    rect(color,7+d,2,6-2*d,8);rect(color,5,4+d,10,4-2*d)
    rect('#ffefaf',7,4,6,4)
    rect('#202722',8,5,1,2);rect('#202722',11,5,1,2)
    return tile
  })
}
let split=false,current,pending,packed
function value(id,min=1,max=4096){
  const s=$(id).value
  check(/^\d+$/.test(s)&&+s>=min&&+s<=max,$(id).parentNode.textContent+' 请输入 '+min+' 到 '+max+' 的整数')
  return +s
}
function build(images,sample){
  const k=split?value('num',1,256):1
  const {width,height}=images[0]
  const grid=layout(split,width,height,images.length,split?0:value('cols',1,256),
    split?value('cw'):0,split?value('ch'):0,value('margin',0),value('gap',0),k)
  const {w,h,x,y,c,r,boxes}=grid
  const out=split?images[0]:surface(w,h)
  const fragment=document.createDocumentFragment()
  fragment.append(out)
  boxes.forEach(([a,b],i)=>{
    if(!split) ctx(out).drawImage(images[i],a,b)
    const marker=document.createElement('em')
    marker.textContent=i+1
    marker.style.left=a/w*100+'%'
    marker.style.top=b/h*100+'%'
    if(split&&i+1===k) marker.className='active'
    fragment.append(marker)
  })
  pending=null
  current={images,sample,split,out,k,grid}
  $('countLabel').hidden=!split
  $('trimLabel').hidden=!split
  $('mapError').textContent=''
  $('sheet').replaceChildren(fragment)
  $('info').textContent=(sample?'像素花园':'本地 PNG')+' · '+w+' × '+h+' px · '+c+' 列 '+r+' 行 · '+boxes.length+' 格 · 单格 '+x+' × '+y
  $('status').textContent=''
  $('json').disabled=$('save').disabled=false
  $('save').textContent=split?'下载第 '+k+' 格 PNG ↓':'下载图集 PNG ↓'
  fit()
}
function fit(){
  const {w,h,c,r}=current.grid
  const width=Math.min($('stage').clientWidth-24,400*w/h)
  $('sheet').style.width=width+'px'
  $('sheet').style.overflow='hidden'
  $('sheet').querySelectorAll('em').forEach(el=>el.hidden=width/c<32||width*h/w/r<18)
}
window.addEventListener('resize',fit)
function fail(err){
  $('status').textContent=err.message+'。保留上次预览。'
  $('json').disabled=$('save').disabled=true
}
function update(){
  try{
    if(pending)return build(...pending)
    check(current.split===split,'请先选择新素材或加载示例')
    build(current.images,current.sample)
  }catch(err){fail(err)}
}
function mode(next){
  if(next===split)return update()
  pending=null
  split=next
  $('count').value=''
  $('cut').setAttribute('aria-pressed',split)
  $('pack').setAttribute('aria-pressed',!split)
  $('columns').hidden=split
  for(const id of ['cw','ch','num']) $(id).parentNode.hidden=!split
  $('pick').textContent=split?'＋　选择一张 PNG 图集':'＋　选择 PNG 帧'
  $('files').multiple=!split
  $('hint').textContent=split?'按行从左到右编号，格号从 1 开始。':'多选等尺寸图片，按文件名自然排序。'
  if(split&&!current.split){
    packed=current
    $('count').value=current.images.length
    current.out.raw=assemble(current).raw
    const {x,y}=current.grid
    $('cw').value=x;$('ch').value=y;$('num').value=1
    buildSafe([current.out],current.sample)
  }else if(!split&&packed)buildSafe(packed.images,packed.sample)
  else update()
}
function buildSafe(images,sample){
  pending=[images,sample]
  try{build(images,sample)}catch(err){fail(err)}
}
function example(){
  $('count').value=''
  for(const [id,v] of Object.entries({cw:20,ch:20,num:1,margin:2,gap:2,cols:4})) $(id).value=v
  const cut=split
  split=false
  build(garden(),true)
  if(cut) mode(true)
}
$('pack').onclick=()=>mode(false)
$('cut').onclick=()=>mode(true)
$('demo').onclick=example
$('apply').onclick=update
document.querySelectorAll('.grid input').forEach(input=>{
  input.inputMode='numeric'
  input.oninput=update
})
$('pick').onclick=()=>$('files').click()
$('files').onchange=async()=>{
  pending=null
  $('count').value=''
  const files=Array.from($('files').files)
  $('files').value=''
  if(!files.length)return
  $('controls').disabled=$('json').disabled=$('save').disabled=true
  $('status').textContent='读取中…'
  try{
    check(files.length<=(split?1:256)&&files.reduce((n,f)=>n+f.size,0)<=33554432,'文件数量或总大小超限')
    files.sort((a,b)=>a.name.localeCompare(b.name,'zh',{numeric:true}))
    const images=[]
    for(const file of files){
      const header=new DataView(await file.slice(0,33).arrayBuffer())
      check(header.byteLength===33&&header.getUint32(0)===0x89504e47&&header.getUint32(4)===0x0d0a1a0a&&header.getUint32(8)===13&&header.getUint32(12)===0x49484452,'仅接受有效 PNG')
      const w=header.getUint32(16),h=header.getUint32(20)
      size(w,h)
      check(!images.length||images[0].width===w&&images[0].height===h,'帧尺寸不一致，请统一宽高')
      check(w*h*files.length<=8000000,'总像素超限')
      const raw=await pixels(file,w,h)
      const bitmap=await createImageBitmap(file.slice(0,file.size,'image/png'))
      try{
        check(bitmap.width===w&&bitmap.height===h,'图像方向或尺寸异常')
        const frame=surface(w,h)
        frame.raw=raw
        frame.sourceName=file.name
        ctx(frame).drawImage(bitmap,0,0)
        images.push(frame)
      }finally{bitmap.close()}
    }
    if(split) $('num').value=1
    pending=[images,false]
    build(images,false)
  }catch(err){fail(err.name==='Error'?err:Error('无法解码 PNG'))}
  finally{$('controls').disabled=false}
}
$('save').onclick=async()=>{
  $('controls').disabled=$('json').disabled=$('save').disabled=true
  try{
    const blob=await encode(exportState())
    download(blob,split?'frame-'+current.k+'.png':'spritesheet.png')
  }catch{fail(Error('导出失败'))}
  finally{$('controls').disabled=$('json').disabled=$('save').disabled=false}
}
example()

function download(blob,name){
  const link=document.createElement('a')
  link.download=name
  link.href=URL.createObjectURL(blob)
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),10000)
}

function coordinates(){
  const {images,grid,out,split}=current
  const fromPack=split && packed?.out===out &&
    ['x','y','margin','gap'].every(key=>packed.grid[key]===grid[key])
  const sources=split?(fromPack?packed.images:[]):images
  const total=grid.boxes.length
  const count=split && $('count').value?value('count',1,total):total
  const names=Array.from({length:count},(_,i)=>sources[i]?.sourceName || 'frame-'+(i+1)+'.png')
  const map=frameMap(grid,split && out.sourceName || 'spritesheet.png',names)
  if(split && $('trim').checked){
    const bounds=trimBounds()
    map.frames.forEach((frame,i)=>frame.trim=bounds[i])
  }
  return map
}
$('count').oninput=()=>$('mapError').textContent=''
$('json').onclick=()=>{
  try{
    const data=JSON.stringify(coordinates(),null,2)
    download(new Blob([data],{type:'application/json'}),'spritesheet.json')
    $('mapError').textContent=''
  }catch(err){$('mapError').textContent=err.message}
}

function trimBounds(){
  const {out,grid:{x,y,boxes}}=current
  const bytes=out.raw||ctx(out).getImageData(0,0,out.width,out.height).data
  const pad=out.raw?1:0
  const stride=out.width*4+pad
  return boxes.map(([a,b])=>alphaBounds(bytes,stride,b*stride+pad+a*4,x,y))
}

function exportState(){
  if(!split||!$('trim').checked)return current
  const i=current.k-1
  const trim=trimBounds()[i]
  const [a,b]=current.grid.boxes[i]
  return {...current,k:1,grid:{x:trim.width,y:trim.height,boxes:[[a+trim.x,b+trim.y]]}}
}
