'use strict'
const syncReferenceSamples=(() => {
  const get=id=>document.getElementById(id)
  const field=get('file'), preview=get('preview'), meta=get('meta'), motion=get('motion')
  let ticket=0, url, audioTimer, synthetic=false
  const stop=get('stopAudio'), ref=get('voiceRef'), details=get('voiceDetails')
  function halt(){
    const player=preview.querySelector('audio')
    if(!player)return
    player.pause()
    if(player.readyState)player.currentTime=0
  }
  stop.onclick=halt
  for(const tab of document.querySelectorAll('[data-tab]')){
    if(tab.dataset.tab!=='media')tab.addEventListener('click',halt)
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)halt()})
  ref.oninput=()=>{
    const id=ref.value.trim()
    get('voiceNote').textContent=!id?'':/^-?[1-9][0-9]{0,10}$/.test(id)?
      '本地备注 · 引用 '+id+'（未核验）':'仅接受非零消息编号，最多 11 位数字，可带负号。'
  }

  // Inspect container structure before handing a local blob to the browser.
  function audioInfo(view,text,head){
    const n=view.byteLength, byte=i=>view.getUint8(i), le32=i=>view.getUint32(i,true)
    if(head.startsWith('RIFF') && head.endsWith('WAVE')){
      const end=le32(4)+8
      requireValid(end<=n)
      let fmt=false, samples=false
      for(let p=12;p+8<=end;){
        const tag=text(p,4), len=le32(p+4)
        p+=8+len
        requireValid(p<=end)
        if(tag==='fmt ')fmt=len>=16
        if(tag==='data')samples=len>0
        p+=len%2
      }
      requireValid(fmt && samples)
      return {type:'WAV',mime:'audio/wav'}
    }
    if(head.startsWith('OggS')){
      let codec, serial, last=false
      for(let p=0;p<n;){
        requireValid(!last && p+27<=n && text(p,4)==='OggS' && byte(p+4)===0)
        const segments=byte(p+26), start=p+27+segments
        requireValid(start<=n)
        if(p===0){
          serial=le32(p+14)
          if(text(start,8)==='OpusHead')codec='Opus'
          else if(text(start,7)==='\x01vorbis')codec='Vorbis'
          else throw Error('format')
        }
        if(serial!==le32(p+14))throw Error('format')
        last=Boolean(byte(p+5)&4)
        let length=0
        for(let i=p+27;i<start;i++)length+=byte(i)
        p=start+length
        requireValid(p<=n)
      }
      requireValid(last)
      return {type:'Ogg '+codec,mime:'audio/ogg'}
    }
    let pos=0
    if(head.startsWith('ID3')){
      requireValid(n>=10)
      let size=0
      for(let i=6;i<10;i++){
        requireValid(byte(i)<128)
        size=size*128+byte(i)
      }
      pos=10+size+(byte(3)===4 && (byte(5)&16)?10:0)
    }
    if(pos+4<=n && (view.getUint16(pos)&0xffe0)===0xffe0){
      const rates=[44100,48000,32000]
      const high=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320]
      const low=[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160]
      let frames=0
      while(pos<n){
        if(n-pos===128 && text(pos,3)==='TAG')break
        requireValid(pos+4<=n && (view.getUint16(pos)&0xffe0)===0xffe0)
        const version=(byte(pos+1)>>3)&3, layer=(byte(pos+1)>>1)&3
        if(layer!==1 || version===1)throw Error('format')
        const flags=byte(pos+2), bitrate=(version===3?high:low)[flags>>4]
        const rate=rates[(flags>>2)&3]/(version===3?1:version===2?2:4)
        requireValid(bitrate && rate)
        pos+=Math.floor((version===3?144000:72000)*bitrate/rate)+((flags>>1)&1)
        requireValid(pos<=n)
        frames++
      }
      requireValid(frames)
      return {type:'MP3',mime:'audio/mpeg'}
    }
  }

  function detachImage(image){
    image.onload=image.onerror=null
    image.removeAttribute('src')
  }
  function release(){
    clearTimeout(audioTimer)
    const image=preview.querySelector('img'), still=preview.querySelector('canvas')
    if(image)detachImage(image)
    if(still)still.width=still.height=0
    const player=preview.querySelector('audio')
    if(player){
      player.oncanplay=player.onerror=null
      player.pause()
      player.removeAttribute('src')
      player.load()
    }
    get('quotePlaying').textContent=''
    details.hidden=true
    ref.value=''
    get('voiceNote').textContent=''
    if(url)URL.revokeObjectURL(url)
    url=null
    preview.replaceChildren()
    motion.hidden=true
    motion.onclick=null
  }
  function clear(){
    ticket++
    synthetic=false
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
    const sound=audioInfo(view,text,head)
    if(sound)return sound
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
          return {mime:'image/gif',type:'GIF',frames,end:pos,w,h,loop:frames>1?loop:''}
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

  field.onchange=()=>load(field.files[0])
  async function load(file,origin=''){
    const current=++ticket
    synthetic=Boolean(origin)
    release()
    meta.textContent=''
    if(!file)return
    if(!file.size || file.size>8388608){meta.textContent='文件为空或超过 8 MiB';return}
    const desc=file.name+' · '+(file.size/1024).toFixed(1)+' KiB · '
    try{
      const bytes=new Uint8Array(await file.arrayBuffer())
      if(current!==ticket)return
      const info=parse(bytes), audio=info.mime.startsWith('audio/')
      const blob=new Blob([bytes],{type:info.mime})
      function show(still){
        if(current!==ticket)return
        release()
        get('quotePlaying').textContent=origin
        get('voiceLabel').hidden=get('voiceHint').hidden=Boolean(origin)
        const n=document.createElement(audio?'audio':'img')
        if(audio){
          n.controls=true
          n.autoplay=false
          n.preload='auto'
          n.hidden=true
          n.setAttribute('aria-label','本机语音试听')
          n.setAttribute('controlslist','nodownload noremoteplayback')
          n.disableRemotePlayback=true
          meta.textContent='正在本地检查音频…'
          audioTimer=setTimeout(()=>{
            if(n.isConnected && n.hidden){
              release()
              meta.textContent='浏览器未能读取音频，请检查文件或编码。'
            }
          },15000)
        }else n.alt='本地图片预览'
        n.onerror=()=>{
          if(n.isConnected){release();meta.textContent=audio?'音频损坏或浏览器不支持该编码。':'浏览器无法解码此文件'}
        }
        n[audio?'oncanplay':'onload']=()=>{
          if(!n.isConnected)return
          if(audio){
            clearTimeout(audioTimer)
            if(!Number.isFinite(n.duration) || n.duration<=0){
              release()
              meta.textContent='无法确认音频时长，请检查文件是否完整。'
              return
            }
            const duration=n.duration<0.05?'少于 0.1':n.duration.toFixed(1)
            meta.textContent=file.name+' · '+info.type+' · '+file.size+' 字节 · '+duration+' 秒'
            details.hidden=false
            n.hidden=false
            return
          }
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
              detachImage(n)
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
  return Object.assign(setupReferenceSamples(load,clear,()=>{if(synthetic)clear()}),{parse})
})()
