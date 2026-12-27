'use strict'
;(() => {
  const get=id=>document.getElementById(id)
  const field=get('file'), preview=get('preview'), meta=get('meta'), motion=get('motion')
  let ticket=0, url
  function release(){
    if(url)URL.revokeObjectURL(url)
    url=null
    preview.replaceChildren()
    motion.hidden=true
    motion.onclick=null
  }
  function clear(){
    ticket++
    release()
    meta.textContent=''
    field.value=''
  }
  get('clear').onclick=clear
  window.addEventListener('pagehide',clear)

  function requireValid(ok){
    if(!ok)throw Error('invalid')
  }
  function limits(w,h,count){
    requireValid(w && h && count)
    if(w>8192 || h>8192 || w*h>16777216 || count>1000 || w*h*count>160000000)
      throw Error('limit')
  }
  function parse(bytes){
    const view=new DataView(bytes.buffer)
    const text=(at,n)=>String.fromCharCode(...bytes.subarray(at,at+n))
    const u32=i=>view.getUint32(i)
    const le=i=>view.getUint16(i,true)
    const head=text(0,12)
    if(head.startsWith('RIFF') && head.endsWith('WAVE'))return {mime:'audio/wav'}
    if(head.startsWith('\xff\xd8\xff'))return {mime:'image/jpeg',type:'JPEG'}
    if(/^GIF8[79]a/.test(head)){
      const w=le(6), h=le(8)
      limits(w,h,1)
      const table=flags=>(flags&128)?6<<(flags&7):0
      let pos=13+table(bytes[10]), frames=0, repeats
      // Skip compressed data and extensions by their length, never by scanning for separators.
      function blocks(){
        while(view.getUint8(pos))pos+=1+bytes[pos]
        pos++
      }
      while(pos<bytes.length){
        const kind=bytes[pos++]
        if(kind===0x3b){
          requireValid(frames>0)
          const loop=repeats===undefined?'播放 1 次':repeats===0?'无限循环':'首播后重复 '+repeats+' 次'
          return {mime:'image/gif',type:'GIF',frames,loop:frames>1?loop:''}
        }
        if(kind===0x21){
          const label=bytes[pos++]
          if(label===255 && bytes[pos]===11 && ['NETSCAPE2.0','ANIMEXTS1.0'].includes(text(pos+1,11))){
            requireValid(bytes[pos+12]===3 && bytes[pos+13]===1)
            repeats=le(pos+14)
          }
          blocks()
        }else{
          requireValid(kind===0x2c)
          const fw=le(pos+4), fh=le(pos+6)
          requireValid(fw && fh && le(pos)+fw<=w && le(pos+2)+fh<=h)
          limits(w,h,++frames)
          pos+=9+table(bytes[pos+8])
          requireValid(bytes[pos]>=2 && bytes[pos]<=8 && bytes[pos+1])
          pos++
          blocks()
        }
      }
      throw Error('invalid')
    }
    if(!head.startsWith('\x89PNG\r\n\x1a\n'))throw Error('format')
    requireValid(u32(8)===13 && text(12,4)==='IHDR')
    const w=u32(16), h=u32(20)
    limits(w,h,1)
    // Browsers may silently fall back to a static PNG on bad animation controls.
    function checkControl(start,end){
      let crc=-1
      for(let i=start;i<end;i++){
        crc^=bytes[i]
        for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
      }
      requireValid((~crc>>>0)===u32(end))
    }
    let count=0, plays, frames=0, seq=0, idat=false, hasData=false, poster=false
    for(let pos=33;pos+12<=bytes.length;){
      const size=u32(pos), tag=text(pos+4,4), p=pos+8
      pos+=size+12
      requireValid(pos<=bytes.length)
      if(tag==='acTL'){
        requireValid(!count && !idat && size===8)
        checkControl(p-4,p+size)
        count=u32(p)
        plays=u32(p+4)
        limits(w,h,count)
      }else if(tag==='fcTL'){
        requireValid(count && size===26 && u32(p)===seq++ && (!frames || hasData))
        checkControl(p-4,p+size)
        const fw=u32(p+4), fh=u32(p+8)
        requireValid(fw && fh && fw+u32(p+12)<=w && fh+u32(p+16)<=h)
        requireValid(bytes[p+24]<=2 && bytes[p+25]<=1)
        requireValid(++frames<=count)
        hasData=false
      }else if(tag==='IDAT'){
        requireValid(frames<=1 && !(poster && frames))
        idat=true
        if(!frames)poster=true
        if(size)hasData=true
      }else if(tag==='fdAT'){
        requireValid(idat && frames && (poster || frames>1) && size>=4 && u32(p)===seq++)
        if(size>4)hasData=true
      }else if(tag==='IEND'){
        requireValid(!size && idat && hasData && frames===count)
        if(!count)return {mime:'image/png',type:'PNG'}
        return {mime:'image/png',type:'APNG',frames,loop:plays?'共播放 '+plays+' 次':'无限循环'}
      }
    }
    throw Error('invalid')
  }

  field.onchange=async()=>{
    const current=++ticket, file=field.files[0]
    release()
    meta.textContent=''
    if(!file)return
    if(!file.size || file.size>8388608){meta.textContent='文件为空或超过 8 MiB';return}
    const desc=file.name+' · '+(file.size/1024).toFixed(1)+' KiB · '
    try{
      const bytes=new Uint8Array(await file.arrayBuffer())
      if(current!==ticket)return
      const info=parse(bytes), audio=info.mime==='audio/wav'
      const blob=new Blob([bytes],{type:info.mime})
      function show(still){
        release()
        const n=document.createElement(audio?'audio':'img')
        n.controls=true
        n.alt='本地图片预览'
        n.onerror=()=>{
          if(n.isConnected){release();meta.textContent='浏览器无法解码此文件'}
        }
        n[audio?'onloadedmetadata':'onload']=()=>{
          if(!n.isConnected)return
          if(audio){meta.textContent=desc+n.duration.toFixed(1)+' 秒';return}
          const size=n.naturalWidth+' × '+n.naturalHeight
          meta.textContent=desc+[info.type,size,info.frames && info.frames+' 帧',info.loop].filter(Boolean).join(' · ')
          if(info.frames>1){
            if(still){
              const canvas=document.createElement('canvas')
              canvas.width=n.naturalWidth
              canvas.height=n.naturalHeight
              canvas.getContext('2d').drawImage(n,0,0)
              canvas.setAttribute('aria-label','动画静态预览')
              n.replaceWith(canvas)
              URL.revokeObjectURL(url)
              url=null
            }
            motion.hidden=false
            motion.textContent=still?'从头播放':'查看静态图'
            motion.onclick=()=>show(!still)
          }
        }
        url=URL.createObjectURL(blob)
        n.src=url
        preview.append(n)
      }
      show(matchMedia('(prefers-reduced-motion: reduce)').matches)
    }catch(err){
      if(current!==ticket)return
      release()
      meta.textContent=err.message==='limit'?'尺寸或帧数超过本地预览限制':
        err.message==='format'?'不支持的文件格式':'文件损坏或无法读取'
    }
  }
})()
