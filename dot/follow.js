'use strict'
// Browser memory only. The existing loopback rule evaluator never dispatches a reply.
function followLab(get,apply){
  const box=get('followLab'), info=get('followInfo'), history=get('followHistory')
  const confirm=get('followConfirm'), receive=get('followReceive'), mention=get('followMention')
  const identity=['followBot','followGroup','followActor'].map(get)
  const params=['followSeconds','followLimit','followRounds','followName'].map(get)
  const windows=new Map()
  let offset=0, generation=0, pending=false, lastKey='', lastSession=null
  const now=()=>Math.max(Date.now(),performance.timeOrigin+performance.now())+offset
  const key=()=>JSON.stringify(identity.map(input=>input.value))
  function current(){
    const time=now()
    for(const [id,s] of windows)if(time>=s.end)windows.delete(id)
    return windows.get(key())
  }
  function render(message){
    const s=current()
    if(message!==undefined)info.textContent=message
    else if(!s && lastSession && key()===lastKey)info.textContent='窗口已到期，上下文已清空。'
    lastKey=key()
    lastSession=s
    const left=s?Math.max(0,Math.ceil((s.end-now())/1000)):0
    get('followBudget').textContent=s?
      '剩余 '+left+' 秒 · 已读 '+s.items.length+' / '+s.limit+' 条 · 可回复 '+s.rounds+' 轮':
      '暂无窗口 · 等待 @ 或句首点名'
    confirm.disabled=pending || !s || !s.rounds || !s.waiting
    receive.disabled=mention.disabled=pending
    if(message!==undefined || !s){
      history.replaceChildren()
      if(s)for(const line of s.items){
        const li=document.createElement('li')
        li.textContent=line
        history.append(li)
      }
    }
  }
  function switchView(){
    generation++
    pending=false
    render('')
  }
  function reset(){
    windows.clear()
    offset=0
    switchView()
  }
  function enable(sample){
    if(box.hidden===!sample)return
    box.hidden=!sample
    reset()
  }
  function full(s){
    return s && (s.items.length>=s.limit || s.rounds===0)
  }
  async function add(mentioned){
    if(pending || box.hidden)return
    const text=get('followText').value.trim(), name=params[3].value.trim()
    if(!name || params.some(p=>!p.checkValidity()))return render('请检查昵称和窗口参数，使用范围内的整数。')
    if(!text || text.length>500)return render('请输入 1–500 字的合成消息。')
    const called=text.startsWith(name) && (text.length===name.length || /^[\s，,。！!？?：:、]/u.test(text.slice(name.length)))
    const id=key(), existing=current(), start=now()
    if(!existing && !mentioned && !called)return render('没有匹配的续聊窗口，未读入。')
    if(full(existing))return render('本窗口已达上限，重复 @ 或点名不会重置。')
    const token=++generation
    pending=true
    render('正在本机检查规则…')
    try{
      const result=await apply(text)
      if(token!==generation)return
      pending=false
      if(result.action==='block')return render('规则已拦截，未加入上下文。')
      const s=existing || {end:start+Number(params[0].value)*1000,limit:Number(params[1].value),
                           rounds:Number(params[2].value),items:[],waiting:false}
      if(now()>=s.end || (existing && current()!==existing))return render('窗口已到期，未读入。')
      s.items.push(result.text)
      if(get('followText').value.trim()===text)get('followText').value=''
      s.waiting=true
      windows.set(id,s)
      render(existing?'续聊已读入，等待模拟确认。':(mentioned?'@':'点名')+' 已触发，等待模拟确认。')
    }catch{
      if(token!==generation)return
      pending=false
      render('规则检查失败，未读入。请检查上方规则草稿。')
    }
  }
  for(const input of identity)input.onchange=()=>{get('followText').value='';switchView()}
  for(const input of params)input.oninput=reset
  mention.onclick=()=>add(true)
  receive.onclick=()=>add(false)
  confirm.onclick=()=>{
    const s=current()
    if(pending || !s || !s.rounds || !s.waiting)return render()
    s.rounds--
    s.waiting=false
    render('已模拟确认一轮，未生成或发送消息。')
  }
  get('followTick').onclick=()=>{offset+=60000;render()}
  get('followReset').onclick=reset
  window.addEventListener('pagehide',reset)
  setInterval(()=>{if(windows.size || lastSession)render()},1000)
  return {reset,enable}
}
