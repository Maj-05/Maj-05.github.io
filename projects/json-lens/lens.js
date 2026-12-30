'use strict'
const Lens = (() => {
  const limit = 131072
  const json = JSON.stringify

  // Compare exact decimal coefficients and scales across a Number round trip.
  function decimal(token) {
    const [mantissa, exponent = '0'] = token.replace(/^-/, '').split(/[eE]/)
    const [integer, fraction = ''] = mantissa.split('.')
    const digits = (integer + fraction).replace(/^0+/, '')
    if (!digits) return '0'
    let end = digits.length
    while (digits[end-1] === '0') end--
    return digits.slice(0,end) + 'e' + (Number(exponent) - fraction.length + digits.length)
  }

  function parse(source) {
    if (source.length > limit) throw Error('输入超过 131072 个 UTF-16 单元')
    let value
    try {
      value = JSON.parse(source)
    } catch (error) {
      const match = / at position (\d+)(?: \(line \d+ column \d+\))?$/.exec(error.message)
      if (!match) throw Error('JSON 语法错误，请检查引号、逗号与括号')
      const offset = Number(match[1])
      const lines = source.slice(0, offset).split(/\r\n?|\n/)
      const issue = Error('JSON 语法错误 · 第 ' + lines.length + ' 行，第 ' + (lines.at(-1).length + 1) + ' 列')
      issue.offset = offset
      throw issue
    }
    // Scan valid JSON before formatting or comparison to reject ambiguous input.
    const stack = []
    for (const [token] of source.matchAll(/"(?:[^"\\]|\\.)*"\s*:?|[{}[\]]|-?\d[\d.eE+-]*/g)) {
      if (token === '{' || token === '[') {
        stack.push(new Set())
        if (stack.length > 64) throw Error('嵌套超过 64 层')
      } else if (token === '}' || token === ']') stack.pop()
      else if (token.endsWith(':')) {
        const key = JSON.parse(token.slice(0,-1))
        if (stack.at(-1).has(key)) throw Error('存在重复对象键')
        stack.at(-1).add(key)
      } else if (/^[-0-9]/.test(token)) {
        const n = Number(token)
        if (!Number.isFinite(n) || (Number.isInteger(n) && !Number.isSafeInteger(n)) ||
            decimal(token) !== decimal(String(n)))
          throw Error('数字超出支持范围，请使用字符串保存高精度数据')
      }
    }
    return value
  }

  function format(source) {
    const result = json(parse(source), null, 2)
    if (result.length > limit) throw Error('格式化后超过输入上限')
    return result
  }

  const kind = v => v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v
  function compare(left, right) {
    const changes = []
    let size = 2
    function visit(a,b,path) {
      if (a === b) return
      const type = kind(a)
      let op
      if (a === undefined) op = 'add'
      else if (b === undefined) op = 'remove'
      else if (type !== kind(b)) op = 'type'
      else if (type === 'object' || type === 'array') {
        const keys = type === 'array'
          ? Array.from({length:Math.max(a.length,b.length)}, (_,i)=>String(i))
          : [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()
        for (const key of keys) {
          visit(Object.hasOwn(a,key) ? a[key] : undefined,
                Object.hasOwn(b,key) ? b[key] : undefined,
                path + '/' + key.replaceAll('~','~0').replaceAll('/','~1'))
        }
        return
      } else op = 'value'
      const row = {op,path}
      if (a !== undefined) row.before = a
      if (b !== undefined) row.after = b
      size += json(row).length + 1
      if (changes.length >= 500 || size > 524288) throw Error('差异超过 500 项或报告过长，请分段比较')
      changes.push(row)
    }
    visit(left,right,'')
    return changes
  }
  function structure(changes) {
    return changes.map(({op,path}) => ({op,path}))
  }

  function filter(changes,query,operation) {
    return changes.filter(({op,path}) =>
      (!operation || operation === op) &&
      (query === '""' ? path === '' : path.includes(query)))
  }

  return {parse,format,compare,limit,structure,filter}
})()
if (typeof module !== 'undefined') module.exports = Lens
