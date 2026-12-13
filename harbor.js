import * as T from './vendor/three.module.min.js'

await document.fonts.load('16px Harbor','潮汐书屋').catch(()=>{})
const $=id=>document.getElementById(id)
const canvas=document.querySelector('canvas')
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate=false
renderer.shadowMap.needsUpdate=true
const scene=new T.Scene(), camera=new T.OrthographicCamera(-10,10,8,-8,.1,150)
const sky=new T.HemisphereLight(0xfff7e3,0xb5d6e4,1.85)
const sun=new T.DirectionalLight(0xffe3bd,2.45)
sun.position.set(-9,15,8)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-25,right:25,top:23,bottom:-23,near:.1,far:45})
sun.shadow.mapSize.set(2048,2048)
sun.shadow.normalBias=.018
sun.shadow.bias=-.00025
scene.add(sun,sky)
const land=new T.Group(), lamps=new T.MeshBasicMaterial({color:0x355363})
scene.add(land)
let seed=71
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
const pi=Math.PI,white=0xffefd2, red=0xd65637, tile=0xa13e29, wood=0x86573e, green=0x236958
const boxGeo=new T.BoxGeometry(),rockGeo=new T.DodecahedronGeometry(1),mats=new Map()
function add(g,c,x,y,z,parent=land){
  if(!mats.has(c))mats.set(c,c.isMaterial?c:new T.MeshStandardMaterial({color:c,flatShading:true}))
  const m=new T.Mesh(g,mats.get(c));m.position.set(x,y,z)
  m.castShadow=m.receiveShadow=true;parent.add(m);return m
}
function box(x,y,z,w,h,d,c,p){const m=add(boxGeo,c,x,y,z,p);m.scale.set(w,h,d);return m}
function cyl(x,y,z,top,bottom,h,c,n=12,p){return add(new T.CylinderGeometry(top,bottom,h,n),c,x,y,z,p)}
function rock(x,y,z,w,h,d,c,p){const m=add(rockGeo,c,x,y,z,p);m.scale.set(w,h,d);m.rotation.y=rand()*pi;return m}
function group(x,y,z,angle=0,p=land){const g=new T.Group();g.position.set(x,y,z);g.rotation.y=angle;p.add(g);return g}
function triangle(a,b,c,color,p){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...c,...b,...a],3))
  geo.computeVertexNormals();return add(geo,color,0,0,0,p)
}
function tree(x,y,z,h){
  cyl(x,y+h*.24,z,.06,.1,h*.5,wood,6)
  rock(x,y+h*.65,z,h*.16,h*.58,h*.16,rand()>.5?0x256958:0x357b56)
}
function bush(x,y,z){
  rock(x,y+.19,z,.4,.35,.38,0x7b9d4e)
  for(let i=0;i<6;i++)rock(x+rand()*.54-.27,y+.4+rand()*.16,z+rand()*.4-.2,.088,.07,.085,0xf46a71)
}
const homes=[]
function house(x,y,z,w,h,d,color,angle=0,shop=false){
  const p=group(x,y,z,angle),roof=rand()>.45?red:0xc54a2b
  homes.push({p,w,h,d,shop})
  box(0,h/2,0,w,h,d,color,p)
  box(0,.09,0,w+.04,.18,d+.04,0xc8b9a2,p)
  const rise=w*.31, slope=Math.atan(.62),len=Math.hypot(w/2,rise)
  for(const sign of [-1,1]){
    const a=sign*d/2
    triangle([-w/2,h,a],[w/2,h,a],[0,h+rise,a],color,p)
    box(sign*(w/4+.04),h+rise/2,0,len+.23,.105,d+.26,roof,p).rotation.z=-sign*slope
    for(let j=0;j<5;j++){
      const t=(j+.5)/5
      box(sign*w*t/2,h+rise*(1-t)+.06,0,.035,.03,d+.25,tile,p)
    }
    for(let k=.63;k<h-.18;k+=.95){
      box(sign*(w/2+.01),k,0,.04,.44,.34,lamps,p)
      box(sign*(w/2+.05),k-.24,0,.1,.05,.45,white,p)
    }
    for(let k=1.48;k<h-.12;k+=.96){
      for(const j of [-1,1]){
        const xx=j*w*.25
        box(xx,k,a,.32,.47,.05,lamps,p)
        box(xx,k-.26,a,.51,.055,.18,white,p)
        for(const side of [-1,1])box(xx+side*.23,k,a+sign*.045,.105,.49,.05,green,p)
      }
    }
  }
  box(0,h+rise+.07,0,.15,.15,d+.3,tile,p)
  box(w*.26,h+rise*.85,-d*.23,.24,.75,.25,white,p)
  box(w*.26,h+rise*.85+.38,-d*.23,.3,.09,.31,tile,p)
  box(-w*.19,.44,d/2,.42,.88,.08,green,p)
  box(w*.23,.59,d/2,.45,.48,.06,lamps,p)
  if(shop)for(let j=0;j<9;j++){
    const a=(j-4)*w/10,c=j%2?white:0xe85e36
    box(a,1,d/2+.28,w/10,.06,.61,c,p).rotation.x=.26
    box(a,.86,d/2+.57,w/10,.16,.05,c,p)
  }
}
// Three terraces above the old waterfront.
for(let i=0;i<58;i++){
  const a=i*2*pi/58,r=rand()
  rock(-1.55+Math.cos(a)*(5.7+r),Math.cos(a)<-.46||Math.sin(a)>.75||Math.cos(a)>.83?-.48:.13,-.92+Math.sin(a)*(3.9+r*.5),.65+rand()*.55,.48+rand()*.74,.76+rand()*.55,[0x9b9790,0xb5a898,0xd4c5ab][i%3])
}
for(const [x,z,y,w,d] of [[-1.5,-1,.9,10.9,7.85],[-2,-2,1.92,8.9,5.1],[-2.6,-3,2.97,6.4,2.8]]){
  box(x,y/2-.08,z,w,y+.16,d,0xc3ac8c)
  box(x,y-.04,z,w+.12,.13,d+.12,0xe8d4ad)
  for(let i=0;i<w-.4;i+=.7)box(x-w/2+i+.32,y-.5,z+d/2,.63,.85,.058,i%2<1?0xcab69a:0xdac4a2)
}
for(let i=0;i<24;i++){
  const a=i*pi/12
  rock(-2+4.4*Math.cos(a),1.25,-3.8+1.6*Math.sin(a),1.28,1.5+rand()*.7,1.48,0xa5aa78)
}
house(-5.15,.92,1.56,2.06,1.99,1.44,0xffd69d,-.07,true)
house(-2.95,.92,1.5,1.94,2.66,1.5,white,.025)
house(.74,.92,1.56,1.76,1.92,1.43,0xf1a079,0,true)
house(2.68,.92,1.56,1.65,1.22,1.46,white,.1)
house(-4.77,1.94,-.56,2.15,2.17,1.46,white,-.12)
house(-2.64,1.94,-.55,1.74,1.8,1.3,0xe8ad72)
house(.33,1.94,-.61,1.97,2.24,1.46,white,.09)
house(-4.24,2.99,-2.96,1.95,1.96,1.82,0xffebb8,.18)
house(-1.97,2.99,-2.97,1.68,1.51,1.76,white)
for(const [x,y,z] of [[-1.1,.91,2.46],[-1.08,1.93,.28]]){
  for(let j=0;j<10;j++)box(x,y+.05+j*.102,z-j*.197,1,.13,.225,0xffecca)
}
for(const pos of [[-6.35,.91,.28,3.4],[-5.92,1.94,-1.72,3.1],[-5.63,2.98,-3,2.1],[.18,2.99,-2.72,2.65],[1.87,1.94,-1.37,2.4],[3.24,.92,-.78,2.8],[3.46,.92,.12,1.7],[-3.23,2.99,-3.95,2.9],[-6.62,.92,1.66,1.8],[-.26,1.95,-1.56,1.69]])tree(...pos)
for(const pos of [[-3.9,.95,2.54],[1.77,.95,2.58],[3.62,.96,2.42],[-1.71,.94,2.39],[1.9,1.96,.25],[-5.98,1.97,-.08]])bush(...pos)
// Bell tower and open belfry.
box(-.69,4.44,-3.45,.97,2.94,1.02,white)
for(const i of [-1,1])for(const j of [-1,1])box(-.69+i*.38,6.25,-3.45+j*.38,.17,.89,.17,white)
box(-.69,5.88,-3.45,1.17,.14,1.17,0xd99c63)
cyl(-.69,6.26,-3.45,.11,.24,.38,0xb68131)
cyl(-.69,6.72,-3.45,.65,.67,.16,0x164e58)
rock(-.69,6.83,-3.45,.59,.72,.59,0x327d89)
cyl(-.69,7.55,-3.45,.028,.047,.54,0x985e21)
// Lighthouse on its own rocky point, connected by a timber walkway.
for(let j=0;j<20;j++){
  const a=j*pi/10
  rock(6.35+1.44*Math.cos(a),Math.cos(a)<-.65?-.44:.35,-1.35+1.5*Math.sin(a),.68+rand()*.42,.6+rand()*.72,.84,0x998e82)
}
cyl(6.35,.65,-1.35,1.6,2,1.48,0xe3cfad)
for(let j=0;j<5;j++)cyl(6.35,1.78+j*.76,-1.35,.82-(j+1)*.075,.82-j*.075,.765,j%2?red:white,16)
cyl(6.35,5.2,-1.35,.85,.77,.19,0x213f46)
cyl(6.35,5.68,-1.35,.46,.46,.85,lamps,10)
for(let j=0;j<10;j++){
  const a=j*pi/5
  cyl(6.35+.46*Math.sin(a),5.65,-1.35+.46*Math.cos(a),.036,.036,.88,0x244149,6)
  cyl(6.35+.77*Math.sin(a),5.49,-1.35+.77*Math.cos(a),.026,.026,.44,0x244149,5)
}
add(new T.TorusGeometry(.77,.028,5,24),0x244149,6.35,5.7,-1.35).rotation.x=pi/2
cyl(6.35,6.31,-1.35,.11,.68,.54,red)
cyl(6.35,6.76,-1.35,.03,.04,.49,0x183f43)
for(let i=0;i<9;i++)box(3.86+i*.19,.93+i*.061,-1,.18,.14,.97,wood)
for(let i=0;i<3;i++)box(4+i*.63,.54,-1,.17,1.22,.15,wood)
bush(5.71,1.4,-.38)
for(let j=0;j<23;j++)box(-1.1,.84,2.95+j*.16,1.42,.14,.15,j%3?0xbd8852:0xdca775)
for(let i=0;i<5;i++)for(const j of [-1,1])cyl(-1.1+j*.67,.52,3.1+i*.82,.08,.085,1.23,wood,8)
for(let i=0;i<23;i++){
  const x=-6.72+.46*i
  box(x,.63,3.09,.45,.57,.29,0xd6b990)
}
for(const x of [-5.45,-3.5,.28,3.24]){
  cyl(x,1.49,3,.037,.057,1.26,0x1f4341)
  box(x,2.14,3,.18,.29,.18,lamps)
  cyl(x,2.35,3,0,.19,.16,0x1f4341,4)
}
for(let j=0;j<33;j++){
  const a=rand()*pi*2,r=rand()*.47+.13
  if(Math.cos(a)>-.57)rock(Math.cos(a)*10,.01,Math.sin(a)*7.9,r*1.4,r,r,0x82928a)
}
// Hand-built facades, fish market and harbor garden.
const iron=0x263e40,gilt=0xc68d3e,terracotta=0xb95531
function rod(p,a,b,r,c){
  const start=new T.Vector3(...a),end=new T.Vector3(...b),mid=start.clone().lerp(end,.5)
  const m=cyl(mid.x,mid.y,mid.z,r,r,start.distanceTo(end),c,6,p)
  m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize())
  return m
}
function flowers(p,x,y,z,w){
  box(x,y,z,w,.128,.19,terracotta,p)
  box(x,y+.06,z,w+.05,.036,.225,0xe59466,p)
  for(let k=0;k<Math.ceil(w*9);k++){
    const xx=x+(rand()-.5)*w,zz=z+rand()*.14-.07
    rock(xx,y+.13,zz,.11,.09,.09,green,p)
    rock(xx,y+.19+rand()*.06,zz,.061,.069,.06,[0xfc5c63,0xff9e31,0xffeacd,0xed4377][k%4],p)
  }
}
for(const {p,w,h,d,shop} of homes){
  const front=d/2
  for(const sign of [-1,1]){
    const side=sign*(w/2-.045)
    for(let i=0;i<h-.19;i+=.23)box(side,i+.105,front,.15,.205,.045,0xe6cba6,p)
    const slope=Math.atan(.62)
    for(let j=0;j<Math.ceil(d/.106)+1;j++){
      const z=-d/2-.05+j*.106
      rod(p,[0,h+w*.31+.051,z],[sign*(w/2+.124),h-.026,z],.044,[0xcd4a25,0xe06032,0xd45124,0xe06b37][j%4])
    }
    for(let j=1;j<=5;j++){
      const x=w*.5*j/5
      box(sign*x,h+(w/2-x)*.62+.103,0,.02,.01,d+.21,0x99311e,p)
    }
    for(const z of [front+.124,-front-.124]){
      rod(p,[0,h+w*.31,z],[sign*(w/2+.13),h-.08,z],.06,wood)
    }
    for(let j=0;j<6;j++)box(sign*(w/2+.05),h-.12,-front+j*d/5,.16,.09,.067,wood,p)
    for(let k=1.48;k<h-.12;k+=.96){
      const xx=sign*w*.25
      for(const off of [-.16,0,.16])box(xx+off,k,front+.033,.023,.48,.034,white,p)
      box(xx,k+.02,front+.04,.34,.025,.025,white,p)
      for(let a=0;a<6;a++)for(const t of [-1,1])box(xx+t*.23,k-.18+.071*a,front+.074,.1,.015,.015,0x144c4b,p)
      if(rand()>.25)flowers(p,xx,k-.31,front+.15,.54)
    }
  }
  for(let j=0;j<5;j++)box(-w*.19-.16+j*.081,.44,front+.044,.012,.85,.012,0x174643,p)
  rock(-w*.19+.13,.39,front+.069,.034,.035,.035,gilt,p)
  box(-w*.19,.034,front+.11,.56,.09,.25,0xb9a797,p)
  for(const xx of [-.23,0,.23])box(w*.23+xx,.59,front+.04,.025,.5,.05,wood,p)
  box(w*.23,.64,front+.05,.46,.027,.046,wood,p)
  if(!shop)flowers(p,w*.23,.327,front+.15,.66)
  if(shop){
    const x=w*.22
    box(x,.29,front+.28,.91,.53,.34,wood,p)
    for(let j=0;j<4;j++)box(x,j*.12+.09,front+.46,.93,.09,.032,0xb47d4c,p)
    box(x,.56,front+.3,1,.06,.42,0x633a23,p)
    for(let j=0;j<18;j++){
      const xx=x-.37+j%6*.15
      rock(xx,.627+rand()*.03,front+.16+Math.floor(j/6)*.13,.079,.078,.075,[0xff9513,0xf65b35,0xb5bf36][Math.floor(j/6)],p)
    }
    for(const s of [-1,1])cyl(s*w*.43,.49,front+.55,.021,.024,.96,wood,6,p)
  }
}
// Orchard trees with forked trunks, clumps of light and individual leaves.
function orchard(x,y,z,s,warm){
  const p=group(x,y,z,rand()*pi)
  p.scale.setScalar(s)
  const colors=warm==='blossom'?[0xa94b62,0xce6479,0xff8fa8,0xffbfd2,0xffe6df]:warm?[0xb83a19,0xe5531b,0xf68c17,0xffba26,0xffcf46]:[0x245f42,0x387634,0x68a23c,0x96b934,0xb3c844]
  cyl(0,.56,0,.105,.183,1.12,0x643e26,7,p)
  for(let k=0;k<8;k++){
    const a=k*2.4,r=k===7?.09:.56+rand()*.25
    const xx=Math.sin(a)*r,zz=Math.cos(a)*r,yy=1.28+k*.123
    rod(p,[0,.64,0],[xx*.59,yy-.41,zz*.59],.08,wood)
    rod(p,[xx*.59,yy-.41,zz*.59],[xx,yy,zz],.051,wood)
    rock(xx,yy,zz,.64,.29,.52,colors[k%2],p)
    for(let j=0;j<15;j++){
      const angle=j*2.39,rad=Math.sqrt(rand()),rx=xx+Math.cos(angle)*rad*.59,rz=zz+Math.sin(angle)*rad*.56
      const ry=yy+.34-rad*.27+rand()*.15
      rock(rx,ry,rz,.24,.13,.215,colors[1+Math.floor(rand()*3)],p)
      rock(rx,ry+.114,rz,.109,.055,.12,colors[3+j%2],p)
      if(!warm&&j%3===0)rock(rx,ry-.19,rz,.085,.088,.085,0xff9d0c,p)
    }
  }
}
orchard(-5.8,2.42,-3.87,1.43,true)
orchard(1.73,2.12,-2.69,1.22,false)
orchard(-6.23,.94,2.07,.91,false)
orchard(3.69,.95,.03,.94,true)
orchard(-3.14,3,-4.26,1.31,false)
orchard(2.01,.94,2.64,.55,false)
function grass(x,y,z,s){
  for(let j=0;j<8;j++){
    const a=j*pi/4
    const leaf=rock(x+Math.sin(a)*s*.21,y+s*.33,z+Math.cos(a)*s*.21,s*.085,s*(.35+rand()*.38),s*.1,j%2?0x6a963e:0x9ab74d)
    leaf.rotation.set(.52,a,0,'YXZ')
  }
}
for(let j=0;j<35;j++){
  const x=rand()*9-6.5
  grass(x,1.99,-1.46,.2+rand()*.39)
  grass(x,.92,.68,.34)
}
for(let j=0;j<24;j++){
  const a=j*pi/12
  grass(6.35+1.34*Math.cos(a),1.4,-1.35+1.34*Math.sin(a),.25+rand()*.4)
}
for(let j=0;j<26;j++){
  const x=-6.65+.405*j
  box(x,.38,3.52,.4,.91,1.11,0xb19579)
  for(let k=0;k<4;k++)box(x,.855,3.11+k*.277,.397,.091,.269,[0xdfc19c,0xeddbb7,0xd2bd99][Math.floor(rand()*3)])
  for(let k=0;k<3;k++)box(x,.16+k*.243,4.08,.39,.234,.045,k%2?0xb49672:0xcaae89)
  if(j%4===0){
    cyl(x,.95,4,.066,.087,.32,iron,8)
    cyl(x,1.12,4,.1,.1,.05,iron,8)
  }
}
for(let j=0;j<55;j++){
  const x=rand()*10-6.55
  rock(x,.91,3.19+rand()*.69,.058,.012,.034,j%2?0xd8871d:0xaa592d)
}
for(let j=0;j<20;j++){
  const x=-1.1+(j%2?.43:-.43)
  rock(x,1.034+(j%10)*.102+Math.floor(j/10)*1.02,2.46-(j%10)*.197-Math.floor(j/10)*2.18,.051,.019,.07,0xd68329)
}
function barrel(x,y,z){
  cyl(x,y+.21,z,.166,.171,.42,0xae6937,10)
  for(const h of [.065,.33,.42])cyl(x,y+h,z,.18,.18,.027,iron,10)
  cyl(x,y+.432,z,.155,.15,.01,0xe5ae65,10)
}
for(const x of [-5.96,-5.56,-2.32,3.15])barrel(x,.91,3.46)
barrel(-1.48,.91,5.83)
function cafe(x,z,c){
  cyl(x,1.16,z,.054,.082,.53,wood)
  cyl(x,1.43,z,.41,.41,.058,0x925539)
  cyl(x,1.9,z,.021,.028,1.15,iron)
  for(let j=0;j<12;j++){
    const a=j*pi/6,b=(j+1)*pi/6
    triangle([x,2.5,z],[x+.75*Math.cos(a),2.17,z+.75*Math.sin(a)],[x+.75*Math.cos(b),2.17,z+.75*Math.sin(b)],j%2?white:c,land)
  }
  for(const s of [-1,1]){
    box(x+s*.54,1.125,z,.29,.068,.33,wood)
    box(x+s*.68,1.32,z,.05,.38,.31,green)
    for(const t of [-1,1])box(x+s*.55,1.02,z+t*.12,.051,.22,.045,wood)
    cyl(x+s*.21,1.515,z,.05,.041,.11,white,8)
  }
}
cafe(-3.67,3.44,0xe58e1e);cafe(.33,3.46,0x198688)
for(const [a,b] of [[-5.45,-3.5],[-3.5,.28],[.28,3.24]]){
  let prev=[a,2.16,3]
  for(let j=1;j<=12;j++){
    const x=a+(b-a)*j/12,y=2.16-.28*Math.sin(j*pi/12)
    rod(land,prev,[x,y,3],.012,iron)
    if(j%2)rock(x,y-.072,3,.059,.083,.06,lamps)
    prev=[x,y,3]
  }
}
for(let k=0;k<2;k++){
  const x=k?-1.83:-.38
  for(let j=0;j<4;j++){
    const z=3.1+j*.82
    rod(land,[x,1.13,z],[x,.99,z+.41],.024,0xe9cb98)
    rod(land,[x,.99,z+.41],[x,1.13,z+.82],.024,0xe9cb98)
  }
}
for(let j=0;j<4;j++){
  const x=3.91+j*.39
  box(x,1.25+j*.11,-.6,.07,.63,.07,wood)
  box(x,1.25+j*.11,-1.4,.07,.63,.07,wood)
}
for(const z of [-.6,-1.4])rod(land,[3.91,1.55,z],[5.12,1.9,z],.045,wood)
for(let j=0;j<4;j++){
  const a=j*1.7+.28,r=.78-j*.076
  const frame=group(6.35+r*Math.sin(a),1.94+j*.77,-1.35+r*Math.cos(a),a)
  box(0,0,0,.27,.42,.08,iron,frame)
  box(0,0,.05,.185,.315,.04,lamps,frame)
  box(0,-.22,.04,.33,.055,.13,white,frame)
}
for(const z of [4.64,5.24,6.08]){
  const m=add(new T.TorusGeometry(.157,.048,6,20),0xec4c2c,-.369,.77,z)
  m.rotation.y=pi/2
  box(-.368,.77,z,.033,.22,.04,white)
}
// Western district. One world unit is approximately three metres.
const rooms=[],walls=[],honey=new T.MeshBasicMaterial({color:0xffdb80})
const walnut=0x613727,oak=0xa66035,teal=0x155565,linen=0xffeac0
function barrier(x,z,w,d){walls.push([x-w/2-.079,x+w/2+.079,z-d/2-.079,z+d/2+.079])}
function plaque(x,y,z,name,width){
  const label=document.createElement('canvas');label.width=768;label.height=180
  const pen=label.getContext('2d')
  pen.fillStyle='#164951';pen.fillRect(0,0,768,180)
  pen.strokeStyle='#f9cc81';pen.lineWidth=6;pen.strokeRect(10,10,748,160)
  pen.fillStyle='#fff1cc';pen.textAlign='center';pen.font='bold 96px Harbor, sans-serif'
  pen.fillText(name,384,125,700)
  const map=new T.CanvasTexture(label);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const panel=new T.Mesh(new T.PlaneGeometry(width,width*180/768),new T.MeshBasicMaterial({map}))
  panel.position.set(x,y,z);scene.add(panel)
}
function room(x,y,z,w,d,color,name,kind){
  const p=group(x,y,z),f=d/2,a=w/2,door=-.47,H=1.38
  rooms.push({name,x,y,z,a,f,door:x+door,kind})
  function B(X,Y,Z,W,V,D,C){return box(X,Y,Z,W,V,D,C,p)}
  function solid(X,Y,Z,W,V,D,C){barrier(x+X,z+Z,W,D);return B(X,Y,Z,W,V,D,C)}
  function C(X,Y,Z,r,b,h,c,n=12){return cyl(X,Y,Z,r,b,h,c,n,p)}
  function pot(X,Y,Z,r,c){
    C(X,Y+r*.58,Z,r,r*.68,r*1.16,c);C(X,Y+r*1.17,Z,r*1.08,r*1.08,r*.18,c)
    C(X,Y+r*1.28,Z,r*.91,r*.91,.01,walnut)
    for(let k=0;k<7;k++){
      const t=k*.9
      const leaf=rock(X+Math.sin(t)*r*.72,Y+r*1.92,Z+Math.cos(t)*r*.72,.37*r,1.27*r,.38*r,k%2?0x377053:0x709342,p)
      leaf.rotation.set(.61,t,0,'YXZ')
    }
  }
  function mug(X,Y,Z,c){
    C(X,Y+.05,Z,.05,.041,.097,c);C(X,Y+.099,Z,.041,.041,.004,walnut)
    add(new T.TorusGeometry(.029,.009,5,12),c,X+.054,Y+.052,Z,p)
  }
  function lamp(X,Y,Z){
    C(X,Y+.013,Z,.092,.102,.026,walnut)
    C(X,Y+.138,Z,.013,.015,.25,gilt)
    C(X,Y+.28,Z,.069,.119,.124,honey)
    C(X,Y+.222,Z,.12,.12,.012,walnut)
    C(X,Y+.352,Z,.022,.022,.025,gilt)
  }
  const books=[0xd56a43,0x357480,0x742e34,0x81914f,0xd3aa62,0x305263,0xc38b65]
  function shelf(X,Z,width,rows){
    solid(X,.56,Z,width,1.1,.149,walnut)
    for(let j=0;j<rows;j++){
      const v=.11+j*.198
      B(X,v,Z+.074,width,.028,.19,oak)
      for(let l=-width*.5+.076;l<width*.5-.07;l+=.052){
        const height=.093+rand()*.084,c=books[Math.floor(rand()*7)]
        B(X+l,v+.014+height/2,Z+.089,.047,height,.118,c)
        B(X+l,v+.04,Z+.15,.043,.007,.005,linen)
        if(rand()>.44)B(X+l,v+height-.02,Z+.15,.028,.015,.005,gilt)
      }
    }
    for(const s of [-1,1])B(X+s*(width/2-.023),.55,Z+.077,.043,1.1,.198,oak)
    B(X,1.103,Z+.067,width+.042,.045,.23,oak)
  }
  function seat(X,Z){
    solid(X,.188,Z,.36,.31,.32,0x1c6965)
    B(X,.33,Z,.37,.075,.34,0x68a693)
    B(X,.419,Z+.141,.36,.29,.06,0x265954)
    for(const j of [-1,1])B(X+j*.172,.359,Z,.046,.159,.34,oak)
  }
  function painting(X,Y,Z){
    B(X,Y,Z,.87,.54,.042,walnut);B(X,Y,Z+.023,.81,.48,.014,0x89cfd6)
    B(X,Y-.108,Z+.034,.805,.245,.009,0x318299)
    triangle([X-.25,Y-.045,Z+.049],[X-.043,Y+.204,Z+.049],[X-.043,Y-.045,Z+.049],linen,p)
    triangle([X-.025,Y-.045,Z+.049],[X-.025,Y+.17,Z+.049],[X+.13,Y-.045,Z+.049],linen,p)
    B(X-.071,Y-.066,Z+.048,.386,.041,.012,red)
    rock(X+.25,Y+.124,Z+.053,.068,.068,.017,0xffc051,p)
  }
  // Four walls with real openings. A visitor can look back out at the sea.
  solid(0,H/2,-f,w,H,.079,color)
  for(const t of [-1,1]){
    solid(t*a,H/2,0,.077,H,d,color)
    B(t*(a-.056),.142,0,.052,.28,d,oak)
    for(let i=0;i<5;i++)B(t*(a-.073),H/2,-f+.12+(d-.24)*i/4,.074,H,.066,walnut)
  }
  for(const [l,r] of [[-a,door-.4],[door+.4,.22],[a-.22,a]])solid((l+r)/2,H/2,f,r-l,H,.076,color)
  const windowX=a/2
  solid(windowX,.193,f,a-.44,.386,.078,color)
  B(windowX,1.252,f,a-.44,.258,.084,color)
  B(windowX,.389,f,a-.33,.06,.229,walnut)
  for(const u of [-1,0,1])B(windowX+u*(a/2-.22),.757,f,.04,.77,.066,teal)
  B(windowX,.877,f,a-.44,.035,.067,teal)
  for(const t of [-1,1]){
    B(door+t*.4,.549,f,.079,1.098,.149,walnut)
    B(windowX+t*(a/2-.237),.78,f+.07,.14,.8,.08,green)
    for(let i=0;i<9;i++)B(windowX+t*(a/2-.237),.456+i*.08,f+.111,.16,.016,.025,teal)
  }
  B(door,1.236,f,.85,.292,.144,oak)
  B(door,.018,f+.21,.76,.026,.4,teal)
  B(door,.034,f+.36,.69,.007,.022,gilt)
  plaque(x+door,y+1.22,z+f+.08,name,1.04)
  B(door-.5,.966,f+.11,.051,.25,.068,walnut)
  C(door-.5,.845,f+.11,.074,.065,.149,honey)
  flowers(p,windowX,.321,f+.14,a-.42)
  B(windowX,.221,f+.124,a-.4,.064,.23,walnut)
  for(let k=0;k<18;k++)B(0,.002,-f+d*(k+.5)/18,w,.034,d/18-.006,k%3?0xb77548:0xd5965f)
  B(0,H,0,w,.086,d,linen)
  for(let k=0;k<6;k++)B(0,H-.084,-f+k*d/5,w+.155,.11,.084,walnut)
  B(0,.028,.021,1.48,.017,1.41,teal)
  for(const s of [-1,1]){
    B(.665*s,.039,.021,.026,.006,1.3,gilt);B(0,.039,.66*s,1.32,.007,.028,gilt)
    for(let n=-5;n<=5;n++)B(n*.11,.04,.586*s,.045,.009,.045,linen).rotation.y=.78
    const angle=Math.atan(.43)
    B(s*a*.52,H+a*.208,0,a*1.102+.17,.09,d+.32,red).rotation.z=-s*angle
    for(let n=0;n<=26;n++){
      const q=-f-.13+(d+.26)*n/26
      rod(p,[0,H+.43*a+.059,q],[s*(a+.129),H+.002,q],.048,n%2?0xe26036:0xc44726)
    }
    triangle([-a,H,s*f],[0,H+.43*a,s*f],[a,H,s*f],color,p)
  }
  B(0,H+.43*a+.072,0,.16,.137,d+.41,tile)
  B(a*.55,H+.36,-.58,.25,.78,.29,linen);B(a*.55,H+.765,-.58,.31,.083,.35,tile)
  C(0,1.248,0,.009,.009,.25,walnut)
  C(0,1.075,0,.075,.188,.139,0xd4903d)
  C(0,1.001,0,.167,.167,.016,honey)
  const rear=-f+.142
  if(kind==='books'){
    for(const k of [-1,0,1])shelf(k*1.056,rear,1.043,5)
    solid(.62,.42,-.18,1.04,.066,.58,oak)
    for(const xx of [.19,1.05])for(const zz of [-.4,.04])B(xx,.213,zz,.069,.426,.072,walnut)
    lamp(.942,.456,-.3);mug(.347,.456,-.333,linen)
    for(let k=0;k<4;k++)B(.905,.477+k*.044,-.026,.254,.041,.16,books[k]).rotation.y=.12*k
    for(const t of [-1,1])B(.472+t*.095,.476,-.055,.195,.023,.23,linen).rotation.z=t*.099
    seat(.621,.339)
    solid(-a+.303,.21,-.24,.452,.38,1.186,0xa04830)
    B(-a+.333,.362,-.24,.48,.138,1.19,0xe7964c)
    B(-a+.114,.524,-.24,.15,.44,1.19,0xbe5533)
    for(const t of [-1,1])B(-a+.29,.521,-.24+t*.35,.207,.238,.275,t===1?linen:teal).rotation.z=.19
    pot(-a+.302,.021,.68,.154,terracotta)
    // A window seat with a lamp, cushions and a little stack of books.
    solid(.85,.152,f-.259,1.22,.28,.412,oak)
    B(.856,.312,f-.277,1.19,.077,.394,0xd8854e)
    lamp(1.29,.358,f-.24);pot(.43,.353,f-.222,.081,bluePot)
    for(let j=0;j<3;j++)B(.846,.373+j*.04,f-.27,.26,.036,.165,books[3+j])
  }else if(kind==='inn'){
    solid(.43,.162,rear+.776,1.22,.271,1.42,oak)
    B(.43,.32,rear+.776,1.205,.13,1.42,linen)
    B(.43,.392,rear+1.017,1.227,.077,1,0x63948d)
    for(const xx of [.162,.696])B(xx,.417,rear+.266,.434,.123,.326,white)
    painting(.43,.84,rear-.065)
    solid(-.538,.203,rear+.299,.438,.403,.398,wood);lamp(-.538,.41,rear+.3)
    pot(-1.1,.016,-.79,.174,terracotta)
    solid(.78,.257,f-.23,1.06,.482,.387,walnut);mug(.5,.5,f-.24,white)
  }else{
    const pottery=kind==='pots'
    for(let k=0;k<3;k++){
      solid(0,.126+k*.33,rear,w-.19,.046,.26,oak)
      for(let i=0;i<9;i++){
        const xx=-a+.29+i*(w-.58)/8,r=.089+rand()*.049,Y=.151+k*.33
        if(pottery){
          const c=books[(i+2*k)%7]
          C(xx,Y+r*.75,rear,r*.72,r,r*1.5,c);C(xx,Y+r*1.62,rear,r*.45,r*.39,r*.38,c)
          C(xx,Y+r*.85,rear,r*.875,r*.875,.015,linen)
        }else{
          rock(xx,Y+.075,rear,.144,.084,.094,0xe7a24c,p)
          for(let j=-1;j<=1;j++)B(xx+j*.052,Y+.146,rear,.013,.009,.081,linen).rotation.y=.39
        }
      }
    }
    for(const t of [-1,1])B(t*(a-.11),.477,rear,.063,.938,.269,walnut)
    solid(.562,.252,.011,.99,.47,.516,oak);B(.562,.491,.011,1.036,.061,.556,walnut)
    if(pottery){C(.55,.552,0,.22,.22,.059,bluePot);pot(.55,.585,0,.139,terracotta)}
    else{lamp(.835,.527,-.07);mug(.367,.528,0,linen)}
    seat(.54,.632);pot(-a+.232,.023,.55,.124,teal)
  }
}
const bluePot=0x397f94
box(-14.5,.265,-1.97,15.6,1.26,14.66,0xb79c76)
box(-14.5,.866,-1.97,15.6,.073,14.66,0xe8cda6)
box(-14.5,1.371,-6.85,15.6,2.05,5.32,0xcfa980)
box(-14.5,2.39,-6.85,15.6,.078,5.32,0xe3c89d)
for(let i=0;i<39;i++){
  const x=-22.1+i*.4
  for(let j=0;j<8;j++)box(x,.895,2.54+j*.369,.393,.046,.362,[0xe5c69d,0xeacda8,0xf4dcb6][(i+j)%3])
  for(let j=0;j<4;j++)box(x,.09+j*.22,5.372,.389,.21,.062,i%2?0xc8ad89:0xb69873)
  if(i%5===0)barrel(x,.93,5.112)
  if(Math.abs(x+14.49)>1.17){bush(x,.92,-3.72);if(i%3===1)tree(x,.92,-3.81,2.68)}
  rock(x,1.37,-9.53,1.05,1.33+rand(),1.36,0x879364)
}
for(let j=0;j<15;j++){
  const y=.91+(j+1)*.101
  box(-14.5,y-.091,-.72-j*.24,1.84,.178,.241,j%2?0xf2d9b2:0xdec59c)
  for(const t of [-1,1]){
    box(-14.5+t*.945,y-.15,-.72-j*.24,.082,.378,.24,oak)
    if(j%3===0)cyl(-14.5+t*.945,y+.224,-.72-j*.24,.028,.03,.467,oak,6)
  }
}
for(const t of [-1,1])rod(land,[-14.5+t*.945,1.49,-.72],[-14.5+t*.945,2.92,-4.18],.033,wood)
room(-19.81,.919,.95,3.59,2.84,0xffcf90,'海盐面包房','bread')
room(-16.77,.919,1,2.21,2.7,white,'陶艺工房','pots')
room(-11.82,.919,.86,3.48,3.08,0xffdfaa,'潮汐书屋','books')
room(-17.77,2.43,-7.18,3.51,2.89,white,'灯下客栈','inn')
house(-8.36,.92,1.24,2.55,2.05,1.97,0xe8a579,0,true)
for(const x of [-20.53,-17.44,-11.6,-8.58])house(x,.919,-1.98,2.37,1.61+rand(),1.92,white,0,true)
for(const x of [-20.92,-11.34,-8.37])house(x,2.43,-7.04,2.39,1.69+rand(),2.14,0xf8bb88)
for(let j=0;j<24;j++)rock(-22.43,.15,5.16-j*.63,.86,j<15?.86:2.5,.79,0xa68e74)
for(const x of [-20.32,-15.47,-11.75,-8.3]){tree(x,2.43,-8.71,3);orchard(x,2.43,-8.23,1.23,x< -13)}
for(const x of [-21.84,-18.1,-15.37,-10.06,-7.43]){
  orchard(x,.928,4.81,1.14,'blossom')
  bush(x,.93,4.73)
  cyl(x+.42,1.64,4.83,.029,.046,1.42,iron)
  box(x+.42,2.378,4.83,.164,.267,.164,honey)
  cyl(x+.42,2.579,4.83,.009,.158,.146,iron,4)
  for(let j=0;j<42;j++)rock(x+rand()*1.76-.88,.919,4.63-rand()*1.61,.028,.008,.018,j%2?0xff8297:0xffdedf)
}
cyl(-14.23,3.94,-7.31,.771,1.084,3.19,white,18)
cyl(-14.23,6.031,-7.31,0,1.07,1.036,red,18)
box(-14.23,2.923,-6.28,.49,1.01,.138,teal)
const mill=group(-14.23,5.219,-6,0,scene)
for(let i=0;i<4;i++){
  const q=group(0,0,0,0,mill);q.rotation.z=.19+i*pi/2
  box(0,.962,0,.066,1.972,.057,walnut,q);box(.178,1.3,0,.296,1.235,.034,linen,q)
  for(let k=0;k<7;k++)box(.169,.687+k*.202,.024,.351,.024,.036,oak,q)
}
mill.traverse(m=>{m.castShadow=false})
for(const [x,z,w,d] of [[-3.67,3.44,1.45,.53],[.33,3.44,1.45,.53],[-5.77,3.47,.7,.36],[-2.32,3.46,.34,.34],[3.15,3.46,.34,.34],[-6.24,2.22,.53,.81],[-1.74,2.42,.45,.47],[-3.9,2.54,.46,.45]])barrier(x,z,w,d)

// Batch stationary meshes by material for a small draw-call count.
land.updateMatrixWorld(true)
const batches=new Map()
land.traverse(o=>{
  if(!o.isMesh)return
  const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
  g.applyMatrix4(o.matrixWorld)
  if(!batches.has(o.material))batches.set(o.material,[])
  for(const v of g.attributes.position.array)batches.get(o.material).push(v)
  g.dispose()
})
scene.remove(land)
for(const [mat,coords] of batches){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  g.computeVertexNormals()
  const mesh=new T.Mesh(g,mat)
  mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh)
}
land.clear();batches.clear()
function boat(x,z,s,angle){
  const p=group(x,.16,z,angle,scene)
  p.scale.setScalar(s)
  const hull=cyl(0,.05,0,.53,.33,.37,0x883729,8,p);hull.scale.x=2.65
  const deck=cyl(0,.24,0,.51,.51,.035,0xffdd97,8,p);deck.scale.x=2.65
  cyl(0,1.49,0,.024,.036,2.7,wood,7,p)
  triangle([-.05,.48,0],[-1.21,.56,0],[-.05,2.68,0],0xfff5d7,p)
  triangle([.08,.48,0],[1.13,.48,0],[.08,2.33,0],0xffdda1,p)
  triangle([0,2.87,0],[0,2.59,0],[.68,2.77,0],red,p)
  for(const x of [-.84,-.54,-.24,.06,.36,.66,.96]){
    box(x,.28,0,.102,.042,.59,wood,p)
    rock(x,.073,.441-.15*x*x,.066,.069,.055,white,p)
  }
  rod(p,[-1.23,.28,0],[0,2.71,0],.015,wood)
  rod(p,[1.23,.28,0],[0,2.34,0],.015,wood)
  p.traverse(o=>{o.castShadow=false})
  return p
}
const boats=[boat(3.25,5.56,.92,-.34),boat(-5.8,5.72,.68,.19),boat(-16.8,7.2,.55,-.4)]
const birds=[]
for(let j=0;j<5;j++){
  const g=group(0,0,0,0,scene)
  for(const sign of [-1,1])triangle([0,0,.07],[sign*.43,.17,.05],[0,0,-.1],0xfffaf2,g)
  birds.push(g)
}
const sea=new T.Mesh(new T.PlaneGeometry(240,240),new T.ShaderMaterial({
 uniforms:{t:{value:0},night:{value:0}},
 vertexShader:`varying vec2 p;
 void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec2 p;uniform float t,night;
 float hash(vec2 q){return fract(sin(dot(q,vec2(41.3,173.91)))*5831.55);}
 void main(){
 vec2 v=p-vec2(-1.5,1.);float d=min(length(v*vec2(.75,1.))-4.83,length(p-vec2(6.35,1.35))-2.1);
 d+=.14*sin(3.*p.x+t)+.15*sin(4.*p.y+p.x);
 float f=clamp(.4+d*.047+p.y*.018,0.,1.);
 vec3 col=mix(vec3(.16,.59,.63),vec3(.77,.92,.86),f);
 col=mix(col,vec3(.42,.86,.78),.85*(1.-smoothstep(0.,2.8,d)));
 col=mix(col,vec3(.84,1.,.93),.62*(1.-smoothstep(.01,.07,abs(d-.26-.12*sin(2.*t)))) );
 vec2 st=vec2(p.x*1.25+.38*sin(p.y*4.+t),p.y*5.+.23*sin(p.x*2.+t));
 float h=hash(floor(st));vec2 q=fract(st)-.5;
 float glint=step(.855,h)*max(0.,sin(t*1.45+h*162.))*step(abs(q.x),.29)*step(abs(q.y),.09);
 col=mix(col,mix(vec3(.035,.16,.24),vec3(.18,.43,.51),f),night*.95);
 col+=glint*mix(.34,.19,night);
 col+=night*vec3(.45,.27,.09)*exp(-abs(p.x-6.35)*2.-abs(p.y+.4)*.42)*(.7+.3*sin(p.y*24.+t));
 gl_FragColor=vec4(col,1.);}`
}))
sea.rotation.x=-pi/2;scene.add(sea)
const glow=new T.PointLight(0xffbd67,0,6)
glow.position.set(6.35,5.65,-1.35);scene.add(glow)
const halo=document.createElement('canvas')
halo.width=halo.height=128
const ctx=halo.getContext('2d'),wash=ctx.createRadialGradient(64,64,1,64,64,64)
wash.addColorStop(0,'#ffda80');wash.addColorStop(.26,'#ffba4377');wash.addColorStop(1,'#ff940000')
ctx.fillStyle=wash;ctx.fillRect(0,0,128,128)
const beacon=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(halo),blending:T.AdditiveBlending,transparent:true,depthWrite:false}))
beacon.scale.setScalar(3.2);beacon.position.copy(glow.position);beacon.visible=false;scene.add(beacon)
let dark=false,paused=matchMedia('(prefers-reduced-motion: reduce)').matches
try{paused ||= localStorage.getItem('maj05-motion')==='off'}catch{}
let yaw=.31,pitch=.59,zoom=.61,center=new T.Vector3(-6.66,2,-1.8),time=0,dirty=true
function aim(){
  const w=canvas.clientWidth,h=canvas.clientHeight,a=w/h
  const b=Math.max(8.2,12.8/a)/zoom
  Object.assign(camera,{left:-a*b,right:a*b,top:b,bottom:-b})
  camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(45).add(center)
  camera.lookAt(center);camera.updateProjectionMatrix();dirty=true
}
function resize(){
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75))
  renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);aim()
}
window.addEventListener('resize',resize);resize()
function view(x,y,z,angle,elev,magnify,caption){
  document.body.classList.toggle("close",magnify>1);center.set(x,y,z);yaw=angle;pitch=elev;zoom=magnify
  $('caption').textContent=caption;aim()
}
$('home').onclick=()=>view(-6.66,2,-1.8,.31,.59,.61,'潮水漫过石滩，白帆驶入港湾。')
$('port').onclick=()=>view(-.8,1.4,3.27,-.36,.34,1.87,'沿着木栈桥，走到红白遮阳篷下。')
$('tower').onclick=()=>view(6,3,-1,1.02,.29,1.88,'过了木桥，便是岬角的守灯人。')
$('night').onclick=()=>{
  dark=!dark;document.body.classList.toggle('dusk',dark)
  $('night').textContent=dark?'日间':'入夜'
  $('night').setAttribute('aria-pressed',String(dark))
  $('time').textContent=dark?'LIGHT　/　20:45':'LIGHT　/　15:20'
  lamps.color.setHex(dark?0xffc157:0x355363)
  sky.color.setHex(dark?0x879ee4:0xfff7e3);sky.intensity=dark?.43:1.85
  sun.color.setHex(dark?0x9dc4ff:0xffe3bd);sun.intensity=dark?.73:2.45
  beacon.visible=dark;glow.intensity=dark?6:0;sea.material.uniforms.night.value=+dark;dirty=true
}
function pauseLabel(){$('pause').textContent=paused?'播放':'暂停'}
pauseLabel();$('pause').onclick=()=>{paused=!paused;pauseLabel()}
const pointers=new Map()
function move(dx,dy,factor){
  yaw-=dx*.008;pitch=T.MathUtils.clamp(pitch+dy*.006,.17,1.37)
  zoom=T.MathUtils.clamp(zoom*factor,.38,3.4);aim()
}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e)}
canvas.onpointermove=e=>{
  const old=pointers.get(e.pointerId)
  if(!old)return
  pointers.set(e.pointerId,e)
  if(walk){angle-=(e.clientX-old.clientX)*.005;tilt=T.MathUtils.clamp(tilt-(e.clientY-old.clientY)*.005,-1.12,1.1);dirty=true;return}
  if(pointers.size===1)move(e.clientX-old.clientX,e.clientY-old.clientY,1)
  else if(pointers.size===2){
    const other=[...pointers.values()].find(p=>p!==e)
    const dist=p=>Math.hypot(p.clientX-other.clientX,p.clientY-other.clientY)
    move(0,0,dist(e)/Math.max(1,dist(old)))
  }
}
canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>pointers.delete(e.pointerId)
canvas.onwheel=e=>{if(walk)return;e.preventDefault();move(0,0,Math.exp(-e.deltaY*.001))}
canvas.onkeydown=e=>{
  if(walk)return
  const map={ArrowRight:[-12,0,1],ArrowLeft:[12,0,1],ArrowUp:[0,12,1],ArrowDown:[0,-12,1],'+':[0,0,1.1],'=':[0,0,1.1],'-':[0,0,.9]}
  if(e.key==='Home')$('home').click()
  else if(Object.hasOwn(map,e.key))move(...map[e.key])
  else return
  e.preventDefault()
}
const eye=new T.PerspectiveCamera(72,1,.014,120)
const dome=new T.Mesh(new T.SphereGeometry(82,32,16),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,uniforms:{night:{value:0}},
 vertexShader:`varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec3 v; uniform float night;
 void main(){
 vec3 n=normalize(v);float f=smoothstep(-.057,.54,n.y);
 vec3 col=mix(vec3(1.,.932,.8),vec3(.214,.64,.95),f);
 float s=distance(n,normalize(vec3(-.64,.59,.59)));
 col+=vec3(1.,.8,.44)*(.104/(s+.045));
 col=mix(col,mix(vec3(.342,.417,.623),vec3(.038,.087,.166),f),night);
 col+=night*(1.-smoothstep(.046,.05,s))*vec3(.86,.86,.74);
 gl_FragColor=vec4(col,1.);}`
}))
const beyond=new T.Group()
scene.add(dome,beyond)
dome.visible=beyond.visible=false
for(let k=0;k<32;k++){
  const a=k*pi/16
  const m=rock(-8+Math.cos(a)*44,-1,Math.sin(a)*44,8+rand()*4,Math.sin(a)>.15?2+rand()*3:5+rand()*10,8,0x568d89,beyond)
  m.castShadow=false
}
const warmLamp=new T.PointLight(0xffba6b,0,3.6,1.7)
scene.add(warmLamp)
const keys=new Set(),stick=$('stick'),dot=$('dot')
let walk=false,x,z,angle,tilt,joyX=0,joyY=0,stickID=null,pace=0
const destinations={pier:[-1.1,5.921,0],street:[-7.2,3.52,pi/2],stairs:[-14.5,3.59,0]}
for(const r of rooms){
  destinations[r.kind]=[r.door,r.z+r.f+1.26,0]
  const opt=document.createElement('option')
  opt.value=r.kind;opt.textContent=r.name+'门前';$('travel').append(opt)
  const marker=document.createElementNS('http://www.w3.org/2000/svg','rect')
  for(const [k,v] of Object.entries({x:r.x-r.a,y:r.z-r.f,width:2*r.a,height:2*r.f}))marker.setAttribute(k,v)
  $('buildings').append(marker)
}
function ground(u,v){
  if(walls.some(w=>u>w[0]&&u<w[1]&&v>w[2]&&v<w[3]))return null
  for(const r of rooms)if(Math.abs(u-r.x)<r.a-.09&&v>=r.z-r.f+.09&&v<=r.z+r.f+.23)return r.y+.022
  if(Math.abs(u+1.1)<.52&&v>3.72&&v<6.37&&!(u< -1.24&&v>5.54&&v<6.1))return .92
  if(u>=-6.99&&u<3.67&&v>=2.876&&v<=3.86)return .923
  if(Math.abs(u+1.1)<.372&&v>=-1.72&&v<2.98)return .94+T.MathUtils.clamp((2.54-v)/2,0,1)*1.02+T.MathUtils.clamp((.36-v)/2,0,1)*1.02
  if(u<=-6.805&&u>=-21.92){
    if(v>=2.51&&v<=4.275)return .922
    if(Math.abs(u+14.5)<.812&&v>=-4.48&&v<=2.69)return .917+1.513*T.MathUtils.clamp((-.6-v)/3.6,0,1)
    if(v>=-5.595&&v<=-4.32)return 2.43
    if(v>=-5.96&&v<=-5.44&&u< -16.14&&u> -19.45)return 2.43
  }
  return null
}
const fog=new T.FogExp2(0xffefd9,.025)
function position(){
  const room=rooms.find(r=>Math.abs(x-r.x)<r.a&&Math.abs(z-r.z)<r.f)
  const place=room?.name||(x< -6.805?(z< -4.2?'风车山庄':z< -.6?'石阶小径':z<2.51?'山脚巷':'西岸 · 海樱街'):z>4?'木栈桥':z<2.85?'钟楼石阶':'旧港')
  if($('place').textContent!==place){
    $('place').textContent=place
    $('tip').textContent=room?'转身沿原门出去':x> -6.8?'上岸向左走，沿海去书屋':'蓝色门垫可以进屋 · 金色地块标记房屋'
  }
  $('arrow').setAttribute('transform','translate('+x+' '+z+') rotate('+(-angle*180/pi)+')')
  eye.aspect=canvas.clientWidth/canvas.clientHeight;eye.fov=eye.aspect<1?81:71;eye.updateProjectionMatrix()
  eye.position.set(x,ground(x,z)+.567+(paused?0:.006*Math.sin(pace)),z)
  eye.rotation.set(tilt,angle,0,'YXZ')
  dome.position.copy(eye.position);dome.material.uniforms.night.value=+dark
  fog.color.setHex(dark?0x354266:0xffefd9);scene.fog=fog
  warmLamp.intensity=room?(dark?1.78:1.02):0
  if(room)warmLamp.position.set(room.x,.965+room.y,room.z+.146)
}
function release(){keys.clear();joyX=joyY=0;stickID=null;dot.style.transform=''}
function arrive(name){
  if(!Object.hasOwn(destinations,name))return
  release();pointers.clear();walk=true;document.body.classList.add('walk')
  ;[x,z,angle]=destinations[name];tilt=-.026;pace=0
  dome.visible=beyond.visible=true
  $('travel').value='';$('walk').textContent='退出步行'
  canvas.focus({preventScroll:true});position();dirty=true
}
function exit(){
  walk=false;release();pointers.clear();document.body.classList.remove('walk')
  scene.fog=null;warmLamp.intensity=0;dome.visible=beyond.visible=false
  $('walk').textContent='进入小镇';$('home').click()
}
$('walk').onclick=()=>walk?exit():arrive('pier')
// A swipe on the canvas can suppress the next synthesized click on touch screens.
$('walk').addEventListener('touchend',e=>{
  if(!walk||e.touches.length||e.changedTouches.length!==1||!e.cancelable)return
  const touch=e.changedTouches[0]
  if(document.elementFromPoint(touch.clientX,touch.clientY)!==e.currentTarget)return
  e.preventDefault()
  exit()
},{passive:false})
$('travel').onchange=e=>arrive(e.target.value)
window.addEventListener('blur',release)
window.addEventListener('keydown',e=>{
  if(!walk||e.target.tagName==='SELECT'||e.ctrlKey||e.altKey||e.metaKey)return
  if(e.code==='Escape'){exit();return}
  if(/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(e.code)){
    e.preventDefault();keys.add(e.code);dirty=true
  }
})
window.addEventListener('keyup',e=>keys.delete(e.code))
function joy(e){
  const r=stick.getBoundingClientRect(),u=e.clientX-r.left-r.width/2,v=e.clientY-r.top-r.height/2
  const l=Math.max(.36*r.width,Math.hypot(u,v))
  joyX=u/l;joyY=v/l;dot.style.transform='translate('+joyX*31+'px,'+joyY*31+'px)';dirty=true
}
stick.onpointerdown=e=>{stickID=e.pointerId;stick.setPointerCapture(stickID);joy(e)}
stick.onpointermove=e=>{if(stickID===e.pointerId)joy(e)}
stick.onpointerup=stick.onlostpointercapture=stick.onpointercancel=e=>{
  if(e.pointerId===stickID){stickID=null;joyX=joyY=0;dot.style.transform=''}
}
function step(dt){
  const key=k=>+keys.has(k)
  const dx=key('KeyD')-key('KeyA')+joyX,dz=key('KeyS')-key('KeyW')+key('ArrowDown')-key('ArrowUp')+joyY
  angle+=dt*1.83*(key('ArrowLeft')-key('ArrowRight'))
  const length=dt*(key('ShiftLeft')||key('ShiftRight')?2.88:1.46)/Math.max(1,Math.hypot(dx,dz))
  const ux=length*(dx*Math.cos(angle)+dz*Math.sin(angle)),uz=length*(dz*Math.cos(angle)-dx*Math.sin(angle))
  const n=Math.max(1,Math.ceil(Math.hypot(ux,uz)/.046))
  const valid=(u,v)=>ground(u,v)!==null&&Math.abs(ground(u,v)-ground(x,z))<.126
  for(let i=0;i<n;i++){
    if(valid(x+ux/n,z))x+=ux/n
    if(valid(x,z+uz/n))z+=uz/n
  }
  pace+=Math.hypot(ux,uz)*9;position()
}
let last=0
function render(now){
  requestAnimationFrame(render)
  if(!dirty&&!(walk&&(keys.size||stickID!==null))&&(paused||now-last<33))return
  if(walk)step(Math.min(.085,(now-last)/1000))
  beacon.position.copy(glow.position).addScaledVector((walk?eye:camera).getWorldDirection(new T.Vector3()),-.62)
  if(!paused)time+=Math.min(.05,(now-last)/1000)
  last=now;dirty=false
  boats.forEach((p,i)=>{p.position.y=.16+.058*Math.sin(time*1.33+i);p.rotation.z=.045*Math.sin(time+i*2)})
  birds.forEach((g,j)=>{
    const a=time*.18+j*.29
    g.position.set(Math.sin(a)*7+1,6.4+Math.cos(j*2)*.52,Math.cos(a)*4)
    g.rotation.y=a;g.rotation.z=.17*Math.sin(time*1.8+j)
  })
  sea.material.uniforms.t.value=time
  mill.rotation.z=-time*.31;renderer.render(scene,walk?eye:camera);$('hint').hidden=true
}
requestAnimationFrame(render)
