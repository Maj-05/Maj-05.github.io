'use strict'
const el=id=>document.getElementById(id)
const token=location.hash.slice(1)
history.replaceState(null,'','/')
let accounts=[],sample=true,current=null,request=null,busy=false,done=false
const show=(msg,ok=false)=>{
  el('feedback').className=ok?'ok':''
  el('feedback').textContent=msg
}
const dest=d=>d.protocol.toUpperCase()+' · 127.0.0.1:'+d.port+' '+(d.path||'/')
async function api(path,data={},keepalive=false){
  const r=await fetch('/'+path,{method:'POST',headers:{Authorization:'Bearer '+token,
    'Content-Type':'application/json'},body:JSON.stringify(data),keepalive})
  if(!r.ok)throw Error(String(r.status))
  return r.json()
}
function lock(value){
  busy=value
  for(const id of ['account','reload','protocol','port','path','preview','exit','cancel','confirm'])el(id).disabled=value
  el('undo').disabled=value||!current?.previous||!!request
}
function reset(){
  request=null
  el('editor').hidden=false
  el('review').hidden=true
  el('change').textContent=''
  el('undo').disabled=!current?.previous
}
function terminate(msg){
  done=true
  request=current=null
  accounts=[]
  el('workspace').replaceChildren()
  el('exit').hidden=true
  el('hint').textContent=''
  show(msg,true)
}
function defaults(){
  const ws=el('protocol').value==='ws'
  el('port').value=ws?'3001':'3000'
  el('path').value=ws?'/':'/api'
}
function select(){
  current=accounts.find(a=>a.id===el('account').value)
  reset()
  show('')
  el('current').textContent=dest(current.current)
  el('previous').textContent=current.previous?'上一版 · '+dest(current.previous):'暂无可回滚的版本。'
  el('protocol').value=current.current.protocol==='ws'?'sse':'ws'
  defaults()
  const log=el('history')
  log.replaceChildren()
  if(!current.history.length)log.textContent='尚无变更记录。'
  for(const item of [...current.history].reverse()){
    const row=document.createElement('div')
    row.className='healthRow'
    for(const field of [new Date(item.at*1000).toLocaleString('zh-CN',{hour12:false}),
      (item.op==='undo'?'回滚':'切换')+' · '+item.from.toUpperCase()+' → '+item.to.toUpperCase()]){
      const span=document.createElement('span')
      span.textContent=field
      row.append(span)
    }
    log.append(row)
  }
}
async function load(note=''){
  const id=current?.id
  lock(true)
  try{
    const r=await api('options')
    accounts=r.items
    sample=r.sample
    el('source').textContent=sample?'模拟模式':'本机管理'
    el('hint').textContent=sample?'仅使用虚构账号。模拟变更保存在内存中，退出后清空。':'仅显示面板编号。确认后返回私人终端输入目标令牌。不会停止其他进程或启动转发。'
    el('workspace').hidden=!accounts.length
    if(!accounts.length)return show('没有可管理的账号。请先使用首次配置向导，或在本机检查配置权限。')
    const box=el('account')
    box.replaceChildren(...accounts.map(a=>new Option(a.id,a.id)))
    if(accounts.some(a=>a.id===id))box.value=id
    select()
    if(r.invalid)show('已跳过 '+r.invalid+' 个异常配置，请使用连接诊断。')
    else if(note)show(note,true)
  }catch{
    el('workspace').hidden=true
    show('读取失败，请检查本机目录权限或重新打开管理会话。')
  }finally{lock(false)}
}
function fail(err){
  reset()
  show(err.message==='409'?'版本冲突，请重新读取后再预览。':'请求未确认。请核对参数、会话时间和终端状态。')
}
async function review(op){
  if(busy||!current)return
  const data={id:current.id,revision:current.revision,op}
  if(op==='switch'){
    if(!/^[1-9][0-9]{0,4}$/.test(el('port').value)||Number(el('port').value)>65535)return show('端口必须在 1 至 65535 之间。')
    Object.assign(data,{protocol:el('protocol').value,port:Number(el('port').value),path:el('path').value.trim()})
  }
  lock(true)
  try{
    const r=await api('review',data)
    if(r.error)return show(r.error)
    request={...data,receipt:r.receipt}
    el('editor').hidden=true
    el('review').hidden=false
    el('heading').textContent=op==='undo'?'回滚预览':'切换预览'
    el('change').textContent='当前  '+dest(r.current)+'\n目标  '+dest(r.destination)
    el('confirm').textContent=sample?'确认模拟':'转到私人终端'
    show('')
    el('heading').scrollIntoView({block:'nearest'})
  }catch(err){fail(err)}finally{lock(false)}
}
el('confirm').onclick=async()=>{
  if(!request||busy)return
  lock(true)
  try{
    const r=await api('finish',request)
    if(r.result==='sample')await load(request.op==='undo'?'模拟回滚成功。':'模拟切换成功。')
    else if(r.result==='terminal')terminate('请回到私人终端核对目标，输入 SWITCH 和目标令牌。以终端结果为准，未确认时不会写入。')
    else fail(Error())
  }catch(err){fail(err)}finally{if(!done)lock(false)}
}
el('cancel').onclick=()=>{reset();show('已取消，配置保持不变。',true)}
el('exit').onclick=async()=>{
  terminate('已退出适配器管理。可以关闭页面。')
  try{await api('exit')}catch{}
}
el('protocol').onchange=defaults
el('account').onchange=select
el('reload').onclick=()=>load()
el('preview').onclick=()=>review('switch')
el('undo').onclick=()=>review('undo')
load()
