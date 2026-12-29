const $=selector=>document.querySelector(selector);
const dialog=$('dialog'), search=$('input');
function read(key,fallback){try{return JSON.parse(localStorage.getItem('ysm:'+key))??fallback}catch{return fallback}}
function save(key,value){try{localStorage.setItem('ysm:'+key,JSON.stringify(value))}catch{}}
let favorites=new Set(read('favorites',[])), onlySaved=false, category='全部';
function theme(dark){document.documentElement.classList.toggle('dark',dark);$('#theme img').src=dark?'sun.svg':'moon.svg';save('dark',dark)}
theme(read('dark',false));
$('#theme').onclick=()=>theme(!document.documentElement.classList.contains('dark'));
function show(m){
  prepareShare(m.id);
  dialog.style.setProperty('--bg',m.bg);dialog.querySelector('.cover').src=m.cover;
  $('#title').textContent=m.name;
  dialog.querySelector('small').textContent=[m.id,m.code,m.type,m.version].filter(Boolean).join(' / ');
  dialog.querySelector('p').textContent=m.description;
  let back=false;
  const flip=$('#flip');flip.textContent='查看背面';
  flip.onclick=()=>{back=!back;dialog.querySelector('.cover').src=back?m.back:m.cover;flip.textContent=back?'查看正面':'查看背面'};
  const files=$("#files");
  files.hidden=!m.preview;
  for(const key of ["preview","pack"]){const link=$("#"+key);link.hidden=!m[key];link.style.display=m[key]?"":"none";if(m[key]){link.href=m[key];if(key==="pack")link.download=m.packName||m.name+".zip";}else link.removeAttribute("href")}
  if(!dialog.open)dialog.showModal();
}
function closeDetail(){
  dialog.close();
  if(history.state?.looksCard===location.hash)history.back();
  else history.replaceState(null,'',location.pathname+location.search);
}
$('#close').onclick=closeDetail;
dialog.oncancel=event=>{event.preventDefault();closeDetail()};

function syncDetail(){
  const model=models.find(m=>'#'+m.id===location.hash);
  if(model)show(model);
  else if(dialog.open)dialog.close();
}
window.addEventListener('hashchange',syncDetail);

const share=$('#share'),manual=$('#manual'),field=$('#share-url');
field.onclick=()=>field.select();
function prepareShare(id){
  manual.hidden=true;
  share.textContent='复制分享链接';
  const url=new URL('./',location.href);
  url.hash=id;
  share.onclick=async function copy(){
    try{
      await navigator.clipboard.writeText(url.href);
      if(share.onclick===copy)share.textContent='已复制分享链接';
    }catch{
      if(!dialog.open||share.onclick!==copy)return;
      manual.hidden=false;
      field.value=url.href;
      field.focus();
      field.select();
    }
  };
}
function render(){
  $('#all').ariaPressed=String(!onlySaved);$('#saved').ariaPressed=String(onlySaved);
  for(const btn of $('#filters').children)btn.ariaPressed=String(btn.textContent===category);
  const q=search.value.trim().toLowerCase();
  const list=models.filter(m=>(!onlySaved||favorites.has(m.id))&&(category==='全部'||category===m.type)&&[m.name,m.code,m.id,m.type].join(' ').toLowerCase().includes(q));
  $('#count').textContent=String(list.length).padStart(2,'0');
  $('#empty').hidden=!!list.length;$('#empty').textContent=onlySaved&&!q&&category==='全部'?'还没有收藏的造型':'没有匹配的造型';
  $('#grid').replaceChildren(...list.map(m=>{
    const card=$('#card').content.firstElementChild.cloneNode(true);
    card.style.setProperty('--bg',m.bg);card.querySelector('.cover').src=m.cover;
    card.querySelector('.art small').textContent=m.id;
    card.querySelector('.info small').textContent=m.code+'　/　'+m.type;
    card.querySelector('b').textContent=m.name;card.querySelector('.open').onclick=()=>{
      const hash='#'+m.id;
      history.pushState({looksCard:hash},'',hash);
      show(m);
    };
    const mark=card.querySelector('.mark');
    function sync(){mark.ariaPressed=String(favorites.has(m.id));mark.ariaLabel=mark.title=(favorites.has(m.id)?'取消收藏':'收藏')+m.name}
    sync();mark.onclick=()=>{if(!favorites.delete(m.id))favorites.add(m.id);save('favorites',[...favorites]);sync();if(onlySaved)render()};
    return card;
  }));
}
for(const type of new Set(['全部',...models.map(m=>m.type)])){
 const btn=document.createElement('button');btn.textContent=type;btn.onclick=()=>{category=type;render()};$('#filters').append(btn);
}
function view(saved){onlySaved=saved;search.value='';category='全部';render()}
$('#all').onclick=()=>view(false);$('#saved').onclick=()=>view(true);search.oninput=render;render();
syncDetail();
