'use strict'
;(() => {
  const $=id=>document.getElementById(id)
  const mib=1024*1024, frames=[]
  let output=null, generation=0, busy=false
  function check(ok, message='图片结构不完整，请换一张静态 PNG 或 JPEG。'){
    if(!ok)throw new Error(message)
  }
  function dimensions(w,h){
    check(w && h && w<=8192 && h<=8192 && w*h<=16777216,'原图最长边不能超过 8192 像素，画布最多 16777216 像素。')
  }
  // Select the decoder by signature, never by a filename or a supplied MIME type.
  function format(data){
    const v=new DataView(data), n=v.byteLength
    if(n>=33 && v.getUint32(0)===0x89504e47 && v.getUint32(4)===0x0d0a1a0a){
      check(v.getUint32(8)===13 && v.getUint32(12)===0x49484452)
      dimensions(v.getUint32(16),v.getUint32(20))
      for(let p=33;p+12<=n;){
        const tag=v.getUint32(p+4)
        p+=12+v.getUint32(p)
        check(p<=n)
        check(tag!==0x6163544c,'APNG 请在上方预览，制作 GIF 只接受静态图片。')
        if(tag===0x49454e44)return 'image/png'
      }
    }else if(n>=4 && v.getUint16(0)===0xffd8){
      let p=2
      while(p+4<=n && v.getUint8(p)===255){
        while(p<n && v.getUint8(p)===255)p++
        check(p+3<=n)
        const tag=v.getUint8(p++), len=v.getUint16(p)
        check(len>=2 && p+len<=n && tag!==0xda)
        if([0xc0,0xc1,0xc2].includes(tag)){
          check(len>=8)
          dimensions(v.getUint16(p+5),v.getUint16(p+3))
          return 'image/jpeg'
        }
        p+=len
      }
    }
    throw new Error('只支持静态 PNG 和 JPEG，不接受动画或 ZIP。')
  }
  function canvas(w,h){
    const c=document.createElement('canvas')
    c.width=w
    c.height=h
    return c
  }
  async function decode(file){
    const data=await file.arrayBuffer()
    const bitmap=await createImageBitmap(new Blob([data],{type:format(data)}))
    try{
      const w=bitmap.width, h=bitmap.height
      dimensions(w,h)
      const k=Math.min(1,480/Math.max(w,h))
      const image=canvas(Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k)))
      image.getContext('2d').drawImage(bitmap,0,0,image.width,image.height)
      return {image,name:file.name,size:file.size,ms:200}
    }finally{bitmap.close()}
  }
  // Preserve flat colours exactly. For photographs use a bounded RGB cube plus greys.
  function indexed(rgba){
    const palette=new Uint8Array(768), pixels=new Uint8Array(rgba.length/4)
    const colours=new Map()
    for(let i=0;i<pixels.length;i++){
      const j=i*4, key=rgba[j]*65536+rgba[j+1]*256+rgba[j+2]
      if(!colours.has(key)){
        if(colours.size===256)break
        palette.set(rgba.subarray(j,j+3),colours.size*3)
        colours.set(key,colours.size)
      }
      pixels[i]=colours.get(key)
      if(i===pixels.length-1)return {palette,pixels}
    }
    for(let i=0;i<216;i++)palette.set([Math.floor(i/36)*51,Math.floor(i/6)%6*51,i%6*51],i*3)
    for(let i=0;i<40;i++)palette.fill(Math.round(i*255/39),648+3*i,651+3*i)
    for(let i=0;i<pixels.length;i++){
      const j=i*4, r=rgba[j], g=rgba[j+1], b=rgba[j+2]
      pixels[i]=Math.max(r,g,b)-Math.min(r,g,b)<10 ? 216+Math.round((r+g+b)*13/255)
        : Math.round(r/51)*36+Math.round(g/51)*6+Math.round(b/51)
    }
    return {palette,pixels}
  }
  // Reset LZW before the code width changes, keeping all codes at nine bits.
  function lzw(pixels){
    const data=new Uint8Array(pixels.length*2+16), dict=new Map()
    let used=0, bits=0, value=0
    function emit(code){
      value|=code<<bits
      bits+=9
      while(bits>=8){data[used++]=value&255; value>>>=8; bits-=8}
    }
    emit(256)
    let prefix=pixels[0]
    for(let i=1;i<pixels.length;i++){
      const suffix=pixels[i], key=prefix*256+suffix
      if(dict.has(key)){prefix=dict.get(key);continue}
      emit(prefix)
      if(dict.size===250){emit(256);dict.clear()}
      else dict.set(key,258+dict.size)
      prefix=suffix
    }
    emit(prefix)
    emit(257)
    if(bits)data[used++]=value
    return data.subarray(0,used)
  }
  async function encode(id){
    const {width:w,height:h}=frames[0].image
    const ctx=canvas(w,h).getContext('2d',{willReadFrequently:true})
    const parts=['GIF89a'], word=n=>[n&255,n>>8]
    const put=(...bytes)=>parts.push(Uint8Array.from(bytes))
    put(...word(w),...word(h),0x70,0,0)
    const plays=Number($('plays').value)
    if(plays!==1){
      put(33,255,11)
      parts.push('NETSCAPE2.0')
      put(3,1,...word(plays===0?0:plays-1),0)
    }
    for(const [idx,{image,ms}] of frames.entries()){
      $('gifStatus').textContent='正在本地编码 '+(idx+1)+' / '+frames.length
      await new Promise(resolve=>setTimeout(resolve,0))
      if(id!==generation)return
      ctx.fillStyle='#fff'
      ctx.fillRect(0,0,w,h)
      const k=Math.min(w/image.width,h/image.height)
      const a=image.width*k, b=image.height*k
      ctx.drawImage(image,(w-a)/2,(h-b)/2,a,b)
      const {palette,pixels}=indexed(ctx.getImageData(0,0,w,h).data)
      put(33,249,4,4,...word(ms/10),0,0)
      put(44,0,0,0,0,...word(w),...word(h),135)
      parts.push(palette)
      put(8)
      const data=lzw(pixels)
      for(let i=0;i<data.length;i+=255){
        const block=data.subarray(i,i+255)
        put(block.length)
        parts.push(block)
      }
      put(0)
    }
    put(59)
    const blob=new Blob(parts,{type:'image/gif'})
    check(blob.size<=8*mib,'结果超过 8 MiB，请减少帧数。')
    return blob
  }
  function invalidate(){
    generation++
    if(output)URL.revokeObjectURL(output)
    output=null
    $('gifResult').replaceChildren()
    $('saveGif').disabled=true
    $('buildGif').disabled=busy || frames.length<2
    $('gifStatus').textContent=frames.length+' / 24 帧 · 每帧 20–5000 毫秒，步长 10 · 未发送到 QQ'
  }
  function lock(value){
    busy=value
    for(const input of document.querySelectorAll('#maker input,#strip button,#plays'))input.disabled=value
    $('buildGif').disabled=value || frames.length<2
  }
  function render(){
    invalidate()
    $('strip').replaceChildren()
    frames.forEach((frame,i)=>{
      const row=document.createElement('div')
      row.className='gifFrame'
      const name=document.createElement('span')
      name.textContent=(i+1)+' · '+frame.name
      const label=document.createElement('label'), delay=document.createElement('input')
      label.textContent='时长（毫秒）'
      Object.assign(delay,{type:'number',min:'20',max:'5000',step:'10',required:true,value:frame.ms})
      delay.oninput=()=>{frame.ms=delay.valueAsNumber; invalidate()}
      label.append(delay)
      row.append(frame.image,name,label)
      function button(text,action){
        const b=document.createElement('button')
        b.textContent=text
        b.onclick=()=>{action();render()}
        row.append(b)
      }
      function move(to){frames.splice(to,0,...frames.splice(i,1))}
      if(i)button('上移',()=>move(i-1))
      if(i+1<frames.length)button('下移',()=>move(i+1))
      button('移除',()=>frames.splice(i,1))
      $('strip').append(row)
    })
  }
  function reset(){
    frames.length=0
    $('frames').value=''
    $('plays').value='0'
    lock(false)
    render()
  }
  window.addEventListener('pagehide',reset)
  $('resetGif').onclick=reset
  $('plays').onchange=invalidate
  $('frames').onchange=async()=>{
    const files=Array.from($('frames').files)
    $('frames').value=''
    if(!files.length)return
    invalidate()
    const id=generation
    lock(true)
    try{
      check(files.length+frames.length<=24,'最多 24 帧，请减少图片数量。')
      check(files.every(f=>f.size && f.size<=8*mib),'每张图片须非空且不超过 8 MiB。')
      check([...files,...frames].reduce((sum,f)=>sum+f.size,0)<=32*mib,'素材合计不能超过 32 MiB。')
      const added=[]
      for(const file of files){
        added.push(await decode(file))
        if(id!==generation)return
      }
      frames.push(...added)
      lock(false)
      render()
    }catch(e){
      if(id!==generation)return
      lock(false)
      $('gifStatus').textContent=e instanceof DOMException?'图片解码失败，本批未添加。':e.message
    }
  }
  $('buildGif').onclick=async()=>{
    for(const input of document.querySelectorAll('#strip input'))if(!input.reportValidity())return
    invalidate()
    const id=generation
    lock(true)
    try{
      const blob=await encode(id)
      if(id!==generation)return
      output=URL.createObjectURL(blob)
      const img=new Image()
      img.alt='本地生成的 GIF 预览'
      img.onload=()=>{
        if(id!==generation)return
        $('saveGif').disabled=false
        $('gifStatus').textContent=frames.length+' 帧 · '+img.naturalWidth+' × '+img.naturalHeight+' · '+
          $('plays').selectedOptions[0].text+' · '+(blob.size/1024).toFixed(1)+' KiB · 未发送到 QQ'
      }
      img.onerror=()=>{
        if(id!==generation)return
        invalidate()
        $('gifStatus').textContent='无法显示生成的 GIF。'
      }
      $('gifResult').append(img)
      img.src=output
    }catch(e){
      if(id===generation)$('gifStatus').textContent='生成失败，请减少图片数量或缩小图片。'
    }finally{if(id===generation)lock(false)}
  }
  $('saveGif').onclick=()=>{
    if(!output)return
    const a=document.createElement('a')
    a.href=output
    a.download='luce-animation.gif'
    a.click()
  }
})()
