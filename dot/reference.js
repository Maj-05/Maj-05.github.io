'use strict'
// Closed synthetic dataset. No file paths, URL resolution, message APIs or remote fallback.
function setupReferenceSamples(show,clear,clearSample){
  const get=id=>document.getElementById(id)
  const box=get('quoteSamples'), account=get('quoteAccount'), choice=get('quoteEvent')
  const open=get('quoteOpen'), source=get('quoteSource'), state=get('quoteState')
  const a='demo-01', b='demo-02'
  let enabled=[], assets
  function fixtureFiles(){
    // The same two-colour synthetic GIF as the offline animation test.
    const gif=Uint8Array.from(atob('R0lGODlhMAAgAIEAAACAgAAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAFAAAACwAAAAAMAAgAAAIQQABCBxIsKDBgwgTKlzIsKHDhxAjSpxIsaLFixgzatzIsaPHjyBDihxJsqTJkyhTqlzJsqXLlzBjypxJs6bNmQEBACH5BAEUAAEALAAAAAAwACAAgf+lAAAAAAAAAAAAAAhBAAEIHEiwoMGDCBMqXMiwocOHECNKnEixosWLGDNq3Mixo8ePIEOKHEmypMmTKFOqXMmypcuXMGPKnEmzps2ZAQEAOw=='),c=>c.charCodeAt(0))
    // One second of mono PCM with two quiet synthetic taps.
    const wav=new Uint8Array(8044), v=new DataView(wav.buffer)
    function label(offset,text){wav.set(new TextEncoder().encode(text),offset)}
    label(0,'RIFF')
    v.setUint32(4,wav.length-8,true)
    label(8,'WAVEfmt ')
    v.setUint32(16,16,true)
    v.setUint16(20,1,true)
    v.setUint16(22,1,true)
    v.setUint32(24,8000,true)
    v.setUint32(28,8000,true)
    v.setUint16(32,1,true)
    v.setUint16(34,8,true)
    label(36,'data')
    v.setUint32(40,8000,true)
    wav.fill(128,44)
    for(const start of [1600,4800]){
      for(let i=0;i<360;i++)wav[44+start+i]=128+Math.round(24*Math.exp(-i/75)*Math.sin(i*0.51))
    }
    const file=(bytes,name,type)=>new File([bytes],name,{type})
    return new Map([
      ['signal',{owner:a,room:'配色组',mid:'-41',actor:'阿青',file:file(gif,'signal.gif','image/gif')}],
      ['taps',{owner:b,room:'录音组',mid:'-41',actor:'小满',file:file(wav,'taps.wav','audio/wav')}]
    ])
  }
  const originals=[
    {owner:a,room:'配色组',mid:'-41',actor:'阿青',text:'青色和橙色交替，看看节奏。',key:'signal'},
    {owner:b,room:'录音组',mid:'-41',actor:'小满',text:'这里有两声轻敲。',key:'taps'},
    {owner:a,room:'配色组',mid:'-42',actor:'阿青',revoked:true},
    {owner:a,room:'配色组',mid:'-43',actor:'阿青',text:'补充一张色卡。',key:'absent'},
    {owner:a,room:'配色组',mid:'-44',actor:'阿青',text:'归属校验样例。',key:'taps'}
  ]
  const events=[
    [a,'配色组','101','小禾','能再看一次这组颜色吗？',a,'-41','阿青','动图'],
    [b,'录音组','201','阿岚','你说的是这两声吗？',b,'-41','小满','语音'],
    [a,'配色组','102','小禾','原消息还在吗？',a,'-99','阿青','原消息缺失'],
    [a,'配色组','103','小禾','是哪一版？',a,'-42','阿青','已撤回'],
    [a,'配色组','104','小禾','这是小满发的吗？',a,'-41','小满','发送者不匹配'],
    [a,'配色组','105','小禾','附件还在吗？',a,'-43','阿青','附件缺失'],
    [a,'配色组','106','小禾','能查看另一个账号的消息吗？',b,'-41','小满','跨账号引用'],
    [a,'配色组','107','小禾','这份附件属于谁？',a,'-44','阿青','附件归属不匹配']
  ].map(([owner,room,id,actor,text,target,mid,author,title])=>
    ({owner,room,id,actor,text,target,mid,author,title}))

  function resolve(){
    const e=events.find(x=>x.owner===account.value && x.id===choice.value)
    if(!e || !enabled.includes(e.owner))return {error:'请选择当前演示账号的引用。'}
    if(e.target!==e.owner)return {e,error:'跨账号引用，禁止查看。'}
    const original=originals.find(x=>x.owner===e.owner && x.room===e.room && x.mid===e.mid)
    if(!original)return {e,error:'当前会话缺少原消息。'}
    if(original.revoked)return {e,error:'原消息已撤回，不能查看。'}
    if(original.actor!==e.author)return {e,error:'引用的发送者与原消息不匹配。'}
    const asset=assets.get(original.key)
    if(!asset)return {e,original,error:'本地合成附件缺失。'}
    if(!['owner','room','mid','actor'].every(k=>asset[k]===original[k]))
      return {e,original,error:'附件归属不匹配，禁止查看。'}
    return {e,original,file:asset.file}
  }
  function render(){
    clearSample()
    const {e,original,file,error}=resolve()
    get('quoteText').textContent=e?
      e.owner+' · '+e.room+' · '+e.actor+' #'+e.id+'　'+e.text+' → 引用 '+e.author+' #'+e.mid:''
    source.hidden=!original
    source.textContent=original?'原消息 · '+original.owner+' / '+original.room+' / '+original.actor+
      ' #'+original.mid+'　'+original.text:''
    state.textContent=error || '本地合成附件 · '+file.name
    open.disabled=!file
  }
  function select(){
    const rows=events.filter(x=>x.owner===account.value)
    choice.replaceChildren(...rows.map(x=>new Option('#'+x.id+' · '+x.title,x.id)))
    render()
  }
  account.onchange=select
  choice.onchange=render
  open.onclick=()=>{
    const {e,original,file}=resolve()
    if(!file){render();return}
    clear()
    show(file,'合成引用 #'+e.id+' → '+original.owner+' / '+original.room+' / '+original.actor+' #'+original.mid)
  }
  return (sample,ids)=>{
    const next=sample===true?[a,b].filter(x=>ids.includes(x)):[]
    if(enabled.join()===next.join())return
    enabled=next
    box.hidden=!enabled.length
    assets=enabled.length?fixtureFiles():null
    account.replaceChildren(...enabled.map(id=>new Option(id,id)))
    select()
  }
}
