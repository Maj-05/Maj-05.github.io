const totalFiles = String(projects.length).padStart(2, '0') + ' FILES'
document.querySelectorAll('[data-total-files]').forEach(el => { el.textContent = totalFiles })
document.querySelector('#status-count').textContent = totalFiles

const labels = { mods: '游戏模组', plugins: '机器人插件', tools: '工具与方案' }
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
