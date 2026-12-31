const $=s=>document.querySelector(s)
const key='lantern-route.v1'
const bestKey=i=>key+'.best.'+(i+1)
const best=charts.map(()=>null)
let done=0, level, game, tiles, marked
function storage(action){
  try{action(localStorage)}
  catch{$('#save').textContent='存储不可用，进度仅在本页更新'}
}
storage(s=>{
  done=progress(s.getItem(key))
  for(let i=0;i<done;i++)best[i]=readBest(s.getItem(bestKey(i)))
})
const tower='<path fill="#fff3ce" d="M31 81L41 35H59L69 81Z"/><path fill="#ef7855" d="M38 49H62L65 62H35ZM30 30L50 14L70 30Z"/><path stroke="#ffca58" stroke-width="9" d="M41 35H59"/>'
const port='<g stroke="currentColor" stroke-width="6" fill="none"><circle cx="50" cy="26" r="8"/><path d="M50 34V78M32 45H68M20 56Q50 102 80 56M20 69V56H33M67 56H80V69"/></g>'
const reef='<path fill="#345570" d="M10 62L38 22L62 62M45 68L67 36L90 68"/><path fill="none" stroke="#59869a" stroke-width="3" d="M12 72q10 6 20 0t20 0t20 0t20 0"/>'
function load(i){
  level=i
  game=chart(i)
  marked=null
  $('h2').textContent='0'+(i+1)+'  '+game.name
  const sea=$('#sea')
  sea.style.gridTemplateColumns='repeat('+game.n+',1fr)'
  sea.replaceChildren()
  tiles=game.cells.map((_,j)=>{
    const b=document.createElement('button')
    b.onclick=()=>{
      if(!game.turn(j))return
      marked=null
      draw()
    }
    b.onkeydown=e=>{
      const x=j%game.n
      const delta={ArrowUp:-game.n,ArrowDown:game.n,ArrowLeft:x?-1:0,ArrowRight:x===game.n-1?0:1}[e.key]
      if(delta===undefined)return
      e.preventDefault()
      tiles[j+delta]?.focus()
    }
    sea.append(b)
    return b
  })
  draw()
}
function draw(){
  const {n,stars,start,end,cells}=game
  const {lit,count,won}=game.trace()
  if(won&&done<=level){
    done=level+1
    storage(s=>s.setItem(key,String(done)))
  }
  if(won){
    const record=personalBest(best[level],game)
    if(record!==best[level]){
      best[level]=record
      storage(s=>{
        const saved=readBest(s.getItem(bestKey(level)))
        best[level]=Math.min(record,saved??Infinity)
        if(best[level]!==saved)s.setItem(bestKey(level),String(best[level]))
      })
    }
  }
  $('#best').textContent='本关最佳 '+(best[level]===null?'—':best[level]+' 步')
  $('#score').textContent='已通航 '+done+' / 6'
  $('nav').replaceChildren(...charts.map(([name],i)=>{
    const b=document.createElement('button')
    b.textContent=(i<done?'✓ ':'')+'0'+(i+1)
    b.disabled=i>done
    b.setAttribute('aria-label','第'+(i+1)+'关 '+name+(i<done?' 已通航':''))
    b.setAttribute('aria-current',String(i===level))
    b.onclick=()=>{load(i);tiles[game.start].focus()}
    return b
  }))
  cells.forEach((m,i)=>{
    const star=stars.includes(i)
    const b=tiles[i]
    const dirs=bits.map((v,d)=>m&v?'北东南西'[d]:'').join('')
    b.setAttribute('aria-label',position(i)+(i===start?'灯塔':i===end?'港口':!m?'礁石':star?'星标航道':'航道')+dirs+(lit.has(i)?' 已点亮':'')+(i===marked?' 提示':''))
    b.setAttribute('aria-disabled',String(game.fixed(i)||won))
    b.className=(lit.has(i)?'lit ':'')+(i===marked?'mark':'')
    const paths=bits.map((v,d)=>m&v?'<path transform="rotate('+90*d+' 50 50)" d="M50 50V0"/>':'').join('')
    b.innerHTML='<svg aria-hidden="true" viewBox="0 0 100 100"><g stroke="currentColor" stroke-width="10" stroke-linecap="round">'+paths+'</g>'+
      (i===start?tower:i===end?'<circle cx="50" cy="50" r="39" fill="#10314e"/>'+port:!m?reef:star?'<circle cx="50" cy="50" r="25" fill="#09233a"/><path fill="#ffcb62" d="M50 28L56 43L73 44L60 55L64 72L50 62L36 72L40 55L27 44L44 43Z"/>':'')+'</svg>'
  })
  $('#stats').textContent='★ '+count+'/'+stars.length+'　'+game.moves+' 步'
  $('#undo').disabled=!game.moves
  $('#next').disabled=!won
  $('#next').textContent=level===5?'再航一轮':'下一关 →'
  $('#hint').disabled=won
  $('p').textContent=won?(level===5?'六海域全线通航！':'已抵港！下一关已开放。'):
    marked!=null?position(marked)+'，旋转一次。':lit.has(end)?'已到港，还需要经过全部星标。':
    stars.length?'已点亮 '+count+' / '+stars.length+' 颗星，连接灯塔与锚港。':'旋转中间的航道，让灯光抵达右侧锚港。'
}
function position(i){return (Math.floor(i/game.n)+1)+' 行 '+(i%game.n+1)+' 列 '}
$('#hint').onclick=()=>{marked=game.hint();draw();tiles[marked].focus()}
$('#undo').onclick=()=>{
  if(!game.undo())return
  marked=null
  draw()
  if(!game.moves)$('#again').focus()
}
$('#again').onclick=()=>load(level)
$('#next').onclick=()=>{load((level+1)%6);tiles[game.start].focus()}
$('#reset').onclick=()=>{
  if(!confirm('清除本机全部通关进度和最佳步数并回到第一关？'))return
  done=0
  best.fill(null)
  storage(s=>{
    s.removeItem(key)
    charts.forEach((_,i)=>s.removeItem(bestKey(i)))
  })
  load(0)
}
load(Math.min(done,5))
