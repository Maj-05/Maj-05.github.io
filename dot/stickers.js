'use strict'
function stickerLab(el){
  const box=el('stickers'), bot=el('stBot'), kind=el('stKind'), files=el('stFiles')
  const chance=el('stChance'), seed=el('stSeed'), confirm=el('stConfirm')
  const state=el('stState'), preview=el('stPreview'), libraries=new Map()
  let epoch=0
  const library=()=>libraries.get(bot.value)||[]
  const matches=()=>library().filter(item=>item.kind===kind.value)
  function reset(message='仅文字'){
    epoch++
    files.value=''
    files.disabled=false
    confirm.disabled=true
    preview.replaceChildren()
    state.textContent=message
    el('stCount').textContent=bot.value+' 共 '+library().length+' 张 · '+kind.value+' '+matches().length+' 张'
  }
  for(const field of [bot,kind,chance,seed]) field.oninput=()=>reset()
  el('stClear').onclick=()=>{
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
    box.hidden=!active
    if(!active) libraries.clear()
    if(!active||!el('stCount').textContent) reset()
  }}
}
