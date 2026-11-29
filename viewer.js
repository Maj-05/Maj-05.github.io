import * as T from './vendor/three.module.min.js'

const host = document.querySelector('#viewport')
const names = ['铝合金背板','信号电路板','陶瓷感应环','透明防护盖','紧固组件']
const descriptions = ['支撑整套模块的承力底座。','铜质走线连接两枚感应线圈。','双环围绕橙色感应芯排列。','可切换清晰与雾面外观。','四角螺钉将盖板固定在底座上。']
function start() {
  const r = new T.WebGLRenderer({antialias:true,alpha:true})
  r.setPixelRatio(Math.min(devicePixelRatio, localStorage.getItem('maj05-quality')==='low'?1:2))
  host.prepend(r.domElement)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.1,100)
  const rig=new T.Group();scene.add(rig)
  scene.add(new T.HemisphereLight(0xfff6dd,0x637468,2.5))
  const lamp=new T.DirectionalLight(0xffffff,3);lamp.position.set(3,5,6);scene.add(lamp)
  const layers=names.map(()=>{const group=new T.Group();rig.add(group);return group})
  function mesh(layer,shape,color,x,y,z,opts={}) {
    const m=new T.Mesh(shape,new T.MeshStandardMaterial({color,metalness:.35,roughness:.36,...opts}))
    m.position.set(x,y,z);layers[layer].add(m);return m
  }
  const plate=(layer,w,h,d,color,z,opts)=>mesh(layer,new T.BoxGeometry(w,h,d),color,0,0,z,opts)
  plate(0,3.4,2.15,.18,0xb1b5a9,-.25)
  plate(1,3.14,1.91,.09,0x2b4b49,-.1)
  for(let k=0;k<9;k++) {
    const y=-.78+k*.18
    mesh(1,new T.BoxGeometry(2.65,.014,.012),0xe1be76,0,y,-.044)
    mesh(1,new T.BoxGeometry(.14,.06,.04),0xd3c9a8,1.25,y,-.012)
  }
  for (const x of [-.65,.65]) {
    for(const radius of [.46,.33])mesh(2,new T.TorusGeometry(radius,.073,16,72),0xe8ddc6,x,0,.12)
    const core=mesh(2,new T.CylinderGeometry(.18,.21,.16,48),0xff6b2c,x,0,.1)
    core.rotation.x=Math.PI/2
  }
  const glass=plate(3,3.42,2.18,.07,0xb9e3df,.34,{transparent:true,opacity:.24,depthWrite:false})
  glass.add(new T.LineSegments(new T.EdgesGeometry(glass.geometry),new T.LineBasicMaterial({color:0x9db6ab})))
  for(const x of [-1.53,1.53])for(const y of [-.91,.91]){
    const bolt=mesh(4,new T.CylinderGeometry(.092,.082,.14,6),0xe1bf70,x,y,.42);bolt.rotation.x=Math.PI/2
    mesh(4,new T.BoxGeometry(.09,.018,.014),0x3b403e,x,y,.497)
  }
  let yaw=-.5,pitch=.25,zoom=1,spread=0,target=0,frame=0,last=0
  const reduced=()=>document.documentElement.dataset.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches
  function draw(now){
    const dt=Math.min(60,now-last);last=now;frame=0
    spread=reduced()?target:target+(spread-target)*Math.exp(-dt/115)
    if(Math.abs(spread-target)<.002)spread=target
    layers.forEach((l,i)=>{l.position.z=(i-2)*.8*spread})
    rig.rotation.order='YXZ';rig.rotation.set(pitch,yaw,0)
    camera.position.z=(camera.aspect<1.2?9:7.5)/zoom
    r.render(scene,camera)
    if(spread!==target)schedule()
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(draw)}
  new ResizeObserver(()=>{const w=host.clientWidth,h=host.clientHeight;r.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();schedule()}).observe(host)
  let drag
  host.onpointerdown=e=>{drag=[e.clientX,e.clientY];host.setPointerCapture(e.pointerId)}
  host.onpointermove=e=>{if(!drag)return;yaw+=(e.clientX-drag[0])*.012;pitch=Math.max(-1.5,Math.min(1.5,pitch+(e.clientY-drag[1])*.01));drag=[e.clientX,e.clientY];schedule()}
  host.onlostpointercapture=()=>{drag=null}
  host.onkeydown=e=>{if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();if(e.key==='ArrowRight')yaw+=.2;if(e.key==='ArrowLeft')yaw-=.2;if(e.key==='ArrowUp')pitch-=.15;if(e.key==='ArrowDown')pitch+=.15;schedule()}}
  const split=document.querySelector('#split'), frost=document.querySelector('#frost'),scale=document.querySelector('#scale')
  function explode(on){target=Number(on);split.textContent=on?'重组模块':'拆解模块';split.setAttribute('aria-pressed',String(on));schedule()}
  split.onclick=()=>explode(!target)
  frost.onclick=()=>{const on=frost.getAttribute('aria-pressed')!=='true';frost.setAttribute('aria-pressed',String(on));glass.material.opacity=on?.68:.24;glass.material.roughness=on?.95:.22;schedule()}
  scale.oninput=()=>{zoom=Number(scale.value);schedule()}
  document.querySelector('#reset').onclick=()=>{yaw=-.5;pitch=.25;scale.value=zoom=1;explode(false)}
  const list=document.querySelector('#parts')
  names.forEach((name,i)=>{const b=document.createElement('button');b.textContent=name;b.onclick=()=>{explode(true);yaw=-.92;pitch=.18;document.querySelector('#part-note').textContent=descriptions[i];list.querySelectorAll('button').forEach(k=>k.setAttribute('aria-pressed',String(k===b)));layers.forEach((g,j)=>g.traverse(o=>{if(o.material?.emissive)o.material.emissive.setHex(i===j?0x463014:0)}));schedule()};list.append(b)})
}
try {start()} catch(error){host.textContent='当前浏览器无法启动 WebGL。可开启硬件加速后重新载入。';document.querySelector('.viewer-controls').hidden=true;console.error(error)}
