const totalFiles = String(projects.length).padStart(2, '0') + ' FILES'
document.querySelectorAll('[data-total-files]').forEach(el => { el.textContent = totalFiles })
document.querySelector('#status-count').textContent = totalFiles

const labels = { mods: '游戏模组', plugins: '机器人插件', tools: '工具与方案', games: '原创游戏' }
function code(i) { return 'FILE–' + String(i + 1).padStart(2, '0') }

const themeToggle = document.querySelector('#theme-toggle')
const saved = localStorage.getItem('maj05-theme')
if (saved) document.documentElement.dataset.theme = saved
themeToggle.onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  document.documentElement.dataset.theme = next
  localStorage.setItem('maj05-theme', next)
  document.querySelector('meta[name="theme-color"]').content = next === 'dark' ? '#1b1d1b' : '#e8e5e1'
  window.dispatchEvent(new Event('themechange'))
}


function fileUrl(i) { return 'project.html?id=' + projects[i].slug }

function savedSlugs() {
  try {const ids=JSON.parse(localStorage.getItem('maj05-saved'));return Array.isArray(ids)?ids:[]} catch{return []}
}
function watchSaved(refresh) {
  refresh()
  window.addEventListener('pageshow', event => { if (event.persisted) refresh() })
  window.addEventListener('storage', event => {
    if (event.storageArea === localStorage && (event.key === 'maj05-saved' || event.key === null)) refresh()
  })
}
function toggleSaved(slug) {
  const ids=savedSlugs()
  localStorage.setItem('maj05-saved',JSON.stringify(ids.includes(slug)?ids.filter(id=>id!==slug):[...ids,slug]))
}
document.documentElement.dataset.motion=localStorage.getItem('maj05-motion')||'auto'
let audioContext
document.addEventListener('click',e=>{
  if(localStorage.getItem('maj05-sound')!=='on'||!e.target.closest('button,input,select'))return
  if(!window.AudioContext)return
  audioContext ||= new AudioContext()
  const osc=audioContext.createOscillator(),gain=audioContext.createGain(),t=audioContext.currentTime
  osc.frequency.setValueAtTime(540,t);osc.frequency.exponentialRampToValueAtTime(310,t+.065)
  gain.gain.setValueAtTime(.045,t);gain.gain.exponentialRampToValueAtTime(.001,t+.075)
  osc.connect(gain).connect(audioContext.destination);osc.start(t);osc.stop(t+.08)
})
