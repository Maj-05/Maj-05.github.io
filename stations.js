const list=document.querySelector('#saved-list')
if(list){
  function draw(){
    const saved=savedSlugs()
    list.replaceChildren()
    for(const [i,p] of projects.entries()){
      if(!saved.includes(p.slug))continue
      const row=document.createElement('div'),link=document.createElement('a'),remove=document.createElement('button')
      link.href=fileUrl(i);link.textContent=code(i)+' / '+p.name
      remove.textContent='移除';remove.onclick=()=>{toggleSaved(p.slug);draw()}
      row.append(link,remove);list.append(row)
    }
    if(!list.children.length)list.textContent='还没有收藏的项目。'
  }
  draw();addEventListener('pageshow',draw)
}else{
  for(const [id,on,off] of [['sound','on','off'],['motion','off','auto']]){
    const el=document.querySelector('#'+id),key='maj05-'+id
    el.checked=localStorage.getItem(key)===on
    el.onchange=()=>{const value=el.checked?on:off;localStorage.setItem(key,value);if(id==='motion')document.documentElement.dataset.motion=value}
  }
  const q=document.querySelector('#quality')
  q.value=localStorage.getItem('maj05-quality')||'high'
  q.onchange=()=>localStorage.setItem('maj05-quality',q.value)
}
