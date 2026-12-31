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
  if (p.slug === 'pocket-reader' || p.slug === 'update-radar') {
    const reader = p.slug === 'pocket-reader'
    const version = reader ? 'v0.1.7' : 'v0.2.4'
    document.querySelector('#detail-desc').textContent += reader
      ? ' 在阅读页输入中文、英文或特殊字符，按回车或点「搜索」。英文不区分大小写，符号按字面匹配。按书中顺序最多列出 30 个匹配章节，每章显示首处命中的纯文本摘录。支持跨行匹配和分页定位。点「退出定位」清除高亮，保留当前位置。无法核对匹配位置时回到章首。阅读进度仍按章保存，高亮和查询不持久化。搜索不联网，关闭搜索、切书或删除当前书籍后清空。'
        + ' JSON 备份可迁移字号、行距、宽度、主题和分页开关。导入时优先保留本机已有的阅读偏好并提示。若本机没有已保存的偏好，备份中的偏好会随书架一起恢复，导入成功后立即生效。旧备份仍可导入，其他设置不导出。偏好不合法时拒绝整份备份。'
        + ' 升级时请保持联网，等新版离线缓存安装完成且 Service Worker 激活后，刷新所有已打开的阅读器标签页，再断网使用。删除书籍时一并删除关联书签，任一步失败都会全部回滚。其他标签页翻章或收藏时，若书籍已删除，阅读器会提示并返回书架，不会重新写入已删书籍。删除不影响其他书籍、书源规则或历史孤立书签。已通过 8 组 Chromium 回归和 9 项 Node.js 测试，并验证了旧版升级后的离线使用。尚未在实体手机或 Safari 上验证。'
        + ' 重开旧书时只重建支持的标题、段落、换行和本地图片，不加载外部封面或正文图片，也不改写原章节。'
        + ' Service Worker 按注册路径预缓存含书内搜索模块在内的 15 项应用外壳资源，跳过书源、OPDS 和带查询参数的请求。新版保留旧共享缓存，但不再读取。已在 Chromium 中实测同一站点下两个路径的升级和离线重载，书架、图片、书签和进度保持不变。同源部署仍共用 IndexedDB 书架。'
        + ' JSON 备份包含进度、书签、书源规则和新导入的 EPUB 图片。导入前会校验整份备份，书籍、书签、规则和需要恢复的偏好在同一事务中写入，失败时全部回滚。同 ID 时保留本机记录并跳过冲突书籍的备份书签。图片随书保存可能增大备份体积。旧图片链接若已失效，需重新导入原 EPUB，原进度和书签仍在旧记录中。'
      : ' 按订阅和源地址分别保存 ETag 与 Last-Modified。建立首轮基线或宿主接受推送并记录历史后才更新标记。宿主抛错或明确返回 false 时保留旧标记，稍后重试。重定向时不转发条件请求头。旧订阅无需迁移。Node.js 20、22、24、26 四组 CI 均通过。Node.js 24 下 JSON 和 SQLite 各通过 58 项合成检查。仅使用模拟宿主，未验证真实订阅源或 QQ 送达。'
    for (const [id, path, title] of [
      ['release', '/releases/tag/' + version, '查看 ' + version + ' 发布说明 ↗'],
      ['source', '/archive/refs/tags/' + version + '.zip', '下载 ' + version + ' 源码 ZIP ↗'],
    ]) {
      const action = link.cloneNode(false)
      action.id = p.slug + '-' + id
      action.href = p.url + path
      action.textContent = title
      link.before(action)
    }
    const historyVersions = reader ? ['v0.1.6', 'v0.1.5', 'v0.1.4', 'v0.1.3'] : ['v0.2.3', 'v0.2.2']
    for (const historyVersion of historyVersions) {
      for (const [path, label] of [
        ['/releases/tag/' + historyVersion, '发布说明'],
        ['/archive/refs/tags/' + historyVersion + '.zip', '源码 ZIP'],
      ]) {
        const previous = link.cloneNode(false)
        previous.removeAttribute('id')
        previous.className = 'ghost-button'
        previous.href = p.url + path
        previous.textContent = '历史版 ' + historyVersion + ' ' + label + ' ↗'
        link.before(previous)
      }
    }
  }
  if (p.slug === 'plugin-doctor' || p.slug === 'release-audit') {
    const doctor = p.slug === 'plugin-doctor'
    document.querySelector('#detail-desc').textContent += doctor
      ? ' 在工具目录运行 node doctor.mjs "/path/to/plugin"。根包和 bundle 分别检查 imports 中明确以 ./ 开头的文件路径，不跟随外部依赖或别名，不展开通配符。imports 和 exports 各限 128 个节点、12 层深度。另检查 bin 字符串或命令映射（最多 128 个命令），跳过 browser 替换映射。缺失入口提示复核，越界、符号链接或文件目标指向目录时报错。另检查 files 的前 128 项，只核对明确列出的文件和目录，不展开通配符。缺失项可能由构建生成，仅提示复核。工具不执行插件或打包命令，也不推断 npm 最终会分发哪些文件。支持 JSON 报告。条件导出支持嵌套对象和数组。单个备选缺失只提示，能确认所有备选都缺失时才报错。静态检查不模拟 Node.js 的加载过程。Ubuntu 和 Windows 上的 Node.js 22、24 四组 CI 各通过 40 项合成测试，未在真实宿主或 QQ 上实测。'
      : ' 运行 python3 release_audit.py --compare old.zip new.zip，分别校验两个包。都通过后列出新增、删除及未压缩大小或 CRC-32 发生变化的同名条目。任一包校验失败时退出码为 1，加 --json 时 diff 为 null。变动路径可能包含敏感信息，分享日志前请检查。大小和 CRC 相同不能证明内容一致或安全。单包检查示例为 python3 release_audit.py --require-tree site/ --forbid-tree site/src/ demo.zip，要求 site/ 下至少有一个后代条目，且 site/src/ 下没有后代条目。目录参数须以 / 结尾，目录自身不计，显式空子目录也算后代。--require 和 --forbid 仍按完整相对路径精确匹配。所有匹配均区分大小写。不展开通配符，不扫描嵌套压缩包，也不能保证发现所有敏感信息。检查时不联网、不解压到磁盘、不执行包内文件。单包输入上限为 128 MiB，最多 10,000 个条目，累计解码上限为 512 MiB。不支持 ZIP64 或加密包。Ubuntu 和 Windows 上的 Python 3.10、3.12 四组 CI 均通过合成测试。未在 macOS 或实际用户包上验证。'
    const version = doctor ? 'v0.5.0' : 'v0.4.0'
    const source = link.cloneNode(false)
    source.id = p.slug + '-source'
    source.href = p.url + '/archive/refs/tags/' + version + '.zip'
    source.textContent = '下载 ' + version + ' 源码 ZIP ↗'
    link.before(source)
    const previous = link.cloneNode(false)
    previous.id = p.slug + '-history'
    previous.className = 'ghost-button'
    previous.href = p.url + '/archive/refs/tags/v0.1.0.zip'
    previous.textContent = '历史版 v0.1.0 源码 ZIP ↗'
    link.after(previous)
    const history = ['v0.3.0', 'v0.2.0']
    if (doctor) history.unshift('v0.4.0')
    for (const tag of history) {
      const prior = previous.cloneNode(false)
      prior.id = p.slug + '-history-' + tag.slice(1).replaceAll('.', '')
      prior.href = p.url + '/archive/refs/tags/' + tag + '.zip'
      prior.textContent = '历史版 ' + tag + ' 源码 ZIP ↗'
      previous.before(prior)
    }
  }
  // frameflow/ ← https://github.com/Maj-05/frameflow-local/tree/79ecf2e81a2ac4f7abfb47a8d092eb8d0c07b941 (v0.3.0, MIT)
  // palette-lab/ ← https://github.com/Maj-05/palette-lab-local/tree/da42be69514d14e2ab93d7ed635c396bef8763ce (v0.3.0, MIT)
  // sprite-sheet-lab/ ← https://github.com/Maj-05/sprite-sheet-lab/tree/85a3eefbf33e66bf144e9511fb4a49ed2c7b133c (v0.3.0, MIT)
  // json-lens/ ← https://github.com/Maj-05/json-lens-local/tree/8f7f1d261d82c1bdab686500384506dc37858340 (v0.3.0, MIT)
  // motion-ledger/ ← https://github.com/Maj-05/motion-ledger-local/tree/e19d776007096a9808184046a6a79a32de5ff62b (v0.3.0, MIT)
  // prompt-blueprint/ ← https://github.com/Maj-05/prompt-blueprint-local/tree/4cfdd446faa2700c7d6f7ababc23aa70fc9d73fc (v0.3.0, MIT)
  const pixelTool = ['sprite-sheet-lab', 'frameflow', 'palette-lab'].includes(p.slug)
  if (pixelTool || ['json-lens', 'prompt-blueprint', 'motion-ledger'].includes(p.slug)) {
    document.querySelector('#detail-desc').textContent += pixelTool
      ? ' 可直接打开工具，所选图片只在当前浏览器内处理，不上传、不自动保存。用浏览器返回即可回到档案。也可在本机运行源码。'
      : ' 可直接打开工具，输入内容只在浏览器本地处理，不上传、不自动保存。请勿输入密钥或敏感配置。用浏览器返回即可回到档案。也可在本机运行源码。'
    const openTool = document.createElement('a')
    openTool.className = link.className
    openTool.href = 'projects/' + p.slug + '/'
    openTool.textContent = '打开工具 →'
    link.before(openTool)
  }
  if (['frameflow', 'json-lens', 'sprite-sheet-lab', 'palette-lab', 'prompt-blueprint', 'motion-ledger'].includes(p.slug)) {
    const version = 'v0.3.0'
    const source = link.cloneNode(false)
    source.id = p.slug + '-source'
    source.href = p.url + '/archive/refs/tags/' + version + '.zip'
    source.textContent = '下载 ' + version + ' 源码 ZIP ↗'
    link.before(source)
    const history = ['v0.2.0', 'v0.1.0']
    for (const tag of history) {
      const previous = link.cloneNode(false)
      previous.id = p.slug + (tag === 'v0.1.0' ? '-history' : '-history-020')
      previous.href = p.url + '/archive/refs/tags/' + tag + '.zip'
      previous.textContent = '历史版 ' + tag + ' 源码 ZIP ↗'
      link.before(previous)
    }
  }
  if (p.slug === 'json-lens' || p.slug === 'sprite-sheet-lab') {
    const json = p.slug === 'json-lens'
    document.querySelector('#detail-desc').textContent +=
      ' 下载并解压源码，在项目目录启动本地静态服务器，用浏览器打开 index.html。'
      + (json
        ? ' 对象按键比较，数组按位置比较。解析器提供错误位置时，可定位到对应行列。类型和路径筛选只改变视图，复制和下载均包含全部差异。仅结构报告只含 op 和 path，路径和键名仍可能敏感。点击「回放并验证」，在 A 的独立副本上应用本次全部差异，再与 B 核对。只读预览和完整报告可能含敏感值，分享前请检查。修改输入会清除预览。不接受外部补丁，不支持通用 RFC 6902 JSON Patch。断网环境下用合成数据验证了导入、编辑、错误定位、结构对比、复制和下载。'
        : ' 切分时可裁剪单帧的透明边缘，默认关闭。开启后，JSON 保留原格坐标和原始尺寸，并记录裁剪偏移和尺寸。全透明帧导出为 1 × 1 透明像素。裁掉区域的隐藏 RGB 无法恢复。拼接和切分时可下载帧坐标 JSON。坐标从左上角 (0, 0) 起算，序号从 1 开始。切分时可指定前几格为有效帧。分享前请检查文件名。静态非交错 8 位 RGBA PNG 可保留透明像素的四通道原值。其他静态 PNG 经 Canvas 转换时可能有色差或舍入。图片只在本地处理，不上传。使用合成 PNG 验证了导入、拼接和切格，并逐字节核对 RGBA 数据。')
      + ' Windows 和 Ubuntu 上的 Node.js 22、24 四组 CI 均通过。浏览器测试使用 320、390 和 1440 像素宽的 Chromium，未验证 file:// 直接打开或实体触屏设备。'
  }
  if (p.slug === 'frameflow') {
    document.querySelector('#detail-desc').textContent += ' 下载并解压源码，在项目目录运行 python -m http.server 8000 --bind 127.0.0.1 启动本地静态服务器，用 Chromium 打开 http://127.0.0.1:8000/ 即可试播内置的几何风轮示例。文件只在本地处理。默认时长初始为 100 毫秒，调整后对跟随默认的帧和后续导入生效。独立时长随帧移动，点「本帧恢复默认」即可取消覆盖。末帧暂停后可继续播放剩余时间。至少两帧才能导出 APNG，动画保留逐帧时长。ZIP 按当前帧序编号，不记录时长。圆形遮罩默认关闭。开启后以短边为直径，圆外透明，保留画布尺寸。关闭即可还原。下载后可查看文件字节数。部分平台只显示首帧，不能保证通过平台审核。Windows 和 Ubuntu 上的 Node.js 22、24 四组编码测试均通过。断网环境下使用合成 PNG，在 320、390 和 1440 像素宽的 Chromium 中验证了导入、排序、删除和预览，并独立核对了导出文件的 CRC、帧时长、循环、逐帧像素及 ZIP 内容。未验证实体手机或 QQ 转发。'
  }
  if (p.slug === 'palette-lab') {
    document.querySelector('#detail-desc').textContent += ' 解压源码后，在项目目录运行 python3 -m http.server 8000 --bind 127.0.0.1 启动本地静态服务器，用新版 Chromium 打开 http://127.0.0.1:8000/。文件只在本地处理。支持非交错静态 PNG，包括 1、2、4、8 位索引色和灰度，以及 8 位灰度加透明度、RGB 和 RGBA。也支持每通道 16 位的灰度、灰度加透明度、RGB 和 RGBA。先用原始样本匹配 tRNS 透明键，再将各通道（含透明度）除以 257 并四舍五入到 8 位。转换有精度损失。不支持全透明图片、交错 PNG 或 APNG。可用十六进制输入纯黑、纯白等色值。Windows 和 Ubuntu 上的 Node.js 22、24 四组测试均通过。使用合成图片在断网 Chromium 中验证了 320、390 和 1440 像素宽度下的导入、取色、键盘编辑、错误提示和复制，并逐像素核对导出的 PNG，包括全透明像素的 RGB。未验证真实模型贴图、直接打开本地文件或实体手机。'
  }
  if (p.slug === 'prompt-blueprint') {
    document.querySelector('#detail-desc').textContent += ' 解压后运行 node serve.js，打开 http://127.0.0.1:8173/。本地静态服务器仅监听回环地址，提供四个公开静态文件。用 {{project}} 标记变量，同名变量只需填写一次。仅做单次纯文本替换，不解析表达式或执行输入，不连接 AI，无需账号，不自动上传或保存。变量说明仅作提示，不参与替换或导出。保存条目时会在本页内存中保留一份说明副本，不保存变量值。选择条目可预览原文和所需变量，不套用草稿中的值。导入含非法变量的模板不会覆盖草稿或集合。本页模板集最多保存 32 条，导入文件和紧凑导出各限 256 KiB。刷新或关闭页面会清空集合。集合 JSON 只含名称和模板原文，不含变量值。打开条目会清空变量值。导入集合会替换整个集合，保留当前草稿。单模板 TXT 和默认 JSON 只导出模板，勾选包含变量值后，单模板 JSON 会写入明文值。断网 Chromium 在 320、390 和 1440 像素宽度下用合成数据验证了剪贴板和导出。未验证直接打开本地文件。'
  }
  // https://github.com/Maj-05/lantern-route/tree/f1aa095747b8e273ada00859ddb15e886b6214bf (v0.3.0, MIT)
  if (p.slug === 'lantern-route') {
    document.querySelector('#detail-desc').textContent += ' 点击或轻触航道，顺时针旋转 90°。键盘用 Tab 进入航图，方向键移动，空格或回车旋转。每次旋转计一步，提示不计步。撤销会扣回步数，已解锁的关卡仍可进入。重开、切关或刷新会清空操作记录。首次通关记下步数，之后只有用更少步数通关才会刷新纪录。旧存档保留进度，未知成绩显示为「—」。确认清除进度时也会清除个人最佳。记录仅保存在本机浏览器，不保存未完成的布局，无需账号，也没有联网排行。用浏览器返回即可回到档案。'
    const play = document.createElement('a')
    play.className = link.className
    play.href = 'projects/lantern-route/'
    play.textContent = '开始游戏 →'
    link.before(play)
    const source = link.cloneNode(false)
    source.id = 'lantern-route-source'
    source.href = p.url + '/archive/refs/tags/v0.3.0.zip'
    source.textContent = '下载 v0.3.0 源码 ZIP ↗'
    link.before(source)
    const previous = link.cloneNode(false)
    previous.id = 'lantern-route-history'
    previous.className = 'ghost-button'
    previous.href = p.url + '/archive/refs/tags/v0.1.0.zip'
    previous.textContent = '历史版 v0.1.0 源码 ZIP ↗'
    const recent = previous.cloneNode(false)
    recent.id = 'lantern-route-history-020'
    recent.href = p.url + '/archive/refs/tags/v0.2.0.zip'
    recent.textContent = '历史版 v0.2.0 源码 ZIP ↗'
    link.after(recent, previous)
  }
  if (p.slug === 'motion-ledger') {
    document.querySelector('#detail-desc').textContent += ' 解压后在项目目录运行 python3 -m http.server 8000 --bind 127.0.0.1 启动本地静态服务器，打开 http://127.0.0.1:8000/。单文件可独立预检。按骨骼和轨道联合筛选时，柱图只统计筛选范围内的关键帧，摘要仍覆盖当前动画。有效声明时长分为十段，零时长只用一段。缺失或无效时参考最大正时间，没有正时间则用一秒。负时间、超时和非有限时间单独计数，不进入柱图。非数字字段可能是元数据，仅提示数量。导入基线和候选后，按名称区分大小写，对比全部动画的结构、轨道时间、声明时长和静态状态。对比报告不含文件路径或帧值，动画和骨骼名称仍可能敏感，分享前请检查。只比较结构与时间，不比较帧值或插值。仅支持部分 Bedrock 风格 JSON，不执行表达式，无法判断实际动作效果或模型穿模。Windows 和 Ubuntu 上的 Node.js 22、24 四组逻辑测试均通过。断网 Chromium 在 320、390 和 1440 像素宽度下用合成数据验证了导入、动画切换、筛选、时间轴、异常提示、复制和下载。未验证真实模型、直接打开本地文件或实体手机。'
  }
  if (p.slug === 'moss-image') {
    const commit = '73e17c8a578770372ebd4c8750bbef3fc48755be'
    document.querySelector('#detail-desc').textContent += ' 官方 Base 管线支持文生图及每条提示生成多张图。FastAPI 的 /generate 是本方案拟议的接口，图生图、多 LoRA 叠加和批量参数矩阵尚未验证。建议默认仅监听本机，用环境变量 MOSS_API_KEY 注入密钥。远程调用会经网络传输提示词、可选输入图和生成结果，未经授权不得公开。JSON、Python 和 Bash 示例已通过静态检查，实际显存需求与推理性能尚未实测。'
    for (const [id, path, title] of [
      ['readme', 'README.md', '部署方案'],
      ['usage', 'API_USAGE.md', '调用示例'],
      ['api', 'API_CALL.md', '接口提案'],
      ['source', null, '下载源码 ZIP（73e17c8）'],
    ]) {
      const action = link.cloneNode(false)
      action.id = 'moss-image-' + id
      action.className = 'ghost-button'
      action.href = p.url + (path ? '/blob/' + commit + '/' + path : '/archive/' + commit + '.zip')
      action.textContent = title + ' ↗'
      link.before(action)
    }
  }
  if (p.slug === 'workshop') {
    const commit = '2802e57d3cf000fe31e72af6483c1bfd03f93619'
    document.querySelector('#detail-desc').textContent += ' 运行 node cli.mjs plan-source <源目录>，只查看目录项和文件类型，列出相对路径、过滤原因和计数。不读取源文件内容或凭据，不写文件，不联网。清单可能包含敏感文件名，名称检查无法保证文件内没有秘密。预览沿用归档时的路径检查，包括大小写和 Unicode NFC 重名、文件与目录冲突、常见 Windows 保留名及已知生成路径。预览不检查输出目录，也无法预知实际工坊预览图的文件名。发现冲突时，工具会在创建输出目录和复制文件前停止。源文件与生成文件的路径及大小写完全相同时，仍优先保留生成版。源目录与输出目录重叠或输出目录非空时拒绝写入。工具先在临时目录构建归档，预览图下载、格式检查或文件复制失败时会清理临时目录。只有指定 --push 才会上传，范围仅限本次清单中的文件。Windows 和 Ubuntu 上的 Node.js 18、24 四组 CLI 合成测试均通过。未验证真实 Steam 访问、实际上传、目录并发修改或 Windows 桌面环境，检查范围不涵盖所有文件系统。'
    const source = link.cloneNode(false)
    source.id = 'workshop-source'
    source.href = p.url + '/archive/' + commit + '.zip'
    source.textContent = '下载源码 ZIP（' + commit.slice(0, 7) + '）↗'
    link.before(source)
    const recent = link.cloneNode(false)
    recent.id = 'workshop-history-841f5a4'
    recent.className = 'ghost-button'
    recent.href = p.url + '/archive/841f5a46c60ae9de6fb79ed902120363242f2c58.zip'
    recent.textContent = '历史源码 ZIP（841f5a4）↗'
    const previous = link.cloneNode(false)
    previous.id = 'workshop-history'
    previous.className = 'ghost-button'
    previous.href = p.url + '/archive/d0cb3d1ff57c9da0920d4c2604af47cb13502935.zip'
    previous.textContent = '历史源码 ZIP（d0cb3d1）↗'
    link.after(recent, previous)
  }
  if (p.slug === 'hunt') {
    const commit = '5f60d87760e287ee5856ac344a1e9d6b2fa400a8'
    document.querySelector('#detail-desc').textContent += ' 服务会校验端口和空白查询，错误响应不再暴露内部异常。三组回归测试均通过，测试使用合成上游数据，实际启动本地 HTTP 服务并调用 CLI。主分支 CI 已通过，尚未验证真实上游服务。'
    const source = link.cloneNode(false)
    source.id = 'hunt-source'
    source.href = p.url + '/archive/' + commit + '.zip'
    source.textContent = '下载源码 ZIP（' + commit.slice(0, 7) + '）↗'
    link.before(source)
  }
  if (p.slug === 'pocket-tools' || p.slug === 'memewiki') {
    const pocket = p.slug === 'pocket-tools'
    const commit = pocket
      ? '2f4ad3e9a3c3e043ba19196b166c0f5f68e47047'
      : '3605b083354db90d75f04a5b964db48bedc39708'
    document.querySelector('#detail-desc').textContent += pocket
      ? ' compare_files 的可选参数 offset 默认为 0，原有调用方式和返回字段保留。startOffset 和 endOffsetExclusive 表示实际比较范围（不含终点），scannedBytes 是扫描字节数，firstDiffOffset 无差异时为 -1。长度不同或窗口内存在差异时，comparison=different。等长文件仅局部匹配时，comparison=unknown。complete=false 表示未覆盖两个完整文件。只有完整比较且相同时才返回 identical=true。检测到大小或修改时间变化会报错，但无法保证发现所有并发改写。Pocket Search 的 forget_dir 可移除指定目录及子目录的索引，不读取或删除源文件。它只接受明确的绝对目录路径，区分大小写，拒绝根目录、相对路径和含 .. 的路径。原目录已不存在时仍可使用。其他目录的索引和词频不变，重启后移除结果保留，保存失败时回滚。此操作不保证物理擦除，也不会清理旧备份。重新索引父目录后，文件可能再次出现。Search 重启时恢复指定索引，按目录和扩展名刷新时会清除旧词和已删除文件的记录，重复刷新不会累加词频。含相对路径的旧索引只能查询，请另选索引文件重建。Convert 保留匹配的开头和连续空行，转义表格中的反斜杠、竖线、尖括号和 &，将换行转换为 <br>。三个工具均通过 Windows 和 Ubuntu 的 MCP stdio 合成测试。在 Windows Server 2025 上，三个工具均用 MinGW GCC 15.2 编译成功并完成 MCP 初始化。在含中文、空格和单引号的目录中也成功生成了配置。公开模板 bundle/ 不能直接安装。构建后在项目根目录运行 node .\\generate-bundle.cjs . ，再在 DSH 的「插件 → 添加插件」中选择 bundle.local/。尚未验证真实 DSH 宿主加载、在中文路径下编译源码，以及使用 WinGet 安装的 GCC 16.2 构建。'
      : ' 配置文件不存在或缺项时沿用默认值。enabled 和 showUsage 只接受不带引号的小写 true 或 false。enabled 设为 false 时关闭查询和统计指令，其他插件仍可调用预查接口。正文长度上限 maxLength 默认为 600，只接受不带引号的十进制整数 1–4096，按 UTF-16 代码单元计算，省略号另计。前缀查询按字面匹配 % 和 _，词库补回后可直接重试。查询优先级不变，同分时按标题排序。并发查询共享一次词库初始化，连续加载失败只警告一次。截断回复时会保留完整的 Unicode 码点。仍可用「#梗百科统计」查看词库信息，插件禁用时不响应。使用模拟 SQLite 词库和合成消息，在 Node.js 22.24.0 和 24.22.3 下各通过 17 项测试，未接入真实 QQ 或云崽宿主。'
    const source = link.cloneNode(false)
    source.id = p.slug + '-source'
    source.href = p.url + '/archive/' + commit + '.zip'
    source.textContent = '下载源码 ZIP（' + commit.slice(0, 7) + '）↗'
    link.before(source)
    if (pocket) {
      const previous = link.cloneNode(false)
      previous.id = 'pocket-tools-history'
      previous.className = 'ghost-button'
      previous.href = p.url + '/archive/38f477fb299ea4900854c8d7baa85c3a4eecd774.zip'
      previous.textContent = '历史源码 ZIP（38f477f）↗'
      const recent = previous.cloneNode(false)
      recent.id = 'pocket-tools-history-357dbaa'
      recent.href = p.url + '/archive/357dbaa30403ba537f0b67e4fe3d76c97459b085.zip'
      recent.textContent = '历史源码 ZIP（357dbaa）↗'
      link.after(recent, previous)
    } else {
      const previous = link.cloneNode(false)
      previous.id = 'memewiki-history'
      previous.className = 'ghost-button'
      previous.href = p.url + '/archive/f6da3a7346b936c4fe22fa3755e4aeb8e14029e6.zip'
      previous.textContent = '历史源码 ZIP（f6da3a7）↗'
      link.after(previous)
    }
  }
  if (p.slug === 'search-character') {
    document.querySelector('#detail-desc').textContent += ' 纯特征角色识别可直接使用 character 模式与 Safebooru，不需要 Google、API Key 或上传图片。不确定的瞳色等可传 uncertainTags，仅作提示，不参与查询、覆盖率或冲突；查询按证据逐步放宽，普通查询样本与候选覆盖充分时提前停止低频检索，只读取样本标签元数据，不下载样本图片。普通人类角色严格组合无命中时，优先尝试稀有固定特征组合；多人合照占多数时优先单人参考，减少不同角色的特征串扰。可用 stats: true 或 --stats 查看实际请求次数、缓存命中和耗时，deep 保留更广核对；角、翼、尾、发型等固定特征仍用于核对，证据不足时保留候选。调用 search_character_lens 时，不传图片会提供手动网页操作指引。传入图片后，服务器会启动无头 Edge 或 Chrome，上传图片并读取 Google Lens 网页结果，该路径属于网页操作，并非官方 API。查图源时会尽量返回来源链接，无法确认时仅列为线索，不保证完全匹配或作者身份。SauceNAO 图搜也会上传图片，请勿提交敏感图片。另可自行配置密钥使用 Google Vision 或 Gemini API。'
      + ' 服务器端已用无头 Edge 验证 Lens 上传与结果读取。当前源码包版本仍为 0.1.0，本次更新未发布新 Release。'
    const source = link.cloneNode(false)
    source.id = 'search-character-source'
    source.href = p.url + '/archive/df3c24752946afdd04551d972c675caa7346b9e8.zip'
    source.textContent = '下载源码 ZIP（df3c247）↗'
    link.before(source)
    const recent = link.cloneNode(false)
    recent.id = 'search-character-history-0db6194'
    recent.className = 'ghost-button'
    recent.href = p.url + '/archive/0db61941047661c96f592ef6e767a1aa932ba9db.zip'
    recent.textContent = '上一版源码 ZIP（0db6194）↗'
    link.before(recent)
    const prior = link.cloneNode(false)
    prior.id = 'search-character-history-74d2312'
    prior.className = 'ghost-button'
    prior.href = p.url + '/archive/74d2312268f7578ac1f213c5a37418be8b0284e3.zip'
    prior.textContent = '历史源码 ZIP（74d2312）↗'
    link.before(prior)
    const previous = link.cloneNode(false)
    previous.id = 'search-character-history-3f50cc3'
    previous.className = 'ghost-button'
    previous.href = p.url + '/archive/3f50cc3aaac9de328a3506f99ebfbffae9fffd0c.zip'
    previous.textContent = '历史源码 ZIP（3f50cc3）↗'
    link.before(previous)
  }
  if (p.slug === 'dsh-insights') {
    document.querySelector('#detail-desc').textContent += ' 筛选和搜索可叠加，页面显示匹配数量，无结果时可重置。切换会话或查看来源会清空筛选。查看器区分回合错误与疑似工具错误。工具结果缺少可靠的状态字段，因此先忽略 no error、0 failures 等明确否定短语，再检查同条文本中是否仍有 error 或 fail（不区分大小写）。文本推断可能误判，请核对原文。此筛选不改变核心统计、API 或事件日志。可检索从会话中提取的决策、待办和问题。原始事件日志仍是唯一数据来源。刷新页面或请求 /api/data 时会重新读取快照，文件恢复后即可获取新数据。快照损坏时保留最近一次有效数据。脚本标签等特殊文本按原文显示。查看器仅监听本机回环地址，只接受对首页（/ 或 /index.html）和 /api/data 的 GET、HEAD 请求，不再提供通用静态文件读取。数据格式不变。已修复 Windows 文件路径解析问题。「查看来源」只高亮命中的一条事件，缺少序号时可按文本定位。Windows 和 Ubuntu CI 均通过 22 项 Node.js 测试和 bundle 校验。已在 Chromium 中验证时间线筛选、重置及切换会话后重新溯源。测试使用合成数据，未验证真实 DSH 宿主或 Windows 浏览器。'
    const source = link.cloneNode(false)
    source.id = 'dsh-insights-source'
    source.href = p.url + '/archive/5f77bcf6179584cf776967b62a8732bc7ac1cd9a.zip'
    source.textContent = '下载源码 ZIP（5f77bcf）↗'
    link.before(source)
    const recent = link.cloneNode(false)
    recent.id = 'dsh-insights-history-b430b17'
    recent.className = 'ghost-button'
    recent.href = p.url + '/archive/b430b177483295b26ac25a90f62ad0b21cbcdaae.zip'
    recent.textContent = '历史源码 ZIP（b430b17）↗'
    const prior = link.cloneNode(false)
    prior.id = 'dsh-insights-history-225227d'
    prior.className = 'ghost-button'
    prior.href = p.url + '/archive/225227dae0b5773b0b86d3c3525fbdc5f4fade84.zip'
    prior.textContent = '历史源码 ZIP（225227d）↗'
    const previous = link.cloneNode(false)
    previous.id = 'dsh-insights-history'
    previous.className = 'ghost-button'
    previous.href = p.url + '/archive/782880d59801c1eb9ac565e515bb08d8c039a3cc.zip'
    previous.textContent = '历史源码 ZIP（782880d）↗'
    link.after(recent, prior, previous)
  }
  if (p.slug === 'workflow-studio') {
    document.querySelector('#detail-desc').textContent += ' 若能可靠定位，点击「选中」可查看节点属性，同时取消未完成的连线操作。选中不会修改工作流，也不占用撤销记录。无法定位到具体节点的脚本语法错误只显示全局提示。节点、连线、参数和工作流名称支持撤销与重做，最多保留 50 步。删除节点及关联连线算一步，同一输入框连续编辑合并为一步。输入框保留原生快捷键。撤销后再编辑会清空重做记录。历史只在内存中保留，刷新、重新挂载面板或成功导入后清空，取消或导入失败则保留。旧草稿可继续编辑。DAG 合流节点等待所有前置节点完成后执行一次，组内 Agent 保留 schema。跨条件合流、组内 Agent 有多个前置节点或 Return 后还有连线时，编辑器会指出冲突节点，修正后即可复制脚本。草稿自动保存在本地，重开时保留空画布，导入覆盖前需确认。导入时会检查重复节点 ID、无效连线和循环依赖。若本地草稿损坏，编辑器会暂停自动保存，保留原数据。可导入有效的 JSON 备份恢复。本版通过 18 项 Node 测试、离线 Chromium 编辑与预览测试及 Windows 和 Ubuntu CI。测试使用模拟宿主，未验证真实 DSH，也未运行真实 Agent 或 Shell 命令。安装时请解压 GitHub 自动生成的源码 ZIP，在 DSH 的「插件 → 添加插件」中选择 bundle/ 目录并重启。'
    for (const [id, path, title] of [
      ['release', '/releases/tag/v1.2.0', '查看 v1.2.0 发布说明 ↗'],
      ['source', '/archive/refs/tags/v1.2.0.zip', '下载 v1.2.0 源码 ZIP ↗'],
      ['history-release-110', '/releases/tag/v1.1.0', '历史版 v1.1.0 发布说明 ↗'],
      ['history-source-110', '/archive/refs/tags/v1.1.0.zip', '历史版 v1.1.0 源码 ZIP ↗'],
      ['history-release', '/releases/tag/v1.0.1', '历史版 v1.0.1 发布说明 ↗'],
      ['history-source', '/archive/refs/tags/v1.0.1.zip', '历史版 v1.0.1 源码 ZIP ↗'],
    ]) {
      const action = link.cloneNode(false)
      action.id = p.slug + '-' + id
      action.href = p.url + path
      action.textContent = title
      link.before(action)
    }
  }
  if (p.slug === 'limbus' || p.slug === 'astrbot-limbus') {
    const download = link.cloneNode(false)
    download.id = p.slug + '-release'
    download.href = p.url + '/releases/tag/v2.4.1'
    download.textContent = '下载 v2.4.1 正式版 ↗'
    link.before(download)
  }
  if (p.slug === 'r1999') {
    document.querySelector('#detail-desc').textContent += ' 本版修复了图片翻页和图文回复序号错位。重建双语图鉴时，缺少数据源会保留原快照。新增的爱丝琳、诺格青枝和波泽蒂在英文源中标为未实装，各地区开放情况以游戏内为准。'
    const download = link.cloneNode(false)
    download.id = 'r1999-release'
    download.href = p.url + '/releases/tag/v0.4.2'
    download.textContent = '下载 v0.4.2 正式版 ↗'
    link.before(download)
  }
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
      <h2>陪伴时光 <small>v0.7.0-beta.2</small></h2>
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
      <div class="hero-actions"><a class="solid-button" href="https://github.com/Maj-05/luce-desktop-public/releases/tag/v0.7.0-beta.2">预览版 0.7.0-beta.2 ↗</a>
      <a class="ghost-button" href="https://github.com/Maj-05/luce-desktop-public/releases/tag/v0.6.0">稳定版 0.6.0 ↗</a></div>
    </section>`)
}

if (i >= 0 && projects[i].slug === 'luce-qq') {
  document.querySelector('#detail-link').textContent = '接入指南与示例 ↗'
  const demo = document.createElement('section')
  demo.className = 'qq-demo'
  demo.setAttribute('aria-labelledby', 'qq-demo-title')
  demo.innerHTML = `
    <div class="qq-heading"><h2 id="qq-demo-title">这条消息会送到哪里？</h2><small>离线模拟</small></div>
    <div class="qq-options">
      <label>消息来源<select id="qq-source"><option>主人私聊</option><option>授权群内 @ 机器人</option><option>群内普通发言</option><option>陌生人私聊</option></select></label>
      <label>云电脑<select id="qq-host"><option>运行中</option><option>已休眠</option></select></label>
      <label>桥接模式<select id="qq-mode"><option>仅编号</option><option>只读</option><option>确认回复</option></select></label>
    </div>
    <div class="qq-path" aria-hidden="true"><span>QQ</span> → <span>云电脑</span> → <span>Dot</span></div>
    <p role="status"></p>
    <p class="qq-note">仅使用虚构消息。模拟时假设 QQ 已登录、订阅有效。未连接真实账号，也不会发送消息。</p>
    <details><summary>2.4.1 验证了哪些功能？</summary>
    <p>已在断网容器中启动 NapCat 4.18.42 管理页，并用合成消息验证重启后领取和防重复发送。真实登录与送达尚未实测。语音试听和表情原图库仍在 Windows 端。</p></details>`
  document.querySelector('.detail-actions').before(demo)
  const [source, host, mode] = demo.querySelectorAll('select')
  function draw() {
    const steps = host.selectedIndex ? 1 : source.selectedIndex > 1 ? 2 : 3
    demo.querySelectorAll('.qq-path span').forEach((el, n) => el.classList.toggle('reached', n < steps))
    demo.querySelector('[role=status]').textContent = steps === 1 ? '云电脑休眠，消息入口已停止。这条消息无法经由桥接唤醒 Dot。'
      : steps === 2 ? (source.selectedIndex === 2 ? '群内没有 @ 机器人，不转交给 Dot。' : '私聊发件人不是主人，不转交给 Dot。')
      : ['只转交消息编号和时间。Dot 看不到正文，也不能回复。','Dot 可读取筛选后的正文。只读模式关闭了回复通道。','Dot 可根据正文起草回复。你确认草稿后，桥会再次核对原消息和会话，再尝试发送一次。'][mode.selectedIndex]
  }
  demo.addEventListener('change', draw)
  draw()
}
