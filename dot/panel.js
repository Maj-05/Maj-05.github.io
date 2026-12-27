'use strict'
const el = id => document.getElementById(id)
const token = location.hash.slice(1)
history.replaceState(null,'','/')
// A restarted sample server reuses the origin. Opening its new fragment
// in this tab must discard the previous document and its in-memory token.
if(document.body.hasAttribute('data-sample')){
  window.addEventListener('hashchange',()=>{
    if(/^#[a-f0-9]{64}$/.test(location.hash)) location.reload()
  })
}
async function api(path, data={}) {
  const r = await fetch('/'+path, {method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data)})
  if (!r.ok) throw Error(String(r.status))
  return r.json()
}
function node(tag,text,cls='') {
  const n=document.createElement(tag)
  n.textContent=text
  n.className=cls
  return n
}
for(const b of document.querySelectorAll('[data-tab]')) b.onclick=()=>{
  if(b.dataset.tab==="health")diagnose()
  for(const other of document.querySelectorAll('[data-tab]')){
    el(other.dataset.tab).hidden=other!==b
    other.setAttribute('aria-pressed',String(other===b))
  }
}
let healthTicket=0
async function diagnose(){
  const ticket=++healthTicket
  const download=el('downloadHealth')
  download.disabled=true
  download.onclick=null
  const status=el('healthSummary'), cards=el('healthCards')
  status.textContent='正在读取本机记录…'
  cards.replaceChildren()
  try{
    const report=await api('diagnostics')
    if(ticket!==healthTicket)return
    let warnings=0
    function block(title,checks){
      const card=node('article','')
      card.append(node('h2',title))
      for(const c of checks){
        if(c.state==='warn')warnings++
        const row=node('div','','healthRow')
        row.append(node('span',c.label),node('span',c.value,'badge '+c.state))
        if(c.hint)row.append(node('small',c.hint))
        card.append(row)
      }
      cards.append(card)
    }
    block('本机组件与数据',report.checks)
    for(const account of report.accounts)block(account.id,account.checks)
    status.replaceChildren(node('span',(report.sample?'演示模式':'本机模式')+' · '+report.accounts.length+' 个账号 · '+warnings+' 项需检查'),
      node('small','读取于 '+new Date().toLocaleTimeString('zh-CN',{hour12:false})))
    if(report.download){
      const payload=JSON.stringify(report.download,null,2)
      download.onclick=()=>{
        const link=document.createElement('a')
        link.href=URL.createObjectURL(new Blob([payload],{type:'application/json'}))
        link.download='luce-diagnostics.json'
        link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),1000)
      }
      download.disabled=false
    }
  }catch{
    if(ticket!==healthTicket)return
    cards.replaceChildren()
    status.textContent='本机诊断不可用。请从当前终端的完整临时地址重新打开面板。'
  }
}
el('recheck').onclick=diagnose
const stickers=stickerLab(el)
const follow=followLab(el,text=>api('simulate',{scene:'group',rules:JSON.parse(el('json').value),text}))
let seq=0
async function refresh(path='accounts', data={}) {
  const id=++seq
  try {
    const r=await api(path,data)
    if(id!==seq)return
    el('error').hidden=true
    el('source').textContent=r.sample?'演示模式 · 虚构账号':'本机模式 · 仅回环'
    const box=el('account')
    const ids=r.accounts.map(a=>a.id)
    follow.enable(r.sample===true)
    stickers.enable(r.sample===true)
    syncReferenceSamples(r.sample,ids)
    if(JSON.stringify(ids)!==box.dataset.ids){
      const selected=box.value
      box.replaceChildren(new Option('仅在实验室试用',''),...ids.map(k=>new Option(k,k)))
      box.dataset.ids=JSON.stringify(ids)
      if(ids.includes(selected))box.value=selected
      else if(selected)box.onchange()
    }
    el('total').textContent=r.accounts.length
    el('ready').textContent=r.accounts.filter(a=>a.state==='ready').length
    el('paused').textContent=r.accounts.filter(a=>a.paused).length
    el('stamp').textContent='更新于 '+new Date().toLocaleTimeString()
    el('cards').replaceChildren()
    if (!r.accounts.length) el('cards').append(node('p','尚未配置账号。请在私人终端运行 gateway.py init，或使用 panel --sample 体验演示。'))
    for(const a of r.accounts){
      const card=node('article',''), left=node('div',''), center=node('div','')
      const mode=({ids:'仅编号',read:'只读',confirm:'确认回复'})[a.mode]||'未知'
      left.append(node('b',a.id+'  ·  '+a.transport.toUpperCase()),node('small',mode+' · '+a.groups+' 个群 · '+(a.rules<0?'规则错误，禁止入箱':a.rules+' 条规则')))
      const name=({ready:'正常',stale:'记录过期',idle:'未启动',stopped:'已停止'})[a.state]||'请检查'
      center.append(node('span',name+(a.paused?' · 收件已暂停':''),'badge'+(a.paused||a.state!=='ready'?' warn':'')),node('p',a.tip))
      if (a.wake!=='idle') center.append(node('small',a.wake==='accepted'?'上次唤醒已受理':'上次唤醒未确认'))
      const btn=node('button',a.paused?'恢复收件':'暂停收件')
      btn.onclick=async()=>{
        if(!confirm(btn.textContent+' · '+a.id+'？'+(a.paused?'后续新消息将按原配置入箱。':'已确认的回复仍可能发送。')))return
        btn.disabled=true
        await refresh('pause',{id:a.id,paused:!a.paused})
        btn.disabled=false
      }
      const manage=node('button','插件中心','primary')
      manage.disabled=a.id.startsWith('invalid-')
      if(manage.disabled){btn.disabled=true;center.replaceChildren(node('p','配置无效或面板编号重复，请核对账号目录。'))}
      manage.onclick=()=>openCenter(a.id)
      const actions=node('div','','tools')
      actions.append(manage,btn)
      card.append(left,center,actions)
      el('cards').append(card)
    }
  } catch {
    if(id!==seq)return
    follow.enable(false)
    // Local thumbnails can be viewed after refresh without retaining a session key.
    stickers.enable(!token && document.body.hasAttribute('data-sample'))
    syncReferenceSamples(false,[])
    el('error').textContent='操作未确认。请使用终端中的完整临时地址重新打开面板，核对状态。'
    el('error').hidden=false
    el('cards').replaceChildren()
    for(const k of ['total','ready','paused','stamp'])el(k).textContent='—'
  }
}
el('refresh').onclick=()=>refresh()
el('reset').onclick=async()=>{
  const ticket=++epoch
  try{const data=await api('example');if(ticket===epoch)display(data.rules)}
  catch{el('result').textContent='无法加载示例，请检查连接。'}
}
let traceId=0
for(const id of ['scene','text','traceMode'])el(id).oninput=()=>{
  traceId++
  el('result').textContent=''
}
el('test').onclick=async()=>{
  const ticket=++traceId
  try {
    const r=await api('trace',{scene:el('scene').value,mode:el('traceMode').value,text:el('text').value,rules:JSON.parse(el('json').value)})
    if(ticket!==traceId)return
    const policy=({pass:'通过',block:'已拦截',mask:'已遮盖',deny:'跳过'})[r.action]
    const payload=({none:'不入箱',ids:'仅编号和时间，不含正文',read:'含会话、发言人和处理后正文'})[r.payload]
    const lines=['1 · 授权检查　'+(r.action==='deny'?'未通过':'通过'),
      '2 · 规则处理　'+policy+(r.hits.length?' · '+r.hits.join('、'):''),
      '3 · 模拟入箱　'+payload]
    if(r.text)lines.push('本机规则结果　'+r.text)
    el('result').textContent=lines.join('\n')
  }catch{if(ticket===traceId)el('result').textContent='请检查规则格式、匹配范围和输入长度。'}
}
let loaded=null
const catalog=new Map()
const fields=['name','scope','action','match']
const same=(a,b)=>fields.every(k=>a[k]===b[k])
const enabled=(plugin,rules)=>plugin.rules.every(r=>rules.some(x=>same(x,r)))
const describe=r=>r.scope+' · '+r.action+' · '+JSON.stringify(r.match)
let epoch=0
function diff(rules){
  const box=el('changes')
  box.replaceChildren()
  if(!loaded){box.textContent='读取目标账号后可对比。';return}
  const old=new Map(loaded.rules.map(r=>[r.name,r]))
  const next=new Map(rules.map(r=>[r.name,r]))
  for(const [name,r] of old){
    if(!next.has(name))box.append(node('div','删除 · '+name+'\n'+describe(r),'minus'))
    else if(!same(r,next.get(name)))box.append(node('div','修改 · '+name+'\n'+describe(r)+' → '+describe(next.get(name)),'change'))
  }
  for(const [name,r] of next)if(!old.has(name))box.append(node('div','添加 · '+name+'\n'+describe(r),'plus'))
  const common=(m,n)=>[...m.keys()].filter(k=>n.has(k)).join('\n')
  if(common(old,next)!==common(next,old))box.append(node('div','共有规则顺序已调整','change'))
  const saved=new Map(loaded.plugins.map(p=>[p.plugin.split('@')[0],p]))
  for(const [id,p] of saved)if(!catalog.has(id))box.append(node('div','移除插件 · '+p.plugin,'minus'))
  for(const [id,p] of catalog){
    if(!saved.has(id))box.append(node('div','添加插件 · '+p.plugin,'plus'))
    else if(saved.get(id).source!==p.source)box.append(node('div','更新插件 · '+saved.get(id).plugin+' → '+p.plugin,'change'))
  }
  if(!box.childElementCount)box.textContent='与读取时一致'
}
function renderPlugins(rules){
  el('plugins').replaceChildren()
  for(const plugin of catalog.values()){
    const active=enabled(plugin,rules)
    const partial=!active&&plugin.rules.some(r=>rules.some(x=>x.name===r.name))
    const card=node('details','')
    const status=active?'已启用':partial?'同名或部分匹配':'未启用'
    card.append(node('summary',plugin.plugin+' · '+status+' · '+plugin.passed+' 项测试通过'))
    for(const r of plugin.rules)card.append(node('div',r.name+' · '+describe(r)))
    const toggle=node('button',active?'停用并预览':'启用并预览')
    toggle.disabled=partial
    toggle.onclick=()=>preview(active?rules.filter(x=>!plugin.rules.some(r=>same(x,r))):rules.concat(plugin.rules))
    const remove=node('button','移出列表，保留规则')
    remove.onclick=()=>{
      catalog.delete(plugin.plugin.split('@')[0])
      display(rules)
      info('已移出列表，规则保留为普通草稿。')
    }
    card.append(toggle,remove)
    el('plugins').append(card)
  }
}
function invalidate(){
  follow.reset()
  ++traceId
  ++epoch
  el('plugins').replaceChildren()
  el('changes').textContent='草稿已变动，请验证并对比。'
  el('result').textContent=''
}
function display(rules){
  invalidate()
  el('json').value=JSON.stringify(rules,null,2)
  renderPlugins(rules)
  diff(rules)
}
async function preview(candidate){
  const ticket=++epoch
  try{
    const source=candidate?JSON.stringify(candidate):el('json').value
    const rules=JSON.parse(source)
    if(!Array.isArray(rules))throw Error()
    const plugins=[...catalog.values()].filter(p=>enabled(p,rules)).map(p=>p.source)
    const result=await api('preview',{source,plugins})
    if(ticket!==epoch)return false
    display(result.rules)
    info('已验证 '+result.rules.length+' 条规则 · '+plugins.length+' 个启用插件 · 仅预览，未保存')
    return true
  }catch{
    if(ticket===epoch)info('验证失败，请检查规则格式、同名规则或插件组合测试。未保存。')
    return false
  }
}
el('json').oninput=invalidate
el('compare').onclick=()=>preview()
el('add').onclick=()=>el('pluginFile').click()
el('pluginFile').onchange=async()=>{
  const f=el('pluginFile').files[0],ticket=++epoch
  el('pluginFile').value=''
  if(!f)return
  try{
    if(f.size>32768||catalog.size>=24)throw Error()
    const source=await f.text()
    const plugin=await api('compile',{source})
    if(ticket!==epoch)return
    if(!plugin.plugin)throw Error()
    const id=plugin.plugin.split('@')[0]
    if(catalog.has(id))return info('插件 ID 重复，未添加。')
    const draft=await api('compile',{source:el('json').value})
    if(ticket!==epoch)return
    if(draft.plugin)throw Error()
    const files=[...catalog.values()].map(p=>p.source).concat(source)
    if(new Blob([JSON.stringify(files)]).size>65536)return info('插件列表超过 64 KiB，未添加。')
    catalog.set(id,{...plugin,source})
    renderPlugins(draft.rules)
    if(await preview())info(plugin.plugin+' 已添加 · '+plugin.passed+' 项测试通过 · 未保存')
  }catch{if(ticket===epoch)info('添加失败。请检查声明式插件格式、测试和大小。')}
}

const info=message=>{el('feedback').textContent=message}
const fail=()=>info('未完成。请检查 JSON、插件测试和配置版本。若其他窗口已保存，请先导出草稿，再重新读取。')
function showConfig(cfg){
  loaded=cfg
  catalog.clear()
  for(const plugin of cfg.plugins)catalog.set(plugin.plugin.split('@')[0],plugin)
  display(cfg.rules)
  el('save').disabled=false
  el('undo').disabled=!cfg.backup
  el('result').textContent=''
}
el('account').onchange=()=>{
  catalog.clear()
  invalidate()
  loaded=null
  el('save').disabled=el('undo').disabled=true
  el('json').value=''
  el('result').textContent=''
  info('请读取当前账号的规则，再编辑或导入。')
}
async function edit(op){
  const id=el('account').value
  if(!id)return info('请先选择配置目标。')
  if(op==='save'&&!await preview())return
  const ticket=++epoch
  const body={id}
  if(op!=='config'){
    if(!loaded||loaded.id!==id)return
    const source=op==='save'?el('json').value:''
    const summary=op==='save'?el('changes').innerText+'\n':''
    if(!confirm(summary+(op==='save'?'保存当前规则到 ':'恢复上一版规则到 ')+id+'？此操作将替换规则和插件列表，包含插件测试文本。'))return
    if(op==='save')body.plugins=[...catalog.values()].map(p=>p.source)
    Object.assign(body,{revision:loaded.revision,confirm:'SAVE',source})
  }
  try{
    const cfg=await api(op,body)
    if(ticket!==epoch)return
    showConfig(cfg)
    info(id+' · '+(op==='config'?'已读取':op==='save'?'已保存':'已恢复')+' '+cfg.rules.length+' 条规则')
    refresh()
  }catch(e){
    if(ticket!==epoch)return
    if(e.message==='409'){
      el('save').disabled=el('undo').disabled=true
      info('版本冲突，草稿已保留。请导出草稿，重新读取后再合并。')
    }else fail()
  }
}
el('load').onclick=()=>edit('config')
el('save').onclick=()=>edit('save')
el('undo').onclick=()=>edit('restore')
el('import').onclick=()=>el('pick').click()
el('pick').onchange=async()=>{
  const f=el('pick').files[0],ticket=++epoch
  el('pick').value=''
  if(!f)return
  if(f.size>32768)return info('请使用 32 KiB 以内的 JSON 文件。')
  try{
    const source=await f.text()
    const obj=await api('compile',{source})
    if(ticket!==epoch)return
    display(obj.rules)
    el('result').textContent=''
    info((obj.plugin?obj.plugin+' · '+obj.passed+' 项测试通过':'已验证规则')+' · 仅预览，未保存')
  }catch{fail()}
}
el('export').onclick=async()=>{
  try{
    const data=await api('compile',{source:el('json').value})
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([JSON.stringify(data.rules,null,2)],{type:'application/json'}))
    link.download='luce-rules.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),5000)
    info('已生成规则文件，不含账号配置。')
  }catch{fail()}
}
el('reset').onclick()
refresh()
setInterval(()=>{if(!document.hidden&&!el('home').hidden&&!hub.open)refresh()},15000)

// The center never reads the JSON editor's draft or changes its selected account.
const hub=el('pluginCenter')
const operations={install:'添加并启用',enable:'启用',disable:'停用',restore:'回滚',save:'实验室保存'}
let activeView=null,plan=null,serial=0,writing=false
function note(message,warning=false){
  el('centerNote').textContent=message
  el('centerNote').className=warning?'warn':''
}
function lockCenter(value){
  for(const b of hub.querySelectorAll('button,select'))b.disabled=value
  if(!value){
    el('centerUndo').disabled=!activeView?.backup||!!plan
    el('centerAdd').disabled=!!plan
    for(const b of el('centerList').querySelectorAll('button'))b.disabled=!!plan
  }
}
function clearPlan(){
  plan=null
  el('centerPreview').hidden=true
  el('centerDiff').textContent=''
  el('centerAction').textContent=''
  lockCenter(false)
}
function totals(view){
  return view.enabled+' / '+view.items.length+' 个启用 · '+view.rules+' 条规则'
}
function renderCenter(view){
  activeView=view
  el('centerBody').hidden=false
  el('centerTotals').textContent=totals(view)
  const list=el('centerList')
  list.replaceChildren()
  if(!view.items.length)list.append(node('p','暂无插件。可选择安装包中的 dot/sample.link.json 预览。'))
  for(const p of view.items){
    const row=node('div','','centerRow'),title=node('div','')
    title.append(node('b',p.name),node('small',p.count+' 条规则 · '+p.tests+' 项自测通过'))
    row.append(title,node('span',({on:'已启用',off:'已停用',partial:'部分匹配'})[p.state],'badge '+p.state))
    if(p.state==='partial')row.append(node('small','请在规则实验室核对同名规则。'))
    else{
      const button=node('button',p.state==='on'?'停用':'启用')
      button.onclick=()=>propose({action:p.state==='on'?'disable':'enable',name:p.name})
      row.append(button)
    }
    list.append(row)
  }
  const history=el('centerHistory')
  history.replaceChildren()
  if(!view.history.length)history.append(node('p','暂无变更记录。'))
  for(const item of view.history){
    const row=node('div','','healthRow')
    row.append(node('span',(operations[item.action]||'更新')+' '+item.name),
      node('small',new Date(item.at*1000).toLocaleString('zh-CN',{hour12:false})+' · 启用 '+item.enabled+' / '+item.total))
    history.append(row)
  }
  clearPlan()
}
function centerError(e){
  clearPlan()
  el('centerBody').hidden=true
  activeView=null
  note(e.message==='409'?'版本冲突，旧预览已失效。请重新读取此账号。':'无法确认当前配置，请重新读取并检查账号、权限和恢复记录。',true)
}
async function loadCenter(){
  const id=el('centerAccount').value,ticket=++serial
  clearPlan()
  activeView=null
  el('centerBody').hidden=true
  note('正在读取 '+id+'…')
  lockCenter(true)
  try{
    const view=await api('center',{id,action:'list'})
    if(ticket!==serial||!hub.open)return
    renderCenter(view)
    note('仅管理 '+id+' 的已保存配置，不使用实验室草稿。')
  }catch(e){if(ticket===serial)centerError(e)}
}
function openCenter(id){
  const box=el('centerAccount')
  box.replaceChildren(...[...el('account').options].filter(o=>o.value&&!o.value.startsWith('invalid-')).map(o=>new Option(o.value,o.value)))
  box.value=id
  hub.showModal()
  loadCenter()
}
async function propose(change){
  if(!activeView||plan)return
  const ticket=++serial
  const data={id:activeView.id,revision:activeView.revision,...change}
  lockCenter(true)
  try{
    const review=await api('center',data)
    if(ticket!==serial||!hub.open)return
    plan={...data,receipt:review.receipt}
    el('centerAction').textContent=operations[data.action]+' · '+data.id+' '+review.name
    const details=data.action==='restore'?'恢复整个账号的上一版规则与插件，其他账号不变。':
      data.action==='install'?'插件与自测文本将保存在本机。请仅使用虚构测试数据。':'仅变更当前账号的匹配规则。'
    const before=new Map(review.before.items.map(p=>[p.name,p.state]))
    const after=new Map(review.after.items.map(p=>[p.name,p.state]))
    const labels={on:'启用',off:'停用',partial:'部分匹配'}
    const changes=[]
    for(const key of new Set([...before.keys(),...after.keys()])){
      if(before.get(key)!==after.get(key))changes.push(key+' · '+(labels[before.get(key)]||'未安装')+' → '+(labels[after.get(key)]||'移除'))
    }
    if(!changes.length&&review.catalogChanged)changes.push('插件声明或列表顺序变更')
    const delta='规则新增 '+review.added+' 条，移除 '+review.removed+' 条'+(review.reordered?'，顺序已变更':'')
    el('centerDiff').textContent=[...changes,delta,details].join('\n')
    el('centerPreview').hidden=false
    note('校验通过，等待确认。')
    el('centerPreview').scrollIntoView({block:'nearest'})
  }catch(e){
    if(ticket!==serial)return
    if(e.message==='409')centerError(e)
    else note('预览失败，检查插件格式、同名或重叠规则和组合自测。未保存。',true)
  }finally{if(ticket===serial)lockCenter(false)}
}
el('centerApply').onclick=async()=>{
  if(!plan||writing)return
  writing=true
  lockCenter(true)
  try{
    const data=plan
    const result=await api('center',data)
    renderCenter(result)
    note(data.id+' · '+operations[data.action]+'成功。其他账号未变更。')
    if(loaded?.id===data.id){
      el('save').disabled=el('undo').disabled=true
      info('插件中心已更新此账号。请先导出需要保留的规则草稿，再重新读取。')
    }
    refresh()
  }catch(e){centerError(e)}
  finally{writing=false;lockCenter(false)}
}
el('centerCancel').onclick=()=>{clearPlan();note('预览已取消，未保存。')}
el('centerUndo').onclick=()=>propose({action:'restore'})
el('centerAdd').onclick=()=>el('centerFile').click()
el('centerFile').onchange=async()=>{
  const f=el('centerFile').files[0],ticket=++serial
  el('centerFile').value=''
  if(!f)return
  if(f.size>32768)return note('插件文件不能超过 32 KiB。',true)
  try{
    const source=await f.text()
    if(ticket===serial&&hub.open)await propose({action:'install',source})
  }catch{if(ticket===serial)note('文件读取失败。',true)}
}
el('centerAccount').onchange=loadCenter
el('centerReload').onclick=loadCenter
el('centerClose').onclick=()=>hub.close()
hub.oncancel=e=>{if(writing)e.preventDefault()}
hub.onclose=()=>{
  ++serial
  activeView=null
  clearPlan()
  el('centerBody').hidden=true
  el('centerList').replaceChildren()
  el('centerHistory').replaceChildren()
}
