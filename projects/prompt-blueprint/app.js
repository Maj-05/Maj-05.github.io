'use strict'
const $ = id => document.getElementById(id)
const examples = {
  发布说明: ['{{project}} · {{version}} 发布说明\n\n本次更新\n{{changes}}\n\n欢迎试用 {{project}}，并告诉我们你的体验。', {project:'拾光手记',version:'v1.4',changes:'新增按月份归档，改善长文阅读体验。'}],
  测试问题: ['问题摘要  {{title}}\n环境  {{environment}}\n复现步骤\n{{steps}}\n预期  {{expected}}\n实际  {{actual}}'],
  接口文档: ['接口  {{method}} {{path}}\n用途  {{description}}\n示例响应\n{{response}}', {method:'GET',path:'/notes'}],
  空白模板: ['']
}
let doc, values, notes, dirty = false, timer
function notify(message) {
  clearTimeout(timer)
  $('notice').textContent = message
  timer = setTimeout(() => $('notice').textContent = '', 5000)
}
function update() {
  $('copy').disabled = true
  $('preview').textContent = ''
  const fields = Blueprint.definitions(doc,values)
  const missingCount = fields.filter(field => field.missing).length
  $('locate').hidden = !missingCount
  $('locate').textContent = '定位首个缺失项 · 共 ' + missingCount + ' 项'
  for (const {name:key,missing:empty} of fields) {
    $('status-' + key).textContent = empty ? '待填写' : '已填写'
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
$('locate').onclick = () => {
  const first = Blueprint.definitions(doc,values).find(field => field.missing)
  if (first) $('value-' + first.name).focus()
}
function buildGuide() {
  $('definitions').textContent = doc.fields.size ? '' : '当前没有变量'
  for (const {name,count} of Blueprint.definitions(doc)) {
    const label = document.createElement('label')
    label.textContent = name + ' · 必填 · ' + count + ' 处引用'
    const state = document.createElement('small')
    state.id = 'status-' + name
    const note = document.createElement('textarea')
    note.id = 'note-' + name
    note.rows = 1
    note.maxLength = 200
    note.autocomplete = 'off'
    note.placeholder = '添加填写说明（可选）'
    note.value = notes.get(name) ?? ''
    note.oninput = () => {
      dirty = true
      notes.set(name,note.value)
      $('help-' + name).textContent = note.value
    }
    label.append(state,note)
    $('definitions').append(label)
  }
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
  buildGuide()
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
    const help = document.createElement('span')
    help.id = 'help-' + key
    help.textContent = notes.get(key) ?? ''
    label.append(help,badge,input)
    $('fields').append(label)
  }
  update()
}
function replace(template, initial, protect = false, descriptions = new Map()) {
  if (dirty && !confirm('替换当前草稿和变量值？尚未另存的修改会丢失。')) return
  $('source').value = template
  notes = new Map(descriptions)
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
  for (const k of notes.keys()) if (!doc.fields.has(k)) notes.delete(k)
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
const savedNotes = new Map()
function previewItem() {
  const item = library[$('list').selectedIndex]
  $('snapshot').hidden = !item
  $('original').textContent = item?.template ?? ''
  const fields = item ? Blueprint.definitions(Blueprint.parse(item.template)) : []
  $('required').textContent = fields.length ?
    '打开后需填写 · ' + fields.map(field => field.name).join('、') : '无需填写变量'
}
$('list').onchange = previewItem
function showLibrary(items, index = 0) {
  library = items
  $('total').textContent = items.length + ' / 32'
  $('list').replaceChildren(...items.map(({name}) => new Option(name)))
  if (items.length) $('list').selectedIndex = index
  else $('list').append(new Option('尚无条目'))
  for (const id of ['list','open','rename','remove','exportAll'])
    $(id).disabled = !items.length
  previewItem()
}
showLibrary([])
$('add').onclick = () => {
  try {
    const items = Blueprint.collection([...library,{name:$('title').value,template:$('source').value}])
    savedNotes.set(items.at(-1).name,new Map(notes))
    showLibrary(items,items.length - 1)
    $('title').value = ''
    notify('已保存原文和说明，未保存变量值')
  } catch (e) { notify(e.message) }
}
$('open').onclick = () => {
  const item = library[$('list').selectedIndex]
  replace(item.template,new Map(),false,savedNotes.get(item.name))
}
$('rename').onclick = () => {
  const index = $('list').selectedIndex
  const name = prompt('新的模板名称',library[index].name)
  if (name === null) return
  try {
    const items = library.slice()
    items[index] = {...items[index],name}
    const validated = Blueprint.collection(items)
    const old = library[index].name
    const descriptions = savedNotes.get(old)
    savedNotes.delete(old)
    if (descriptions) savedNotes.set(validated[index].name,descriptions)
    showLibrary(validated,index)
  } catch (e) { notify(e.message) }
}
$('remove').onclick = () => {
  const index = $('list').selectedIndex
  if (confirm('删除「' + library[index].name + '」？当前草稿会保留。')) {
    savedNotes.delete(library[index].name)
    showLibrary(library.filter((_,i) => i !== index))
  }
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
    if (library.length && !confirm('用导入的 ' + items.length + ' 条模板替换整个集合及其说明？当前草稿会保留。')) return
    savedNotes.clear()
    showLibrary(items)
    notify('已导入 ' + items.length + ' 个模板')
  } catch (e) { notify(e instanceof SyntaxError ? 'JSON 格式错误' : e.message) }
}
