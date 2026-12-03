const i = projects.findIndex(p => p.slug === new URLSearchParams(location.search).get('id'))
if (i < 0) {
  document.querySelector('.file-page').innerHTML='<h1>未找到档案</h1><a href="catalog.html">返回项目目录</a>'
} else {
  const p = projects[i]
  document.querySelector('#detail-code').textContent = code(i)
  document.querySelector('#detail-kicker').textContent = 'PROJECT ARCHIVE / ' + labels[p.type]
  document.querySelector('#detail-title').textContent = p.name
  document.querySelector('#detail-type').textContent = labels[p.type]
  document.querySelector('#detail-tech').textContent = p.tech
  document.querySelector('#detail-status').textContent = p.status || (p.url ? '公开档案 / 已归档' : '概念记录 / 不公开文件')
  document.querySelector('#detail-desc').textContent = p.desc
  const link = document.querySelector('#detail-link')
  if (p.url) { link.href = p.url; link.style.display = '' }
  else { link.href = '#'; link.style.display = 'none' }
  document.title=p.name+' · MAJ–05'
  document.querySelector('#detail-prev').href=fileUrl((i+projects.length-1)%projects.length)
  document.querySelector('#detail-next').href=fileUrl((i+1)%projects.length)
}

if(i>=0){
  const save=document.querySelector('#save-file')
  function refreshSaved(){const on=savedSlugs().includes(projects[i].slug);save.textContent=on?'取消收藏':'收藏档案';save.setAttribute('aria-pressed',String(on))}
  save.onclick=()=>{toggleSaved(projects[i].slug);refreshSaved()}
  refreshSaved()
}
