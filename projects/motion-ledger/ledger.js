'use strict'
const maxBytes = 1048576
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x)
const clean = s => s.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g,'�')
const decimal = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i

function valueText(x) {
  if (Number.isFinite(x)) return String(x)
  if (Array.isArray(x) && x.length === 3 && x.every(Number.isFinite)) return JSON.stringify(x)
  return '未解析'
}

function frameText(x) {
  if (!object(x)) return valueText(x)
  return ['pre','post'].filter(k => Object.hasOwn(x,k))
    .map(k => k+' '+valueText(x[k])).join(' · ') || '未解析'
}

function inspectJSON(source) {
  const stop = () => { throw Error('超过检查上限，请先拆分文件。') }
  if (source.length > maxBytes || new TextEncoder().encode(source).length > maxBytes) stop()
  let root
  try { root = JSON.parse(source) } catch { throw Error('无法读取 JSON，请检查语法。') }
  let nodes = 0
  function visit(x,depth) {
    if (++nodes > 40000 || depth > 32) stop()
    if (x && typeof x === 'object') for (const k of Object.keys(x)) {
      if (k.length > 128) stop()
      visit(x[k],depth+1)
    }
  }
  visit(root,0)
  if (!object(root?.animations) || !Object.keys(root.animations).length)
    throw Error('缺少非空 animations 对象。')
  let bones = 0, keys = 0
  return Object.entries(root.animations).map(([name,a],i) => {
    if (i >= 64) stop()
    const issues = [], rows = []
    const length = a?.animation_length
    const valid = Number.isFinite(length) && length >= 0
    if (valid && length > 86400) stop()
    if (!object(a)) issues.push('缺少动画对象')
    if (length !== undefined && !valid) issues.push('声明时长未解析或超出范围')
    const entries = object(a?.bones) ? Object.entries(a.bones) : []
    if (!entries.length) issues.push('缺少非空 bones 对象')
    for (const [id,b] of entries) {
      if (++bones > 512) stop()
      const bone = clean(id)
      if (!object(b)) { issues.push(bone+' · 缺少骨骼对象'); continue }
      for (const type of ['rotation','position','scale']) {
        if (!Object.hasOwn(b,type)) continue
        const v = b[type], frames = [], seen = new Set()
        const row = {id,bone,type,frames,constant:null,unknown:0}
        rows.push(row)
        if (object(v) && (Object.hasOwn(v,'pre') || Object.hasOwn(v,'post')) &&
            Object.keys(v).some(k=>!['pre','post','lerp_mode'].includes(k))) {
          row.constant = '未解析'
          continue
        }
        if (!object(v) || Object.hasOwn(v,'pre') || Object.hasOwn(v,'post')) {
          row.constant = frameText(v)
          continue
        }
        if (!Object.keys(v).length) row.constant = '未解析'
        for (const [key,val] of Object.entries(v)) {
          if (!decimal.test(key) && !/^[+-]?(Infinity|NaN)$/i.test(key)) { row.unknown++; continue }
          if (++keys > 4000) stop()
          const t = Number(key), flags = []
          if (!Number.isFinite(t)) flags.push('非有限时间')
          else {
            if (Math.abs(t)>86400) stop()
            if (t<0) flags.push('负时间')
            if (valid && t>length) flags.push('超出声明时长')
            if (seen.has(t)) flags.push('重复规范化时间')
            seen.add(t)
          }
          if (flags.length) issues.push([bone,type,key+' s',...flags].join(' · '))
          frames.push({key,t,reason:flags.join(" · "),text:frameText(val),bad:!!flags.length})
        }
        frames.sort((x,y)=>(Number.isFinite(x.t)?x.t:Infinity)-(Number.isFinite(y.t)?y.t:Infinity))
      }
    }
    const all = rows.flatMap(r=>r.frames)
    return {id:name,structuralError:!entries.length || entries.some(([,b])=>!object(b)),boneIds:entries.map(([id])=>id),seconds:valid?length:null,name:clean(name),duration:valid?length+' s':'未声明或未解析',bones:entries.length,
      rows,issues,count:all.length,end:Math.max(valid?length:0,...all.map(f=>Number.isFinite(f.t)?f.t:0))||1,
      unknown:rows.reduce((n,r)=>n+r.unknown+Number(!!r.constant?.includes('未解析'))+
        r.frames.filter(f=>f.text.includes('未解析')).length,0)}
  })
}

function summary(a) {
  return ['Motion Ledger / 结构预检', '动画 '+a.name,'时长 '+a.duration,
    a.bones+' 骨骼 · '+a.rows.length+' 轨道 · '+a.count+' 关键帧',
    '未解析项 '+a.unknown,'检查提示 '+a.issues.length,...a.issues,
    '仅检查支持的 JSON 子集，未检查实际动作或碰撞。'].join('\n')
}

function validateImport(source) {
  const animations = inspectJSON(source)
  if (animations.some(a=>a.structuralError))
    throw Error('缺少非空 bones 或骨骼对象。')
  return animations
}

function compare(base,candidate) {
  const lines = ['Motion Ledger / 基线 → 候选','仅比较结构与有限时间，忽略帧值、表达式与插值。']
  function pairs(left,right,key) {
    const a = new Map(left.map(x=>[key(x),x]))
    const b = new Map(right.map(x=>[key(x),x]))
    return Array.from(new Set([...a.keys(),...b.keys()]),k=>[a.get(k),b.get(k)])
  }
  function tracks(a) {
    const map = new Map((a?.boneIds||[]).map(id=>[id,[]]))
    for (const row of a?.rows||[]) map.get(row.id).push(row)
    return [...map].map(([id,rows])=>({id,rows}))
  }
  function state(row) {
    if (!row) return '无'
    if (row.constant!==null) return row.constant.includes('未解析')?'静态（未解析）':'静态'
    return row.frames.length?'关键帧':'未解析'
  }
  function times(row) {
    return new Set((row?.frames||[]).map(f=>f.t).filter(Number.isFinite))
  }
  const minus = (a,b)=>[...a].filter(t=>!b.has(t))
  const label = (a,b)=>!a?'新增 ':!b?'移除 ':''
  for (const [a,b] of pairs(base,candidate,x=>x.id)) {
    lines.push('',label(a,b)+'动画 '+JSON.stringify((a||b).name))
    let duration = '时长 '+(a?.duration??'无')+' → '+(b?.duration??'无')
    if (a?.seconds!=null && b?.seconds!=null) {
      const diff = Number((b.seconds-a.seconds).toPrecision(12))
      duration += '（差值 '+(diff>0?'+':'')+diff+' s）'
    }
    lines.push(duration,'提示 '+(a?.issues.length??0)+' → '+(b?.issues.length??0)+
      ' · 未解析 '+(a?.unknown??0)+' → '+(b?.unknown??0))
    const start = lines.length
    for (const [x,y] of pairs(tracks(a),tracks(b),v=>v.id)) {
      const bone = JSON.stringify(clean((x||y).id))
      if (!x||!y) lines.push(label(x,y)+'骨骼 '+bone)
      for (const [l,r] of pairs(x?.rows||[],y?.rows||[],v=>v.type)) {
        const before = times(l), after = times(r)
        const added = minus(after,before), removed = minus(before,after)
        if (state(l)===state(r) && !added.length && !removed.length) continue
        lines.push(bone+' / '+(l||r).type+' · '+state(l)+' → '+state(r))
        if (added.length) lines.push('  新增时间 '+added.join(', ')+' s')
        if (removed.length) lines.push('  移除时间 '+removed.join(', ')+' s')
      }
    }
    if (start===lines.length) lines.push('骨骼、轨道状态与有限时间集合无变化')
  }
  return lines.join('\n')
}
function distribution(animation,rows) {
  const end = animation.seconds ?? animation.end
  const bins = Array(10).fill(0)
  let early = 0, late = 0, invalid = 0, fields = 0
  for (const row of rows) {
    fields += row.unknown
    for (const {t} of row.frames) {
      if (!Number.isFinite(t)) invalid++
      else if (t<0) early++
      else if (t>end) late++
      else bins[end ? Math.min(9,Math.floor(t/end*10)) : 0]++
    }
  }
  return {end,bins,early,late,invalid,fields}
}
if (typeof module !== 'undefined') module.exports = {inspectJSON,summary,compare,validateImport,distribution}
