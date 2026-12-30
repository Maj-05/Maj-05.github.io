'use strict'
const $ = id => document.getElementById(id)
const examples = [
  {swing:{animation_length:2,bones:{
    arm:{rotation:{0:[0,0,0],0.5:[30,0,0],1:{pre:[0,0,0],post:[-5,0,0]},2:[0,0,0]}},
    base:{position:{0:[0,0,0],1:[0,1,0],2:[0,0,0]},scale:1}
  }},hold:{animation_length:1,bones:{arm:{rotation:[20,0,0]}}}},
  {offset:{animation_length:1,bones:{tip:{position:{'-0.1':0,'0.5':1,'0.50':2,1.2:3,Infinity:4}}}}},
  {dynamic:{bones:{hub:{rotation:['query.time',0,0]}}},empty:{}}
]
function add(parent,tag,text,cls='') {
  const el = document.createElement(tag)
  el.textContent = text
  el.className = cls
  parent.append(el)
  return el
}
let data = [], current, version = 0
function clearView() {
  version++
  current = null
  data = []
  $('work').hidden = true
  for (const id of ['rows','issues','detail','animation','result','stats','axis','warnings']) $(id).replaceChildren()
  $('filter').value = $('sample').value = $('file').value = ''
  $('status').textContent = '最多 1 MiB · 不上传，不自动保存'
}
function loadSource(source,label) {
  try {
    data = inspectJSON(source)
    data.forEach((a,i)=>add($('animation'),'option',a.name||'（空名称）').value=i)
    $('status').textContent = label+' · '+data.length+' 个动画'
    $('work').hidden = false
    choose()
  } catch(e) { $('status').textContent = e.message }
}
$('reset').onclick = clearView
$('open').onclick = ()=>$('file').click()
$('file').onchange = async () => {
  const file = $('file').files[0]
  if (!file) return
  clearView()
  const ticket = version
  if (file.size>maxBytes) { $('status').textContent='文件超过 1 MiB'; return }
  try {
    const source = await file.text()
    if (ticket===version) loadSource(source,'本地文件')
  } catch { if (ticket===version) $('status').textContent='读取失败' }
}
$('sample').onchange = () => {
  const i = $('sample').selectedIndex-1
  clearView()
  if (i>=0) loadSource(JSON.stringify({animations:examples[i]}),'合成示例 '+(i+1))
}
function choose() {
  current = data[$('animation').selectedIndex]
  $('filter').value = $('result').textContent = ''
  $('stats').textContent = summary(current).split('\n').slice(2,5).join(' · ')
  $('warnings').textContent = '检查提示 · '+current.issues.length
  $('issues').replaceChildren()
  for (const msg of current.issues) add($('issues'),'p',msg)
  $('axis').textContent = '0 — '+current.end+' s　◆ 关键帧　橙色为异常，越界或非有限值靠边显示'
  draw()
}
function draw() {
  const rows = $('rows')
  rows.replaceChildren()
  $('detail').textContent = '选择时间标记或下方秒数'
  const query = $('filter').value.toLowerCase()
  for (const r of current.rows) {
    if (!r.bone.toLowerCase().includes(query)) continue
    const row = add(rows,'div','','row')
    add(row,'strong',r.bone+' / '+r.type+' · '+r.frames.length+' 帧')
    if (r.constant!==null) add(row,'pre','静态 · '+r.constant)
    if (r.unknown) add(row,'p','未解析字段 '+r.unknown)
    if (!r.frames.length) continue
    const lane = add(row,'div','','lane')
    const list = add(row,'div','','times')
    for (const f of r.frames) {
      const dot = add(lane,'button','◆',f.bad?'bad':'')
      dot.style.left = (Number.isFinite(f.t)?Math.max(0,f.t/current.end*100):100)+'%'
      dot.tabIndex = -1
      dot.setAttribute('aria-label',f.key+' 秒')
      const btn = add(list,'button',f.key+' s'+(f.bad?' !':''),f.bad?'bad':'')
      dot.onclick = btn.onclick = () => {
        for (const el of rows.querySelectorAll('.selected')) el.classList.remove('selected')
        btn.classList.add('selected')
        dot.classList.add('selected')
        $('detail').textContent = r.bone+' / '+r.type+'\n'+f.key+' s\n'+f.text
        if (matchMedia('(max-width:760px)').matches) {
          rows.querySelector('.inline')?.remove()
          add(row,'pre',$('detail').textContent,'inline')
        }
      }
    }
  }
  if (!rows.childElementCount) add(rows,'p','没有匹配的受支持轨道')
}
$('animation').onchange = choose
$('filter').oninput = draw
$('copy').onclick = async () => {
  const a = current
  try {
    await navigator.clipboard.writeText(summary(a))
    if (a===current) $('result').textContent='已复制'
  } catch { if (a===current) $('result').textContent='剪贴板不可用，请下载 TXT' }
}
$('save').onclick = () => {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([summary(current)],{type:'text/plain;charset=utf-8'}))
  link.download = 'motion-ledger.txt'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
