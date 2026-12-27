'use strict'
function stickerLab(el){
  const box=el('stickers'), bot=el('stBot'), kind=el('stKind'), files=el('stFiles')
  const chance=el('stChance'), seed=el('stSeed'), confirm=el('stConfirm')
  const state=el('stState'), preview=el('stPreview'), libraries=new Map()
  let epoch=0
  const library=()=>libraries.get(bot.value)||[]
  const matches=()=>library().filter(item=>item.kind===kind.value)
  const notice=el('stStorage'), remove=el('stRemove')
  const key=()=> 'luce.sample.stickers.v1.'+bot.value
  let current=null, snapshot=null, blocked=false
  // Store bounded raw RGBA thumbnails only. No source names, metadata or URLs.
  function pack({kind,canvas}){
    const scale=Math.min(1,120/Math.max(canvas.width,canvas.height))
    const thumb=document.createElement('canvas')
    const w=thumb.width=Math.max(1,Math.round(canvas.width*scale))
    const h=thumb.height=Math.max(1,Math.round(canvas.height*scale))
    const ctx=thumb.getContext('2d')
    ctx.drawImage(canvas,0,0,w,h)
    const bytes=ctx.getImageData(0,0,w,h).data
    let raw=''
    for(const byte of bytes) raw+=String.fromCharCode(byte)
    return {kind,w,h,pixels:btoa(raw)}
  }
  function unpack({kind:category,w,h,pixels},i){
    if(!Array.from(kind.options).some(o=>o.value===category)||
       ![w,h].every(n=>Number.isInteger(n)&&n>=1&&n<=120)||
       typeof pixels!=='string'||pixels.length>76800) throw Error()
    const raw=atob(pixels)
    if(raw.length!==w*h*4) throw Error()
    const canvas=document.createElement('canvas')
    canvas.width=w
    canvas.height=h
    const data=Uint8ClampedArray.from(raw,c=>c.charCodeAt(0))
    canvas.getContext('2d').putImageData(new ImageData(data,w,h),0,0)
    return {kind:category,name:'合成图 '+(i+1),canvas,saved:true}
  }
  function restore(){
    blocked=false
    const pending=library().filter(row=>!row.saved)
    libraries.set(bot.value,pending)
    reset()
    try{snapshot=localStorage.getItem(key())}
    catch{
      blocked=true
      notice.textContent='浏览器存储不可用，仅本页有效。'
      return
    }
    try{
      const stored=snapshot===null?{owner:bot.value,rows:[]}:JSON.parse(snapshot)
      if(stored.owner!==bot.value) throw Error()
      const rows=stored.rows
      if(!Array.isArray(rows)||rows.length>20) throw Error()
      libraries.set(bot.value,rows.map(unpack).concat(pending.slice(0,20-rows.length)))
      notice.textContent='本机已保存 '+rows.length+' 张 · 端口 '+location.port
    }catch{
      blocked=true
      notice.textContent='素材数据损坏，未覆盖。可清空当前账号后重新导入。'
    }
    reset()
  }
  function persist(rows,clear=false){
    if(blocked&&!clear) return false
    try{
      if(!clear&&localStorage.getItem(key())!==snapshot){
        notice.textContent='其他页面已修改素材，请刷新后重试。'
        return false
      }
      const value=rows.length?JSON.stringify({owner:bot.value,rows:rows.map(pack)}):null
      if(value===null) localStorage.removeItem(key())
      else localStorage.setItem(key(),value)
      snapshot=value
      blocked=false
      rows.forEach(row=>row.saved=true)
      notice.textContent=value?'本机已保存 '+rows.length+' 张 · 端口 '+location.port:'已清除当前账号的本机副本'
      return true
    }catch(err){
      notice.textContent=(err.name==='QuotaExceededError'?'存储额度不足':'本机存储操作失败')+'，未更改本机副本。'
      return false
    }
  }
  el('stSave').onclick=()=>{
    if(library().length&&persist(library())) reset()
  }
  remove.onclick=()=>{
    if(!current) return
    const rows=library().filter(row=>row!==current)
    if(current.saved&&!persist(rows.filter(row=>row.saved))) return
    libraries.set(bot.value,rows)
    reset('已删除候选素材')
  }
  window.addEventListener('storage',event=>{
    if(!box.hidden&&(event.key===null||event.key===key())) restore()
  })
  function reset(message='仅文字'){
    current=null
    remove.disabled=true
    epoch++
    files.value=''
    files.disabled=false
    confirm.disabled=true
    preview.replaceChildren()
    state.textContent=message
    el('stCount').textContent=bot.value+' 共 '+library().length+' 张 · '+kind.value+' '+matches().length+' 张'
  }
  bot.oninput=restore
  for(const field of [kind,chance,seed]) field.oninput=()=>reset()
  el('stClear').onclick=()=>{
    if(!persist([],true)) return
    libraries.delete(bot.value)
    reset()
  }
  files.onchange=async()=>{
    const batch=Array.from(files.files), rows=library()
    reset()
    if(batch.length+rows.length>20) return reset('超出 20 张上限，本批未导入')
    const ticket=epoch
    files.disabled=true
    const added=[]
    for(const file of batch){
      if(!['image/png','image/jpeg','image/gif'].includes(file.type)||file.size>2097152) continue
      let bitmap
      try{
        const header=new Uint8Array(await file.slice(0,4).arrayBuffer())
        if(ticket!==epoch) return
        if(!['137,80,78,71','71,73,70,56'].includes(header.join()) &&
           header.slice(0,3).join()!=='255,216,255') continue
        bitmap=await createImageBitmap(file)
        if(ticket!==epoch) return
        const scale=Math.min(1,240/Math.max(bitmap.width,bitmap.height))
        const canvas=document.createElement('canvas')
        canvas.width=Math.max(1,Math.round(bitmap.width*scale))
        canvas.height=Math.max(1,Math.round(bitmap.height*scale))
        canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
        added.push({kind:kind.value,name:file.name,canvas})
      }catch{
        if(ticket!==epoch) return
      }finally{bitmap?.close()}
    }
    libraries.set(bot.value,rows.concat(added))
    reset('已导入 '+added.length+' 张，跳过 '+(batch.length-added.length)+' 张')
  }
  el('stDraw').onclick=()=>{
    reset()
    if(!chance.validity.valid||!seed.validity.valid) return reset('请检查概率与种子范围 · 仅文字')
    if(!library().length) return reset('空库 · 仅文字')
    const pool=matches()
    if(!pool.length) return reset('无匹配类别 · 仅文字')
    // Fixed seed replays the two draws with the same import order.
    let x=seed.valueAsNumber
    const random=()=>seed.value===''?Math.random():((x=(Math.imul(x,1664525)+1013904223)>>>0)/4294967296)
    if(random()>=chance.valueAsNumber) return reset('未抽中 · 仅文字')
    const item=pool[Math.floor(random()*pool.length)]
    current=item
    remove.disabled=false
    preview.replaceChildren(item.canvas)
    state.textContent='候选 · '+item.name
    confirm.disabled=false
  }
  confirm.onclick=()=>{
    if(confirm.disabled) return
    confirm.disabled=true
    state.textContent='已模拟添加 · 未发送 · '+state.textContent
  }
  return {enable(active){
    if(active&&box.hidden){
      bot.selectedIndex=0
      restore()
    }
    box.hidden=!active
    if(!active) libraries.clear()
    if(!active||!el('stCount').textContent) reset()
  }}
}
