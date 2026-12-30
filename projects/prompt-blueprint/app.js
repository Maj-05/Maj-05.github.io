'use strict'
const $ = id => document.getElementById(id)
const examples = {
  发布说明: ['{{project}} · {{version}} 发布说明\n\n本次更新\n{{changes}}\n\n欢迎试用 {{project}}，并告诉我们你的体验。', {project:'拾光手记',version:'v1.4',changes:'新增按月份归档，改善长文阅读体验。'}],
  测试问题: ['问题摘要  {{title}}\n环境  {{environment}}\n复现步骤\n{{steps}}\n预期  {{expected}}\n实际  {{actual}}'],
  接口文档: ['接口  {{method}} {{path}}\n用途  {{description}}\n示例响应\n{{response}}', {method:'GET',path:'/notes'}],
  空白模板: ['']
}
let doc, values, dirty = false, timer
function notify(message) {
  clearTimeout(timer)
  $('notice').textContent = message
  timer = setTimeout(() => $('notice').textContent = '', 5000)
}
function update() {
  $('copy').disabled = true
  $('preview').textContent = ''
  for (const [key] of doc.fields) {
    const empty = !values.get(key)?.trim()
    $('value-' + key).previousSibling.textContent = empty ? '待填写' : ''
  }
  try {
    const {text,missing} = Blueprint.render(doc, values)
    $('preview').textContent = text
    $('state').textContent = doc.errors.length ? '请修正模板语法' :
      missing.length ? '待填写 · ' + missing.join('、') : text.length + ' 字符'
    $('copy').disabled = !!(doc.errors.length || missing.length || !text.trim())
  } catch (e) { $('state').textContent = e.message }
}
function edit() {
  $('size').textContent = $('source').value.length + ' / 20000'
  $('fields').replaceChildren()
  $('include').checked = false
  try {
    doc = Blueprint.parse($('source').value)
  } catch (e) {
    doc = Blueprint.parse('')
    doc.errors.push(e.message)
  }
  $('issues').textContent = doc.errors.slice(0,5).join(' · ') +
    (doc.errors.length > 5 ? ' …共 ' + doc.errors.length + ' 处' : '')
  $('txt').disabled = $('json').disabled = !!doc.errors.length
  $('count').textContent = doc.fields.size + ' 个变量'
  for (const [key,positions] of doc.fields) {
    const label = document.createElement('label')
    const input = document.createElement('textarea')
    const badge = document.createElement('small')
    label.textContent = key + (positions.length > 1 ? ' · 重复位置 ' + positions.join('、') : '')
    input.id = 'value-' + key
    input.rows = 1
    input.maxLength = 4000
    input.placeholder = '输入内容，最多 4000 字符'
    input.value = values.get(key) ?? ''
    input.oninput = () => {
      dirty = true
      values.set(key,input.value)
      update()
    }
    label.append(badge,input)
    $('fields').append(label)
  }
  update()
}
function replace(template, initial, protect = false) {
  if (dirty && !confirm('替换当前草稿和变量值？尚未另存的修改会丢失。')) return
  $('source').value = template
  values = initial
  dirty = protect
  edit()
}
function example(name) {
  const [template,initial = {}] = examples[name]
  replace(template,new Map(Object.entries(initial)))
}
$('source').oninput = () => {
  dirty = true
  edit()
  for (const k of values.keys()) if (!doc.fields.has(k)) values.delete(k)
}
$('sample').onchange = event => {
  if (event.target.value) example(event.target.value)
  event.target.value = ''
}
$('load').onclick = () => $('file').click()
$('file').onchange = async event => {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  try {
    if (!/\.(txt|json)$/i.test(file.name) || file.size > 262144)
      throw Error('请选择 256 KiB 以内的 TXT 或 JSON')
    const text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
    const data = Blueprint.read(text,/\.json$/i.test(file.name))
    replace(data.doc.template,data.values,true)
  } catch (e) { notify(e instanceof SyntaxError ? 'JSON 格式错误' : e.message) }
}
for (const type of ['txt','json']) $(type).onclick = () => {
  try {
    const text = Blueprint.save(doc,values,type === 'json',$('include').checked)
    download(text,'blueprint.' + type)
    $('include').checked = false
  } catch (e) { notify(e.message) }
}
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('preview').textContent)
    notify('已复制预览')
  } catch {
    getSelection().selectAllChildren($('preview'))
    notify('已选中预览，请手动复制')
  }
}
example('发布说明')

function download(text, filename) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text],{type:'text/plain'}))
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href),30000)
}

let library = []
function showLibrary(items, index = 0) {
  library = items
  $('total').textContent = items.length + ' / 32'
  $('list').replaceChildren(...items.map(({name}) => new Option(name)))
  if (items.length) $('list').selectedIndex = index
  else $('list').append(new Option('尚无条目'))
  for (const id of ['list','open','rename','remove','exportAll'])
    $(id).disabled = !items.length
}
showLibrary([])
$('add').onclick = () => {
  try {
    const items = Blueprint.collection([...library,{name:$('title').value,template:$('source').value}])
    showLibrary(items,items.length - 1)
    $('title').value = ''
    notify('已保存模板原文，未保存变量值')
  } catch (e) { notify(e.message) }
}
$('open').onclick = () => {
  replace(library[$('list').selectedIndex].template,new Map())
}
$('rename').onclick = () => {
  const index = $('list').selectedIndex
  const name = prompt('新的模板名称',library[index].name)
  if (name === null) return
  try {
    const items = library.slice()
    items[index] = {...items[index],name}
    showLibrary(Blueprint.collection(items),index)
  } catch (e) { notify(e.message) }
}
$('remove').onclick = () => {
  const index = $('list').selectedIndex
  if (confirm('删除「' + library[index].name + '」？当前草稿会保留。'))
    showLibrary(library.filter((_,i) => i !== index))
}
$('exportAll').onclick = () => download(Blueprint.saveCollection(library),'blueprint-collection.json')
$('importAll').onclick = () => $('bundle').click()
$('bundle').onchange = async event => {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  try {
    if (!/\.json$/i.test(file.name) || file.size > Blueprint.limit)
      throw Error('请选择 256 KiB 以内的集合 JSON')
    const text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
    const items = Blueprint.readCollection(text)
    if (library.length && !confirm('用导入的 ' + items.length + ' 条模板替换整个集合？当前草稿会保留。')) return
    showLibrary(items)
    notify('已导入 ' + items.length + ' 个模板')
  } catch (e) { notify(e instanceof SyntaxError ? 'JSON 格式错误' : e.message) }
}
