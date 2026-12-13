/* ---------- Archive array canvas（抽出式 · 跟随焦点） ---------- */
const scene = document.querySelector('#archive-scene')
const pen = scene.getContext('2d')
const reduced = localStorage.getItem('maj05-motion') === 'off' ? {matches:true} : matchMedia('(prefers-reduced-motion: reduce)')
const stage = document.querySelector('#array-stage')
const N = projects.length

let selected = 0      // 当前选中的档案编号 0..N-1
let prev = -1         // 上一本（正在放回）
let lift = 1          // 当前抽出进度 0→1
let prevLift = 0      // 上一本放回进度 1→0
let frame = 0
let wave = null
let breathe = 0
let accessStart = null
let accessProgress = 0
let lastFrame = 0
function ease(value) {
  const t = Math.min(1, Math.max(0, value))
  return t*t*(3-2*t)
}

const PER_ROW = 10    // 每排 10 本，放满继续下一排
const ROW0 = 1        // 焦点区起始排（与原版构图一致）
const COL0 = 4        // 焦点区起始列（与原版一致）

/** 第 i 本档案在书架上的格子 */
function slot(i) {
  return { row: ROW0 + Math.floor(i / PER_ROW), col: COL0 + (i % PER_ROW) }
}

// Put the selected file above the text card rather than sliding the page.
function focus(i) {
  const {row,col}=slot(i)
  return {x:col*46-row*52+76,y:row*106+col*12-88}
}
let panFrom=focus(0),panTo=panFrom,panStart=null
function panAt(now) {
  if(panStart===null)return panTo
  const t=ease((now-panStart)/430)
  return {x:panFrom.x+(panTo.x-panFrom.x)*t,y:panFrom.y+(panTo.y-panFrom.y)*t}
}
function geometry(now) {
  const w = scene.clientWidth, h = scene.clientHeight
  if (!w || !h) return null
  const density = Math.min(devicePixelRatio || 1, localStorage.getItem("maj05-quality")==="low"?1:2)
  if (scene.width !== Math.round(w * density) || scene.height !== Math.round(h * density)) {
    scene.width = Math.round(w * density)
    scene.height = Math.round(h * density)
  }
  pen.setTransform(1,0,0,1,0,0)
  pen.clearRect(0,0,scene.width,scene.height)
  const center=panAt(now), compact=w<480
  const ax=w*(compact?.56:.62), ay=h*(compact?.245:.37)
  const scale=Math.max(w/820,h/470)*(1+.24*ease((accessProgress-.24)/.76))
  pen.setTransform(scale*density,0,0,scale*density,(ax-center.x*scale)*density,(ay-center.y*scale)*density)
  return {left:center.x-ax/scale,right:center.x+(w-ax)/scale,
    top:center.y-ay/scale,bottom:center.y+(h-ay)/scale}

}

function face(points, fill) {
  pen.beginPath()
  points.forEach(([x, y], i) => i ? pen.lineTo(x, y) : pen.moveTo(x, y))
  pen.closePath()
  pen.fillStyle = fill
  pen.fill()
}

function waveHeight(row, col, now) {
  if (!wave) return 0
  const t = (now - wave.start) / 1000
  if (t > 1.6) { wave = null; return 0 }
  const dist = Math.abs(row - wave.row) * 0.9 + Math.abs(col - wave.col) * 0.12
  const phase = t - dist * 0.12
  if (phase < 0 || phase > 0.7) return 0
  return 30 * Math.sin((phase / 0.7) * Math.PI) * Math.exp(-t * 1.4)
}

function paint(now = performance.now()) {
  if (!pen) return
  const rect=geometry(now)
  if (!rect) return
  const dark = document.documentElement.dataset.theme === 'dark'
  const top = dark ? '#3a3d38' : '#e3ded4'
  const sideA = dark ? '#242723' : '#bcb6aa'
  const sideB = dark ? '#31352f' : '#d8d2c7'
  const label = dark ? '#8f8a7f' : '#706f67'
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()

  const cur = slot(selected)
  const old = prev >= 0 ? slot(prev) : null
  // Draw enough rows for the moving viewport, even beyond the last actual file.
  // Project the screen bounds back onto the rack grid, allowing room for raised files.
  const {left,right,top:visibleTop,bottom}=rect
  const rowAt=(x,y)=>(y+54-12*x/46)/(106+52*12/46)
  const firstRow=Math.floor(rowAt(right,visibleTop-95))
  const lastRow=Math.ceil(rowAt(left-160,bottom+240))
  for (let row=firstRow;row<=lastRow;row++) {
    const firstCol=Math.floor((left+52*row-153)/46)
    const lastCol=Math.ceil((right+52*row)/46)
    for(let col=firstCol;col<=lastCol;col++) {
      const isCur = row === cur.row && col === cur.col
      const isOld = old && row === old.row && col === old.col
      // 抽出：当前本升起，上一本放回；其余完全不动
      const raise = isCur ? 36 * ease(lift) + 16*ease(accessProgress/.35) + 67*ease((accessProgress-.35)/.65) : isOld ? 36 * prevLift : 0
      const chosen = isCur || isOld
      const wh = waveHeight(row, col, now)
      const breath = isCur ? breathe * 6 : 0
      const labelText = isCur || isOld ? 'FILE-' + String((isCur ? selected : prev) + 1).padStart(2, '0') : 'MAJ / ARCHIVE'

      const x = col * 46 - row * 52
      const y = row * 106 + col * 12 - 54 - raise - wh - breath
      const g = pen.createLinearGradient(x, y, x + 82, y + 85)
      g.addColorStop(0, chosen ? accent : sideA)
      g.addColorStop(.35, chosen ? top : sideB)
      g.addColorStop(.8, sideB)
      g.addColorStop(1, sideA)
      face([[x + 19, y + 3], [x + 153, y - 73], [x + 153, y + 6], [x + 19, y + 83]], g)
      face([[x, y], [x + 19, y + 3], [x + 19, y + 83], [x, y + 80]], chosen ? accent : sideA)
      face([[x, y], [x + 134, y - 77], [x + 153, y - 73], [x + 19, y + 3]], chosen ? (dark ? '#f0ece4' : '#fffdf4') : top)
      face([[x + 6, y + 8], [x + 13, y + 9], [x + 13, y + 13], [x + 6, y + 12]], chosen ? accent : label)
      pen.save()
      pen.transform(1, -.57, 0, 1, x + 31, y + 9)
      pen.fillStyle = label
      pen.font = '6px monospace'
      pen.fillText(labelText, 0, 0)
      pen.restore()
    }
  }
}

function loop(now) {
  const delta = Math.min(50, Math.max(0, now-lastFrame))
  lastFrame = now
  if (accessStart !== null) accessProgress = Math.min(1,(now-accessStart)/650)
  if(panStart!==null&&now-panStart>=430)panStart=null
  let moving = panStart!==null
  if (lift < 1) { lift = Math.min(1, lift + delta/350); moving = true }
  if (prevLift > 0) { prevLift = Math.max(0, prevLift - delta/350); moving = true }
  if (!wave && breathe > 0) breathe = Math.max(0, breathe - delta/700)
  if (prevLift === 0 && prev >= 0) prev = -1
  paint(now)
  if (accessStart !== null && accessProgress >= 1) {
    accessStart = null
    showDetail(selected)
    return
  }
  if (accessStart !== null || moving || wave || breathe > 0) frame = requestAnimationFrame(loop)
}

function sync(emitWave = true) {
  const p = projects[selected]
  document.querySelector('#record-name').textContent = p.name
  document.querySelector('#record-category').textContent = 'PROJECT ARCHIVE / ' + labels[p.type]
  document.querySelector('#position').textContent = String(selected + 1).padStart(2, '0') + ' / ' + N
  document.querySelector('#readout-code').textContent = code(selected)
  document.querySelector('#readout-type').textContent = labels[p.type]
  document.querySelector('#readout-index').textContent = String(selected + 1).padStart(2, '0') + ' / ' + N
  const open = document.querySelector('#record-open')
  open.textContent = p.url || p.status ? 'ACCESS FILE →' : 'READ CONCEPT →'
  open.onclick = requestAccess
  if (emitWave && !reduced.matches) {
    const s = slot(selected)
    wave = { row: s.row, col: s.col, start: performance.now() }
  }
  if (reduced.matches) {
    lift=1; prev=-1; prevLift=0; wave=null; breathe=0; panStart=null
    cancelAnimationFrame(frame); paint(); return
  }
  lastFrame = performance.now()
  breathe = 1
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(loop)
}

/** 换一本：上一本放回、新的一本抽出，画面跟进。 */
function pick(index) {
  const target = ((index % N) + N) % N
  if (target === selected) return
  accessStart=null; accessProgress=0
  const now=performance.now()
  panFrom=panAt(now)
  panTo=focus(target)
  panStart=reduced.matches?null:now
  prev = selected
  prevLift = lift
  selected = target
  lift = 0
  sync()
}

function step(delta) { pick(selected + delta) }

document.querySelector('#previous').onclick = () => step(-1)
document.querySelector('#next').onclick = () => step(1)
new ResizeObserver(() => paint()).observe(stage)

addEventListener('keydown', e => {
  if (!booted || e.target.closest?.('button,a,input,textarea')) return
  if (/input|textarea/i.test(document.activeElement?.tagName || '')) return
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { step(1); e.preventDefault() }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { step(-1); e.preventDefault() }
  else if (e.key === 'Enter') { requestAccess(); e.preventDefault() }
})

/* ---------- Detail dialog ---------- */

function requestAccess() {
  if (accessStart !== null) return
  if (reduced.matches) { showDetail(selected); return }
  accessStart=performance.now()
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(loop)
}

function showDetail(i) { location.assign(fileUrl(i)) }
addEventListener('themechange', () => paint())
/* ---------- Boot ---------- */
const boot = document.querySelector('#boot')
let booted = false
function finishBoot() { if (booted) return; booted = true; boot.classList.add('done'); sync(true) }
setTimeout(finishBoot, 2100)
addEventListener('keydown', finishBoot, { once: true })
boot.addEventListener('click', finishBoot, { once: true })
if (reduced.matches) { boot.style.display = 'none'; finishBoot() }

if (location.hash === '#catalog' || location.hash === '#about') location.replace(location.hash.slice(1)+'.html')
