const $=id=>document.getElementById(id)
let source,palette,result
const note=s=>$('status').textContent=s
function paint(id,p){
  const canvas=$(id)
  canvas.width=source.w
  canvas.height=source.h
  canvas.getContext('2d').putImageData(new ImageData(p,source.w),0,0)
}
function refresh(){
  result=mapPixels(source.p,palette)
  paint('after',result)
  document.querySelector('textarea').value=JSON.stringify(palette,null,2)
  $('title').textContent='调色板 · '+palette.length+'/16'
}
function button(label,action){
  const el=document.createElement('button')
  el.textContent=label
  el.onclick=action
  return el
}
async function copy(s){
  try{await navigator.clipboard.writeText(s);note('已复制')}
  catch{window.prompt('请手动复制',s)}
}
function edit(focus){
  refresh()
  const list=$('list')
  list.replaceChildren()
  palette.forEach((color,i)=>{
    const row=document.createElement('div')
    row.className='row'
    const chip=document.createElement('input'), field=document.createElement('input')
    chip.type='color';field.type='text'
    chip.value=field.value=color
    chip.setAttribute('aria-label','选色 '+(i+1))
    field.setAttribute('aria-label','色值 '+(i+1))
    field.onkeydown=e=>{if(e.key==='Enter') field.blur()}
    chip.onchange=field.onchange=e=>{
      const value=e.target.value.trim().toUpperCase()
      if(!/^#[0-9A-F]{6}$/.test(value)){
        field.value=palette[i]
        return note('请输入 #RRGGBB，已保留原色')
      }
      chip.value=field.value=palette[i]=value
      refresh();note('映射已更新')
    }
    row.append(chip,field,button('复制',()=>copy(palette[i])),button('删除',()=>{
      if(palette.length===1)return note('至少保留一种颜色')
      palette.splice(i,1);edit(Math.min(i,palette.length-1))
    }))
    list.append(row)
    if(i===focus)field.focus()
  })
}
function add(c){
  if(palette.length>=16)return note('最多 16 色')
  palette.push(c);edit(palette.length-1);note('已添加 '+c)
}
function load(image,name){
  const {rows,total}=count(image.p)
  source=image
  if(!palette||!$('lock').checked)palette=rows.slice(0,4).map(([n])=>hex(n))
  $('name').textContent=name+' · '+image.w+' × '+image.h
  paint('before',image.p)
  $('stats').textContent=total+' 个非透明像素，共 '+rows.length+' 色。显示前 12 色，点击加入调色板。'
  $('freq').replaceChildren(...rows.slice(0,12).map(([n,num])=>{
    const c=hex(n),percent=num*100/total
    const el=button(c,()=>add(c)), sample=document.createElement('span')
    sample.style.background=c
    el.prepend(sample)
    el.append(document.createElement('br'),num+' · '+(percent<0.01?'<0.01':percent.toFixed(2))+'%')
    return el
  }))
  edit();note($('lock').checked?'已沿用调色板':'已按频率选取前四种颜色')
}
$('pick').onclick=()=>$('file').click()
$('file').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  e.target.value=''
  $('pick').disabled=$('demo').disabled=true
  try{load(await decode(file),file.name)}
  catch(err){note('导入失败，保留原图。'+err.message)}
  finally{$('pick').disabled=$('demo').disabled=false}
}
$('add').onclick=()=>add('#FFFFFF')
function download(blob,name){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download=name
  try{a.click()}finally{setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
}
$('png').onclick=async()=>{
  try{download(await encode(source,result),'mapped.png')}
  catch{note('PNG 导出失败，请使用新版 Chromium')}
}
$('copy').onclick=()=>copy(document.querySelector('textarea').value)
$('save').onclick=()=>download(new Blob([document.querySelector('textarea').value],{type:'application/json'}),'palette.json')
$('demo').onclick=()=>{
  const p=new Uint8ClampedArray(24*24*4)
  const colors=['261c49','6445bc','9877ff','ddcaff','fbffff','44cad7','adffc9']
  const sprite=[
    '       00','      0340','     033340','    03223340','   0321123340',
    '  032100123340',' 03210000123340','0321005600123340','0210056660012330',
    ' 01005666001220','  010055001220','   0100001220','    01111220',
    '     011220','      0120','       00']
  sprite.forEach((line,y)=>[...line].forEach((v,x)=>{
    if(v!==' ')p.set([...colors[v].match(/../g).map(s=>parseInt(s,16)),255],4*((y+4)*24+x+4))
  }))
  load({w:24,h:24,p},'示例 · 晶核')
}
$('demo').click()
