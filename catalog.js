const filters = [...document.querySelectorAll('[data-filter]')]
const input = document.querySelector('#search')
const sort = document.querySelector('#sort')
let category, page
function restore() {
  const params = new URLSearchParams(location.search)
  input.value = params.get('q') || ''
  category = filters.some(b => b.dataset.filter === params.get('category')) ? params.get('category') : 'all'
  sort.value = params.get('sort') === 'recent' ? 'recent' : 'archive'
  page = Number(params.get('page')) || 1
  render()
}
const size = 6
function url(n) {
  const query = new URLSearchParams()
  if (category !== 'all') query.set('category', category)
  if (input.value) query.set('q', input.value)
  if (sort.value === 'recent') query.set('sort', 'recent')
  if (n > 1) query.set('page', n)
  return 'catalog.html' + (query.size ? '?' + query : '')
}
function render() {
  const search = input.value.trim().toLowerCase().replace('file-', 'file–')
  const matches = projects.map((p,i) => ({p,i})).filter(({p,i}) =>
    (category === 'all' || p.type === category) &&
    [code(i),p.name,p.tech,p.desc,labels[p.type]].join(' ').toLowerCase().includes(search))
  if (sort.value === 'recent') matches.reverse()
  const pages = Math.max(1, Math.ceil(matches.length / size))
  page = Math.min(pages, Math.max(1, Math.floor(page)))
  filters.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filter === category)))
  document.querySelector('#project-grid').innerHTML = matches.slice((page-1)*size,page*size).map(({p,i}) =>
    `<a class="card" href="${fileUrl(i)}"><div class="card-meta"><span class="card-icon">${p.icon}</span><span>${code(i)} / ${labels[p.type]}</span></div><h3>${p.name}</h3><p>${p.desc}</p><div class="card-bottom">${p.tech}</div></a>`
  ).join('') || '<p class="empty">未找到匹配的项目</p>'
  document.querySelector('#result-count').textContent = '共 '+matches.length+' 个项目'
  document.querySelector('#pager').innerHTML = pages > 1 ? Array.from({length:pages},(_,i) =>
    `<a href="${url(i+1).replaceAll('&','&amp;').replaceAll('"','&quot;')}" aria-label="第 ${i+1} 页" ${page===i+1?'aria-current="page"':''}>${i+1}</a>`).join('') : ''
}
function refresh(push) {
  page = 1
  if (push) history.pushState(null, '', url(page))
  else history.replaceState(null, '', url(page))
  render()
}
filters.forEach(b => b.onclick = () => {
  if (category === b.dataset.filter && page === 1) return
  category = b.dataset.filter
  refresh(true)
})
sort.onchange = () => refresh(true)
input.oninput = () => refresh(false)
window.addEventListener('popstate', restore)
window.addEventListener('pageshow', event => { if (event.persisted) restore() })
restore()
