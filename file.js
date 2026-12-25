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
  watchSaved(refreshSaved)
}

if (i >= 0 && projects[i].slug === 'harbor') {
  document.querySelector('#detail-link').textContent='进入岬灯镇 ↗'
}
if (i >= 0 && projects[i].slug === 'luce-desktop') {
  document.querySelector('#detail-desc').insertAdjacentHTML('afterend', `
    <section class="luce-notes">
      <h2>陪伴时光 <small>v0.7.0-beta.1</small></h2>
      <ul>
        <li><b>专注与提醒</b>25 分钟番茄钟，也能自定 1 至 180 分钟提醒。</li>
        <li><b>好感互动</b>打招呼或完成专注积累好感，10 点解锁击掌。</li>
        <li><b>本机语音</b>按住说话填入草稿，核对后发送。可朗读最近的普通回复，需 Windows 语音包。</li>
        <li><b>聊天存档</b>手动加密保存最近 8 轮普通问答，切回同一接口和模型后继续。跳过附件、工具和记忆轮。</li>
        <li><b>人设收藏</b>给不同人设命名，预览后载入草稿。</li>
        <li><b>模型方案</b>分开收藏连接配置，可选择加密保存已记住的 Key。</li>
        <li><b>自绘动画</b>预览并调整自绘动作的帧速和播放方向。</li>
        <li><b>全屏免打扰</b>启用后遇到全屏窗口暂时隐藏，退出全屏再回来。</li>
      </ul>
      <p>Windows x64 便携版未签名。预览版与稳定版共用本机配置，请先退出旧版，到发布页核对 SHA256SUMS.txt。</p>
      <div class="hero-actions"><a class="solid-button" href="https://github.com/Maj-05/luce-desktop-public/releases/tag/v0.7.0-beta.1">预览版 0.7.0-beta.1 ↗</a>
      <a class="ghost-button" href="https://github.com/Maj-05/luce-desktop-public/releases/tag/v0.6.0">稳定版 0.6.0 ↗</a></div>
    </section>`)
}
