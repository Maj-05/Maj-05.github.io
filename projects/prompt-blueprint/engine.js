'use strict'
const Blueprint = (() => {
  const bytes = text => new TextEncoder().encode(text).length
  function check(ok, message) {
    if (!ok) throw Error(message)
  }
  function parse(template) {
    check(typeof template === 'string' && template.length <= 20000, '模板必须是文本且最多 20000 字符')
    const fields = new Map(), errors = [], parts = []
    let last = 0, start = -1, count = 0
    for (const match of template.matchAll(/{{|}}/g)) {
      const i = match.index
      if (template[i+2] === match[0][0]) errors.push('多余括号 @' + (i+3))
      if (match[0] === '{{') {
        if (start >= 0) errors.push('嵌套起始符 @' + (i + 1))
        start = i
      } else if (start < 0) errors.push('多余结束符 @' + (i + 1))
      else {
        const name = template.slice(start + 2, i)
        if (!/^[A-Za-z_][A-Za-z_0-9]{0,63}$/.test(name) || name in Object.prototype || name === 'prototype')
          errors.push('非法变量 @' + (start + 1) + '「' + name.slice(0, 65) + '」')
        else {
          if (!fields.has(name)) fields.set(name, [])
          fields.get(name).push(start + 1)
          check(fields.size <= 64 && ++count <= 512, '最多 64 个变量、512 处引用')
          parts.push(template.slice(last, start), {name})
          last = i + 2
        }
        start = -1
      }
    }
    if (start >= 0) errors.push('未闭合 @' + (start + 1))
    parts.push(template.slice(last))
    return {template, fields, parts, errors}
  }
  function render(doc, values) {
    const missing = [...doc.fields.keys()].filter(k => !values.get(k)?.trim())
    let text = ''
    for (const part of doc.parts) {
      text += typeof part === 'string' ? part :
        missing.includes(part.name) ? '{{' + part.name + '}}' : values.get(part.name)
      check(text.length <= 100000, '预览超出 100000 字符')
    }
    return {text, missing}
  }
  function read(text, json) {
    check(bytes(text) <= 262144, '文件超过 256 KiB')
    const data = json ? JSON.parse(text) : {template:text}
    const record = x => x && typeof x === 'object' && !Array.isArray(x)
    check(record(data) && Object.keys(data).every(k => ['template','values'].includes(k)), '文档仅接受 template 和 values')
    const doc = parse(data.template)
    const {values = {}} = data
    check(record(values), 'values 必须是对象')
    for (const [k,v] of Object.entries(values))
      check(doc.fields.has(k) && typeof v === 'string' && v.length <= 4000, '变量未知或值不是 4000 字符以内的文本')
    return {doc, values:new Map(Object.entries(values))}
  }
  function save(doc, values, json, include = false) {
    const data = {template:doc.template}
    if (include && json)
      data.values = Object.fromEntries([...values].filter(([k]) => doc.fields.has(k)))
    const text = json ? JSON.stringify(data,null,2) : doc.template
    check(bytes(text) <= 262144, '导出超出 256 KiB')
    return text
  }
  return {parse,render,read,save}
})()
if (typeof module !== 'undefined') module.exports = Blueprint
