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
  const play=el('stPlay'), maxGif=512*1024
  let blobUrl
  function gifSize(rows){
    return rows.reduce((sum,row)=>sum+(row.gif?.length||0),0)
  }
  function inspectGif(bytes){
    if(!bytes.length||bytes.length>maxGif) throw Error()
    const info=syncReferenceSamples.parse(bytes)
    if(info.type!=='GIF'||info.end!==bytes.length||info.frames>200||
       info.w*info.h*info.frames>16000000) throw Error()
    return info
  }
  // CRC-32 catches accidental changes to frame payloads and delay fields.
  function checksum(bytes){
    let crc=-1
    for(const b of bytes){
      crc^=b
      for(let i=0;i<8;i++) crc=(crc>>>1)^((crc&1)?0xedb88320:0)
    }
    return ~crc>>>0
  }
  async function checkFrames(bytes){
    const info=inspectGif(bytes)
    if(!window.ImageDecoder) throw Error('decoder')
    const decoder=new ImageDecoder({data:bytes,type:'image/gif',preferAnimation:true})
    try{
      await decoder.tracks.ready
      if(decoder.tracks.selectedTrack.frameCount!==info.frames) throw Error()
      for(let frameIndex=0;frameIndex<info.frames;frameIndex++){
        const {image}=await decoder.decode({frameIndex})
        image.close()
      }
    }finally{decoder.close()}
  }
  function stopGif(){
    if(blobUrl) URL.revokeObjectURL(blobUrl)
    blobUrl=null
    play.textContent='播放 GIF'
    preview.replaceChildren()
  }
  play.onclick=()=>{
    if(!current?.gif) return
    if(blobUrl) return stopGif()
    blobUrl=URL.createObjectURL(new Blob([current.gif],{type:'image/gif'}))
    const img=new Image()
    img.alt='本机合成 GIF'
    img.src=blobUrl
    preview.replaceChildren(img)
    play.textContent='停止播放'
  }
  function pack({kind,canvas,gif}){
    if(gif) return {kind,gif,crc:checksum(gif)}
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
  function unpack({kind:category,w,h,pixels,gif,crc},i){
    if(gif!==undefined){
      if((!(gif instanceof Uint8Array)&&typeof gif!=='string')||gif.length>699052||
         !Array.from(kind.options).some(o=>o.value===category)) throw Error()
      const bytes=gif instanceof Uint8Array?gif:Uint8Array.from(atob(gif),c=>c.charCodeAt(0))
      inspectGif(bytes)
      if(checksum(bytes)!==crc) throw Error()
      return {kind:category,name:'合成图 '+(i+1)+'.gif',gif:bytes,saved:true}
    }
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
  const controls=el('stControls')
  let revision=null
  // A single structured clone per account keeps GIF byte arrays and metadata atomic.
  function database(owner,change){
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open('luce.sample.stickers',1)
      request.onupgradeneeded=()=>request.result.createObjectStore('libraries')
      request.onerror=()=>reject(request.error)
      request.onsuccess=()=>{
        const db=request.result
        let result,failure
        try{
          const tx=db.transaction('libraries',change?'readwrite':'readonly')
          const store=tx.objectStore('libraries')
          tx.oncomplete=()=>resolve(result)
          tx.onabort=()=>reject(failure||tx.error||Error('abort'))
          const read=store.get(owner)
          read.onsuccess=()=>{
            try{
              result=read.result
              if(!change) return
              if((result?.revision??null)!==revision||localStorage.getItem(key())!==snapshot)
                throw Error('conflict')
              result=change
              if(change.rows.length||snapshot!==null) store.put(change,owner)
              else {store.delete(owner); result=null}
            }catch(err){failure=err;tx.abort()}
          }
        }catch(err){reject(err)}
        finally{db.close()}
      }
    })
  }
  async function restore(){
    const owner=bot.value
    const pending=library().filter(row=>!row.saved)
    libraries.set(owner,pending)
    reset()
    const ticket=epoch
    controls.disabled=true
    blocked=true
    notice.textContent='正在读取本机素材…'
    let loaded=false
    try{
      const record=await database(owner)
      if(ticket!==epoch) return
      revision=record?.revision??null
      snapshot=localStorage.getItem(key())
      loaded=true
      const stored=record??(snapshot===null?{owner,rows:[]}:JSON.parse(snapshot))
      if(stored.owner!==owner||!Array.isArray(stored.rows)||stored.rows.length>24) throw Error()
      const restored=stored.rows.map(unpack)
      if(gifSize(restored)>24*maxGif) throw Error()
      libraries.set(owner,restored.concat(pending.slice(0,24-restored.length)))
      blocked=false
      notice.textContent='本机已保存 '+restored.length+' 张 · 端口 '+location.port+
        (!record&&snapshot!==null?' · 已读取旧版，确认保存后迁移至 IndexedDB':'')
    }catch{
      if(ticket===epoch) notice.textContent=loaded?'素材数据损坏，未覆盖。可清空当前账号后重新导入。':'浏览器存储不可用，未覆盖本机副本。'
    }finally{
      if(ticket===epoch){controls.disabled=false;reset()}
    }
  }
  async function persist(rows,clear=false){
    if(blocked&&!clear) return false
    const owner=bot.value
    controls.disabled=true
    const ticket=++epoch
    notice.textContent='正在保存，请勿刷新…'
    try{
      const value={owner,revision:crypto.randomUUID(),rows:rows.map(pack)}
      const committed=await database(owner,value)
      if(ticket!==epoch) return false
      revision=committed?.revision??null
      blocked=false
      rows.forEach(row=>row.saved=true)
      notice.textContent=rows.length?'本机已保存 '+rows.length+' 张 · 端口 '+location.port:'已清除当前账号的本机副本'
      // An empty record masks legacy data even if cleanup is interrupted.
      if(snapshot!==null){
        try{localStorage.removeItem(key());snapshot=null}
        catch{notice.textContent+=' · 旧版副本未清理，请检查浏览器权限'}
      }
      return true
    }catch(err){
      notice.textContent=(err.message==='conflict'?'其他页面已修改素材，请刷新':
        err.name==='QuotaExceededError'?'存储额度不足':'本机存储操作失败')+'，未更改本机副本。'
      return false
    }finally{
      if(ticket===epoch) controls.disabled=false
    }
  }
  el('stSave').onclick=async()=>{
    if(library().length&&await persist(library())) reset()
  }
  remove.onclick=async()=>{
    if(!current) return
    const rows=library().filter(row=>row!==current)
    if(current.saved&&!await persist(rows.filter(row=>row.saved))) return
    libraries.set(bot.value,rows)
    reset('已删除候选素材')
  }
  function reset(message='仅文字'){
    current=null
    remove.disabled=true
    epoch++
    files.value=''
    files.disabled=false
    confirm.disabled=true
    stopGif()
    play.hidden=true
    state.textContent=message
    el('stCount').textContent=bot.value+' 共 '+library().length+' 张 · '+kind.value+' '+matches().length+' 张'
  }
  bot.oninput=restore
  for(const field of [kind,chance,seed]) field.oninput=()=>reset()
  el('stClear').onclick=async()=>{
    if(!await persist([],true)) return
    libraries.delete(bot.value)
    reset()
  }
  files.onchange=async()=>{
    const batch=Array.from(files.files), rows=library()
    reset()
    if(batch.length+rows.length>24) return reset('超出 24 张上限，本批未导入')
    const ticket=epoch
    files.disabled=true
    const added=[]
    for(const file of batch){
      if(file.type==='image/gif'&&file.size>maxGif) return reset('GIF 超过单张 512 KiB，本批未导入')
      if(!['image/png','image/jpeg','image/gif'].includes(file.type)||file.size>2097152) continue
      let bitmap,isGif=file.type==='image/gif'
      try{
        const header=new Uint8Array(await file.slice(0,4).arrayBuffer())
        if(ticket!==epoch) return
        isGif=isGif||header.join()==='71,73,70,56'
        if(!isGif&&!['137,80,78,71','71,73,70,56'].includes(header.join()) &&
           header.slice(0,3).join()!=='255,216,255') continue
        if(isGif){
          if(file.size>maxGif||gifSize(rows)+gifSize(added)+file.size>24*maxGif)
            return reset('GIF 超过单张 512 KiB 或合计 12 MiB，本批未导入')
          const gif=new Uint8Array(await file.arrayBuffer())
          await checkFrames(gif)
          if(ticket!==epoch) return
          added.push({kind:kind.value,name:file.name,gif})
          continue
        }
        bitmap=await createImageBitmap(file)
        if(ticket!==epoch) return
        const scale=Math.min(1,240/Math.max(bitmap.width,bitmap.height))
        const canvas=document.createElement('canvas')
        canvas.width=Math.max(1,Math.round(bitmap.width*scale))
        canvas.height=Math.max(1,Math.round(bitmap.height*scale))
        canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
        added.push({kind:kind.value,name:file.name,canvas})
      }catch(err){
        if(ticket!==epoch) return
        if(isGif) return reset(err.message==='decoder'?
          '当前浏览器不支持 GIF 逐帧验证，请使用新版 Chromium，本批未导入':
          'GIF 损坏或超过 200 帧、1600 万累计像素，本批未导入')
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
    if(item.gif) play.hidden=false
    else preview.replaceChildren(item.canvas)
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
    if(!active){controls.disabled=false;reset()}
  }}
}
