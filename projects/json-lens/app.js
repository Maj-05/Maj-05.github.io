'use strict'
const find = selector => document.querySelector(selector)
const statusLine = find('p')
const buttons = document.querySelectorAll('.exports button, #replay')
const pathFilter = find('#path')
const operation = find('#op')
const rows = find('#rows')
let report
function reset(message='编辑完成后，点击比较。') {
  report = null
  find('#preview').hidden = true
  find('#preview').textContent = find('#verdict').textContent = ''
  buttons.forEach(button => button.disabled = true)
  pathFilter.value = operation.value = ''
  rows.replaceChildren()
  statusLine.textContent = message
}
const editors = [...document.querySelectorAll('article')].map(panel => {
  const area = panel.querySelector('textarea')
  const error = panel.querySelector('aside')
  const file = panel.querySelector('input')
  const [open, pretty] = panel.querySelectorAll('button')
  let revision = 0
  function edited() {
    revision++
    error.textContent = ''
    reset()
  }
  function set(text) {
    area.value = text
    edited()
  }
  function fail(issue) {
    error.textContent = issue.message
    area.focus()
    if (issue.offset !== undefined) area.setSelectionRange(issue.offset,issue.offset+1)
  }
  area.oninput = edited
  open.onclick = () => file.click()
  file.onchange = async () => {
    const data = file.files[0]
    file.value = ''
    if (!data) return
    edited()
    const current = revision
    try {
      if (data.size > 524288) throw Error()
      const text = new TextDecoder('utf-8',{fatal:true}).decode(await data.arrayBuffer())
      if (text.length > Lens.limit) throw Error()
      if (current === revision) set(text)
    } catch {
      if (current === revision) fail(Error('导入失败，请检查 UTF-8 编码与长度。原内容保留。'))
    }
  }
  pretty.onclick = () => {
    reset()
    try { set(Lens.format(area.value)) } catch (issue) { fail(issue) }
  }
  return {set, read() {
    error.textContent = ''
    try { return Lens.parse(area.value) } catch (issue) { fail(issue) }
  }}
})
const labels = {add:'新增',remove:'删除',type:'类型变化',value:'值变化'}
function render(change) {
  const row = document.createElement('div')
  row.className = 'row'
  function append(tag,text,style='') {
    const node = document.createElement(tag)
    node.className = style
    node.textContent = text
    row.append(node)
  }
  append('b',labels[change.op],change.op)
  append('code',change.path === '' ? '根节点 ""' : JSON.stringify(change.path))
  for (const key of ['before','after']) {
    if (Object.hasOwn(change,key)) {
      append('pre',(key === 'before' ? 'A  ' : 'B  ') + JSON.stringify(change[key]))
      row.lastChild.tabIndex = 0
    }
  }
  rows.append(row)
}
function run() {
  reset('请修正输入后再比较。')
  const values = editors.map(editor=>editor.read())
  if (values.includes(undefined)) return
  try {
    report = Lens.compare(...values)
    show()
    buttons.forEach(button => button.disabled = false)
  } catch (issue) { reset(issue.message) }
}
find('#run').onclick = run
document.addEventListener('keydown',event=>{
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault()
    run()
  }
})
find('#clear').onclick = () => editors.forEach(editor=>editor.set(''))
find('#example').onclick = () => {
  if (editors.some((_,i)=>document.querySelectorAll('textarea')[i].value) &&
      !confirm('用示例替换两侧内容？')) return
  editors[0].set(JSON.stringify({route:'/v1',retry:2,debug:true,tags:['dev']},null,2))
  editors[1].set(JSON.stringify({route:'/v2',retry:'2',timeout:null,tags:['dev','api']},null,2))
  run()
}
function show() {
  if (!report) return
  const visible = Lens.filter(report,pathFilter.value,operation.value)
  rows.replaceChildren()
  visible.forEach(render)
  statusLine.textContent = report.length
    ? '显示 ' + visible.length + ' / ' + report.length + ' 处差异'
    : '两份 JSON 一致'
}
pathFilter.oninput = operation.onchange = show
find('#reset').onclick = () => {
  pathFilter.value = operation.value = ''
  show()
}

function bindExports(copy,save,onlyStructure) {
  const title = onlyStructure ? '结构报告' : '完整报告'
  const serialize = () => JSON.stringify(onlyStructure ? Lens.structure(report) : report)
  copy.onclick = async () => {
    const current = report
    try {
      await navigator.clipboard.writeText(serialize())
      if (current === report) statusLine.textContent = '已复制' + title + '（全部 ' + report.length + ' 项）'
    } catch {
      if (current === report) statusLine.textContent = '剪贴板不可用，请下载 JSON'
    }
  }
  save.onclick = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([serialize()],{type:'application/json'}))
    link.download = onlyStructure ? 'json-lens-structure.json' : 'json-lens.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
}
bindExports(find('#copyStructure'),find('#saveStructure'),true)
bindExports(find('#copy'),find('#save'),false)
reset('粘贴两份 JSON，或载入示例体验。')

find('#replay').onclick = () => {
  const preview = find('#preview')
  preview.hidden = true
  preview.textContent = ''
  try {
    preview.textContent = Lens.replay(find('#left').value,find('#right').value,JSON.stringify(report))
    preview.hidden = false
    find('#verdict').textContent = '验证通过 · 回放结果与 B 结构和值一致'
  } catch (issue) {
    find('#verdict').textContent = issue.message
  }
}
