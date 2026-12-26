'use strict'
const el=id=>document.getElementById(id)
const token=location.hash.slice(1)
history.replaceState(null,'','/')
const keys=['protocol','port','path','bot','owner','groups','origin']
let step=0,kind,receipt,busy=false
async function api(op,data={},keepalive=false){
  const response=await fetch('/'+op,{method:'POST',keepalive,headers:{
    Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data)})
  if(!response.ok)throw Error()
  return response.json()
}
function message(text){
  el('problem').hidden=!text
  el('problem').textContent=text
}
function show(n){
  step=n
  message('')
  const pages=['choose','fields','review','end']
  pages.forEach((id,i)=>{
    el(id).hidden=i!==n
    const label=el('steps').children[i]
    if(i===n)label.setAttribute('aria-current','step')
    else label.removeAttribute('aria-current')
  })
  el('actions').hidden=n!==1&&n!==2
  el('cancel').hidden=n===3
  el('forward').textContent=n===1?'校验并预览':kind==='local'?'转到私人终端':'完成模拟'
  window.scrollTo(0,0)
}
function clearFields(){
  for(const id of keys)el(id).value=''
  receipt=null
  el('summary').replaceChildren()
  el('note').textContent=''
}
function choose(local){
  clearFields()
  kind=local?'local':'sample'
  el('title').textContent=local?'本机账号 · 新建':'模拟接入 · 请使用虚构数据'
  el('protocol').value='ws'
  el('protocol').onchange()
  if(!local){
    el('bot').value='100'
    el('owner').value='201'
    el('origin').value='https://demo.invalid'
  }
  show(1)
}
el('protocol').onchange=()=>{
  const ws=el('protocol').value==='ws'
  el('port').value=ws?'3001':'3000'
  el('path').value=ws?'/':'/api'
}
function finish(title,note){
  clearFields()
  el('outcome').textContent=title
  el('next').textContent=note
  show(3)
}
function review(data,r){
  receipt=r.receipt
  el('summary').replaceChildren()
  const mask=x=>x.length>4?'••••'+x.slice(-4):'••'+x.slice(-1)
  for(const [key,value] of [
    ['配置目标',r.local?'本机 · 新建账号':'模拟 · 不写入'],
    ['本机接口',r.protocol.toUpperCase()+' · 127.0.0.1:'+r.port+r.path],
    ['机器人 / 主人',mask(data.bot)+' / '+mask(data.owner)],
    ['消息范围','仅编号 · '+r.groups+' 个授权群'],
    ['站点',r.origin],
    ['格式诊断','参数通过 · 未检查连接'],
    ['账号目录',r.local?'未发现同名目录':'未访问']
  ]){
    const row=document.createElement('div')
    row.className='healthRow'
    for(const text of [key,value]){
      const label=document.createElement('span')
      label.textContent=text
      row.append(label)
    }
    el('summary').append(row)
  }
  el('note').textContent=r.local?'下一步回到终端核对完整账号与站点。输入 TRUST 和凭据后才会检查本机账号。通过后新建明文配置，未启动转发。':'模拟仅校验参数，不会创建文件或连接 QQ。可以返回修改，也可以取消退出。'
  show(2)
}
function lock(value){
  busy=value
  for(const id of [...keys,'forward','back','cancel'])el(id).disabled=value
}
el('forward').onclick=async()=>{
  if(busy)return
  if(!/^[1-9][0-9]{0,4}$/.test(el('port').value)||Number(el('port').value)>65535)
    return message('端口范围为 1 至 65535。')
  const data=Object.fromEntries(keys.map(id=>[id,el(id).value.trim()]))
  data.kind=kind
  data.port=Number(data.port)
  data.groups=data.groups?data.groups.split(/[,，]/).map(x=>x.trim()):[]
  lock(true)
  try{
    const r=step===1?await api('review',data):await api('finish',{...data,receipt})
    if(r.error){show(1);message(r.error);return}
    if(step===1)review(data,r)
    else if(r.result==='terminal')finish('请回到私人终端','浏览器尚未写入配置。核对站点和账号后继续，输入其他内容可取消。保存成功以终端提示为准。')
    else finish('模拟完成','未写入配置，也未发送消息。可以关闭页面，或重新启动向导配置本机账号。')
  }catch{finish('会话已中断','请检查终端状态。未在终端确认前不会写入账号。重新运行向导可继续。')}
  finally{lock(false)}
}
el('back').onclick=()=>{
  if(step===1)clearFields()
  receipt=null
  show(step-1)
}
el('cancel').onclick=async()=>{
  if(busy)return
  finish('已取消','草稿已清空，没有创建配置。可以关闭页面。')
  try{await api('exit')}catch{}
}
el('demoChoice').onclick=()=>choose(false)
el('localChoice').onclick=()=>choose(true)
window.addEventListener('pagehide',()=>{
  clearFields()
  if(step!==3)api('exit',{},true).catch(()=>{})
})
show(0)
api('options').then(r=>{
  el('demoChoice').disabled=false
  el('localChoice').disabled=r.sampleOnly
  el('limit').textContent=r.sampleOnly?'本次只允许模拟。配置本机账号需在私人终端启动 setup。':'不会覆盖已有账号。请勿分享本页临时地址。'
}).catch(()=>finish('会话失效','请重新启动向导，并打开终端中的完整临时地址。'))
