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
sun.position.set(-22,26,19);sun.target.position.set(-7,0,6);scene.add(sun.target)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-24,right:24,top:23,bottom:-23,near:.1,far:64})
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
  cyl(x,1.49,2.752,.037,.057,1.26,0x1f4341)
  box(x,2.14,2.752,.18,.29,.18,lamps)
  cyl(x,2.35,2.752,0,.19,.16,0x1f4341,4)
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
  let prev=[a,2.16,2.752]
  for(let j=1;j<=12;j++){
    const x=a+(b-a)*j/12,y=2.16-.28*Math.sin(j*pi/12)
    rod(land,prev,[x,y,2.752],.012,iron)
    if(j%2)rock(x,y-.072,2.752,.059,.083,.06,lamps)
    prev=[x,y,2.752]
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
const rooms=[],walls=[],roundWalls=[],honey=new T.MeshBasicMaterial({color:0xffdb80})
const walnut=0x613727,oak=0xa66035,teal=0x155565,linen=0xffeac0
function roundBarrier(x,z,r){roundWalls.push([x,z,r+.079])}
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
  }else if(kind==='post'||kind==='flora'){
    const post=kind==='post'
    // The back of each shop faces the crossing. Give that side its own arcade.
    for(const side of [-1,1]){
      const u=side*.87
      B(u,.765,-f-.054,.84,.81,.045,teal)
      B(u,.761,-f-.087,.76,.73,.028,lamps)
      for(let i=-1;i<=1;i++){
        B(u+i*.194,.76,-f-.111,.02,.74,.032,oak)
        B(u,.76+i*.18,-f-.11,.761,.02,.03,oak)
      }
      B(u,.336,-f-.102,1.05,.08,.26,white)
      flowers(p,u,.42,-f-.22,.83)
      B(side*(a-.17),.69,-f-.066,.11,1.38,.12,walnut)
    }
    for(let i=0;i<25;i++){
      const t=-a+(i+.5)*w/25
      const fabric=i%2?linen:post?0xcf4e38:0x227e78
      B(t,1.236,-f-.318,w/25,.044,.66,fabric).rotation.x=-.28
      B(t,1.09,-f-.626,w/25,.121,.04,fabric)
    }
    B(0,.696,-f-.053,.51,.912,.035,walnut)
    B(0,.698,-f-.076,.46,.85,.02,linen)
    for(let i=0;i<9;i++) B(0,.5+i*.044,-f-.093,.22+rand()*.16,.011,.015,oak)
    B(0,1,-f-.094,.36,.095,.012,post?red:green)
    // Working counter, tiled drawer fronts, wrapping paper and shelves.
    solid(.59,.247,.022,1.28,.446,.54,post?teal:green)
    B(.59,.48,.022,1.35,.048,.59,oak)
    for(const u of [.18,.59,1]){
      B(u,.255,.3,.36,.356,.02,walnut)
      B(u,.255,.318,.327,.32,.02,post?teal:green)
      B(u,.33,.335,.122,.022,.033,gilt)
    }
    solid(0,.16,rear,w-.26,.29,.25,oak)
    for(let j=0;j<=3;j++)B(0,.31+j*.246,rear,w-.24,.031,.278,walnut)
    if(post){
      for(let i=0;i<=12;i++){
        let u=(i-6)*(w-.27)/12
        B(u,.67,rear,.031,.74,.262,oak)
        if(i<12)for(let j=0;j<3;j++){
          const t=u+(w-.27)/24,v=.431+j*.246
          if((i+j)%3){
            B(t,v,rear+.01,.244,.203,.243,(i+j)%2?wood:0x995835)
            B(t,v+.02,rear+.134,.123,.057,.012,gilt)
            B(t,v+.02,rear+.143,.094,.031,.01,linen)
            C(t,v-.05,rear+.146,.019,.019,.035,gilt,8).rotation.x=pi/2
          }else for(let l=0;l<3+(i%4);l++)B(t,v-.087+l*.021,rear+.01,.211,.02,.26,l%2?0xf7c990:linen).rotation.y=.08*rand()
        }
      }
      // Scale and sealed parcels.
      B(.945,.539,0,.297,.071,.252,teal)
      C(.945,.678,0,.113,.113,.109,gilt,24).rotation.x=pi/2
      C(.945,.678,.061,.101,.101,.019,linen,24).rotation.x=pi/2
      B(.962,.71,.072,.008,.088,.009,red).rotation.z=-.53
      C(.945,.812,0,.16,.106,.055,walnut)
      for(let i=0;i<3;i++){
        const u=.288+i*.024,v=.568+i*.128
        B(u,v,.07,.32,.121,.218,i===1?linen:0xcc955b)
        B(u,v,.07,.019,.126,.224,red);B(u,v,.07,.326,.126,.015,red)
      }
      // Postal clock, local print, writing desk.
      const clock=(r,z,c)=>{C(0,1.186,z,r,r,.048,c,24).rotation.x=pi/2}
      clock(.154,rear,walnut);clock(.131,rear+.027,linen)
      B(0,1.229,rear+.058,.012,.097,.013,iron)
      B(.029,1.173,rear+.058,.081,.013,.014,iron).rotation.z=-.43
      solid(-1.207,.225,.05,.459,.413,1.125,walnut)
      B(-1.207,.441,.05,.484,.052,1.16,oak)
      B(-1.17,.473,.14,.258,.011,.305,white)
      for(let j=0;j<6;j++)B(-1.245+j*.031,.481,.13,.01,.008,.138+rand()*.08,teal)
      lamp(-1.213,.47,-.322)
      pot(1.34,.02,-.836,.174,bluePot)
      C(-1.31,.466,f+.288,.155,.155,.833,red)
      C(-1.31,.874,f+.288,.076,.19,.123,red)
      for(const v of [.071,.588,.813])C(-1.31,v,f+.288,.166,.166,.033,walnut)
      B(-1.31,.713,f+.442,.193,.048,.027,iron)
      B(-1.31,.402,f+.443,.15,.178,.028,white)
      barrier(x-1.31,z+f+.288,.32,.32)
    }else{
      for(let k=0;k<3;k++)for(let i=0;i<9;i++){
        const u=(i-4)*.348,v=.326+k*.246
        if((i+k)%3===0)pot(u,v,rear,.071,bluePot)
        else bouquet(p,u,v,rear,.102,books[(i+k)%7],i+k)
      }
      for(let i=0;i<4;i++)bouquet(p,.18+i*.267,.507,.048,.16,books[i],i*2)
      for(const i of [-1,1]){
        solid(i*1.38,.148,-.25,.437,.264,1.41,walnut)
        for(let j=0;j<4;j++)bouquet(p,i*1.38,.28,-.76+j*.34,.195,terracotta,j)
      }
      for(let i=-2;i<=2;i++){
        const u=.5*i,v=1.04+.085*Math.sin(i*3.7)
        C(u,(1.38+v)/2,-.719,.006,.006,1.38-v,wood)
        pot(u,v,-.719,.084,terracotta)
      }
    }
    B(.829,.21,f-.245,1.33,.38,.392,walnut)
    barrier(x+.829,z+f-.245,1.33,.392)
    lamp(1.192,.402,f-.253);mug(.575,.415,f-.236,linen)
    pot(.877,.405,f-.25,.099,bluePot)
  }else if(kind==='tea'||kind==='glass'||kind==='diner'){
    const tea=kind==='tea',glass=kind==='glass'
    // A service counter, individual tableware and wall-mounted shop displays.
    solid(.58,.25,.015,1.15,.47,.52,tea?teal:glass?0x287a80:terracotta)
    B(.58,.51,.018,1.24,.07,.58,oak)
    for(let i=0;i<5;i++){
      const xx=-a+.31+i*(w-.62)/4
      solid(xx,.78,rear+.14,.47,.76,.32,walnut)
      B(xx,.84,rear+.321,.4,.61,.025,i%2?linen:0xe6c99b)
      if(tea){
        C(xx,.59,rear+.364,.102,.083,.17,[0xc58b56,0x6d99a1,0xd29568][i%3],10)
        C(xx,.688,rear+.364,.084,.084,.013,linen,12)
        for(let k=0;k<3;k++)B(xx-.11+k*.11,.28,rear+.34,.067,.32,.14,[jade,brass,red][(i+k)%3])
      }else if(glass){
        C(xx,.59,rear+.364,.1,.1,.18,[0x63a7ad,0xa4d3c7,0x4d8190,0xd5a46d][i%4],8)
        C(xx,.69,rear+.364,.09,.09,.018,linen,12)
        for(let k=0;k<3;k++)box(xx-.105+k*.105,.27,rear+.35,.071,.25,.11,[0x59adb2,0x8dd3c0,0x7c91bf][(i+k)%3],p)
      }else{
        for(let k=0;k<4;k++){
          const food=rock(xx-.105+(k%2)*.21,.48+Math.floor(k/2)*.13,rear+.37,.065,.045,.06,[0xefa247,0xc95839,0x789846,0xffd383][(i+k)%4],p)
        }
        C(xx,.74,rear+.365,.036,.036,.12,brass,8)
      }
    }
    for(const [xx,zz] of [[-.53,-.2],[.43,-.28]]){
      seat(xx,zz)
      B(xx,.52,zz-.29,.76,.08,.58,oak)
      C(xx,.575,zz-.29,.19,.19,.045,linen,12)
      for(let k=0;k<3;k++)rock(xx-.13+k*.13,.62,zz-.29,.046,.032,.045,[jade,red,brass][k],p)
    }
    for(let i=0;i<7;i++){
      const xx=-a+.3+i*(w-.6)/6
      lamp(xx,.78,-f+.19)
    }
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
  if(i%5===0&&i!==20)barrel(x,.93,5.112)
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

// 南湾 — two quays, one tidal canal and a loop back into the old village.
const jade=0x237e7a, mail=0xbb4937, sand=0xf5d497, brass=0xe5a956, ink=0x184358
const quays=[[-22.1,-9],[-6.3,5.94]]
const bridges=[[-1.1,6.49,10.5,.18],[-14.5,5.325,10.5,.46]]
const crossings=[11.42,16.21]
const arcHeight=(t,h)=>.92+4*h*t*(1-t)
function bouquet(p,x,y,z,r,c,k){
  cyl(x,y+r*.54,z,.67*r,.48*r,r*1.08,c,8,p)
  cyl(x,y+r,z,.754*r,.75*r,.16*r,c,8,p)
  for(let i=0;i<7;i++){
    const a=i*2.4,dx=Math.sin(a)*r*.82,dz=Math.cos(a)*r*.82
    const v=y+r*(1.64+rand()*.56)
    rod(p,[x,y+r*.85,z],[x+dx,v,z+dz],.062*r,green)
    rock(x+dx*.83,v-.33*r,z+dz*.83,.36*r,.39*r,.26*r,0x5c9148,p)
    rock(x+dx,v,z+dz,r*.37,r*.326,r*.342,[0xff9265,0xffcc35,0xff658a,0xffeee1,0xac84df][(i%2+k)%5],p)
    rock(x+dx,v+.254*r,z+dz,.18*r,.126*r,.17*r,0xffce40,p)
  }
}
function chainLight(x,z,X,Z,h,n,festive=true){
  let prev=[x,h,z]
  for(let i=1;i<=n;i++){
    const t=i/n,u=x+t*(X-x),v=z+t*(Z-z),y=h-.274*4*t*(1-t)
    rod(land,prev,[u,y,v],.009,iron)
    if(i<n){
      if(!festive||i%2===0){
        cyl(u,y-.039,v,.018,.018,.076,iron,6)
        rock(u,y-.099,v,.058,.071,.058,honey)
      }else{
        const dx=(X-x)/n*.42,dz=(Z-z)/n*.42
        triangle([u-dx,y,v-dz],[u+dx,y,v+dz],[u+.038,y-.244,v+.02],[mail,linen,jade,brass][(i>>1)%4],land)
      }
    }
    prev=[u,y,v]
  }
}
function quayLamp(x,z,base=.92,p=land,solid=true){
  const lamp=group(x,base-.92,z,0,p)
  buildLamp(lamp)
  if(solid)barrier(x,z,.25,.25)
}
function buildLamp(p){
  const x=0,z=0

  cyl(x,1.516,z,.026,.042,1.213,iron,8,p)
  for(const y of [1.026,2.14,2.413])cyl(x,y,z,.106,.129,.076,ink,6,p)
  cyl(x,2.274,z,.121,.079,.252,honey,6,p)
  cyl(x,2.51,z,.011,.168,.176,iron,6,p)
  for(let i=0;i<6;i++){
    const a=i*pi/3
    rod(p,[x+Math.sin(a)*.08,2.15,z+Math.cos(a)*.08],[x+Math.sin(a)*.12,2.404,z+Math.cos(a)*.12],.008,iron)
  }
  rock(x,2.61,z,.037,.049,.037,brass,p)
  cyl(0,.954,0,.108,.138,.068,ink,8,p)
}
function bridge(x,z,X,Z,rise,paint){
  const len=Math.hypot(X-x,Z-z),p=group(x,0,z,Math.atan2(X-x,Z-z))
  const n=Math.ceil(len/.152)
  for(let i=0;i<n;i++){
    const t=(i+.5)/n,v=arcHeight(t,rise)
    box(0,v-.054,t*len,1.47,.105,len/n-.003,i%3?0xc88650:0xd89f64,p).rotation.x=-Math.atan(4*rise*(1-2*t)/len)
    for(const sign of [-1,1])box(sign*.664,v-.193,t*len,.14,.286,len/n+.002,paint,p)
  }
  for(const sign of [-1,1]){
    const u=sign*.677
    // The quay starts just before the end of each north-south bridge.
    if(x===X)barrier(x+u,Z,.116,.116)
    for(let j=0;j<=12;j++){
      const t=j/12,v=arcHeight(t,rise),y=v+.392
      box(u,v+.18,t*len,.059,.447,.059,paint,p)
      if(j%4===0){
        box(u,v*.5+.198,t*len,.116,v+.54,.116,paint,p)
        cyl(u,y+.109,t*len,.074,.071,.05,brass,8,p)
        rock(u,y+.179,t*len,.075,.095,.075,honey,p)
      }
      if(j)for(const offset of [0,-.214]){
        rod(p,[u,arcHeight(t-1/12,rise)+.392+offset,(t-1/12)*len],[u,y+offset,t*len],offset?.017:.031,offset?paint:brass)
      }
    }
  }
}
for(const [x,a,b,h] of bridges)bridge(x,a,x,b,h,x< -3?mail:jade)
for(const z of crossings)bridge(-9,z,-6.3,z,.239,mail)
for(const [left,right] of quays){
  const x=(left+right)/2,w=right-left
  box(x,.333,14.55,w,1.087,8.1,0xb89471)
  box(x,.87,14.55,w,.088,8.1,0xf0d9b0)
  const nx=Math.round(w/.6)
  for(let i=0;i<nx;i++){
    const u=left+w*(i+.5)/nx
    for(let j=0;j<18;j++){
      if(j>=5&&j<9&&u< -9&&(u< -15.95||u> -13.53))continue
      const c=[0xeed2a3,0xe6c597,0xf4d9ae,0xe9cba0][Math.floor(rand()*4)]
      box(u,.904,10.725+.45*j,w/nx-.009,.031,.442,c)
    }
    for(const v of [10.47,18.607]){
      box(u,.832,v,w/nx-.009,.151,.145,linen)
      for(let j=0;j<3;j++)box(u,.164+j*.231,v,w/nx-.02,.214,.087,j%2?0xab886a:0xc8a57d)
    }
  }
  for(const v of [11.42,16.21]){
    for(const t of [-1,1]){
      box(x,.922,v+t*.476,w,.004,.038,0xb5885c)
      box(x,.923,v+t*.53,w,.004,.019,0xb5885c)
    }
  }
  for(let j=0;j<23;j++){
    const z=10.68+j*.35
    for(const edge of [left,right]){
      box(edge,.807,z,.173,.214,.343,linen)
      if(Math.min(...crossings.map(v=>Math.abs(v-z)))>1&&j%3===0){
        cyl(edge,1.042,z,.065,.079,.411,walnut,8)
        cyl(edge,1.21,z,.07,.07,.048,brass,8)
      }
    }
  }
}
room(-18.41,.898,13.592,3.84,2.896,0xffcd91,'风帆邮局','post')
room(-11.786,.898,13.592,3.81,2.896,0xffe4b7,'薄荷花房','flora')

// Cloud-sail island: a second walkable neighbourhood linked to the old harbor.
// Its street grid, shops, homes and lookout extend the original playable map.
const islandFloor=.385
const causeway={west:5.68,east:12.58,z:13.55,width:1.64}
const bridgeTop=u=>{
  const t=T.MathUtils.clamp((u-causeway.west)/(causeway.east-causeway.west),0,1)
  return .92+(islandFloor-.92)*t*t*(3-2*t)+.11*Math.sin(pi*t)**2
}
// A tapered natural headland replaces the rectangular display plinth.
const shoreShape=[
  [12.0,-6.4],[15.1,-6.9],[18.0,-6.1],[20.4,-6.6],[23.1,-5.8],[25.5,-6.1],[28.7,-4.7],[31.2,-2.5],
  [31.8,.2],[31.1,3.0],[31.5,6.4],[30.8,9.8],[31.1,12.4],[29.8,15.7],[28.6,18.7],[26.6,20.4],
  [23.4,21.1],[20.4,20.3],[17.3,20.9],[14.5,19.2],[12.7,16.8],[11.5,13.8],[12.2,10.4],[11.5,7.2],[12.1,3.8],[11.6,.8],[12.4,-2.7]
]
function islandContains(u,v){
  let inside=false
  for(let i=0,j=shoreShape.length-1;i<shoreShape.length;j=i++){
    const [x,z]=shoreShape[i],[X,Z]=shoreShape[j]
    if((z>v)!==(Z>v)&&u<(X-x)*(v-z)/(Z-z)+x)inside=!inside
  }
  return inside
}
const shoreCenter=shoreShape.reduce((a,p)=>[a[0]+p[0]/shoreShape.length,a[1]+p[1]/shoreShape.length],[0,0])
const baseIsland=group(shoreCenter[0],0,shoreCenter[1],0,land)
const shoreShapeLocal=shoreShape.map(([x,z])=>[x-shoreCenter[0],-(z-shoreCenter[1])])
const contour=new T.Shape()
contour.moveTo(...shoreShapeLocal[0])
for(const [x,z] of shoreShapeLocal.slice(1))contour.lineTo(x,z)
contour.closePath()
const shoreGeo=new T.ExtrudeGeometry(contour,{depth:.682,bevelEnabled:false,curveSegments:2})
shoreGeo.rotateX(-pi/2);shoreGeo.translate(0,-.31,0)
add(shoreGeo,0xb99b76,0,0,0,baseIsland)
const topGeo=new T.ShapeGeometry(contour,2);topGeo.rotateX(-pi/2);topGeo.translate(0,islandFloor,0)
add(topGeo,0xe5cda6,0,0,0,baseIsland)
// Closely spaced stone courses follow the full cove contour.
for(let i=0;i<shoreShape.length;i++){
  const [x,z]=shoreShape[i],[X,Z]=shoreShape[(i+1)%shoreShape.length]
  const len=Math.hypot(X-x,Z-z),steps=Math.ceil(len/.82),angle=Math.atan2(X-x,Z-z)
  for(let j=0;j<steps;j++){
    const t=(j+.5)/steps,px=x+(X-x)*t,pz=z+(Z-z)*t
    rock(px,.045,pz,.54,.43,.48,[0x938d7e,0xa49b88,0xb4a187][(i+j)%3]).rotation.y=angle
    box(px,.298,pz,.68,.12,.22,(i+j)%3?0xd5bd98:0xc3a984).rotation.y=angle
  }
}
// Stone coping follows the same shoreline as the ground. Split at the landing
// so a railing section can never extend through the walking deck.
for(let i=0;i<shoreShape.length;i++){
  const [x,z]=shoreShape[i],[X,Z]=shoreShape[(i+1)%shoreShape.length]
  const len=Math.hypot(X-x,Z-z),angle=Math.atan2(-(Z-z),X-x)
  const limits=[0,1]
  const opening=X<13&&x<13
  if(opening&&z!==Z)for(const edge of [causeway.z-1,causeway.z+1]){
    const t=(edge-z)/(Z-z)
    if(t>0&&t<1)limits.push(t)
  }
  limits.sort((a,b)=>a-b)
  for(let k=1;k<limits.length;k++){
    const a=limits[k-1],b=limits[k],mid=(a+b)/2
    if(opening&&Math.abs(z+(Z-z)*mid-causeway.z)<1)continue
    const steps=Math.ceil(len*(b-a)/1.55)
    for(let j=0;j<steps;j++){
      const t=a+(b-a)*(j+.5)/steps,px=x+(X-x)*t,pz=z+(Z-z)*t
      box(px,.458,pz,len*(b-a)/steps-.028,.15,.16,0x927653).rotation.y=angle
      if(i%3===0&&j%2===0&&!(i>=7&&i<=15)){
        cyl(px,.62,pz,.052,.066,.21,wood,8);cyl(px,.739,pz,.074,.074,.035,brass,8)
      }
    }
  }
}
// A single paving surface at intersections, no competing tops or curbs across
// walking lines. Endpoints stop on the actual island and outside house plots.
const lanes=[
  [12.7,30.46,5.77,7.83],[12.58,30.22,11.31,12.91],
  [15.55,16.99,-2.83,16.39],[21.98,23.14,4.9,14.06],
  [27.81,28.96,4.7,13.14],[12.53,16.99,12.91,14.23],
  [15.55,16.99,16.39,17.85],[16.99,25.75,17.04,17.85],
  [16.99,21.64,-2.37,-1.49]
]
const paved=(x,z)=>lanes.some(([l,r,a,b])=>x>=l&&x<=r&&z>=a&&z<=b)
const pavingHeight=islandFloor+.021
{
  const xs=[...new Set(lanes.flatMap(([l,r])=>[l,r]))].sort((a,b)=>a-b)
  const zs=[...new Set(lanes.flatMap(([, ,a,b])=>[a,b]))].sort((a,b)=>a-b)
  for(let j=1;j<zs.length;j++)for(let i=1;i<xs.length;i++){
    const w=xs[i]-xs[i-1],d=zs[j]-zs[j-1],x=xs[i]-w/2,z=zs[j]-d/2
    if(paved(x,z))box(x,pavingHeight-.018,z,w,.036,d,0xc9b18d)
  }
}
// Quiet, intentional planting pockets: green never competes with the street axis.
for(const [cx,cz,n] of [[14,4.6,6],[19.3,4.8,5],[26,4.7,6],[14.1,11,5],[25.8,10.5,5],[15.2,18.5,5],[26.9,18.5,5]]){
  for(let i=0;i<n;i++){
    const x=cx+(rand()-.5)*1.35,z=cz+(rand()-.5)*.9
    if(paved(x,z)||!islandContains(x,z)||rooms.some(r=>Math.abs(x-r.x)<r.a+.52&&Math.abs(z-r.z)<r.f+.52))continue
    if(i%2===0)bush(x,islandFloor,z);else grass(x,islandFloor,z,.22+rand()*.17)
  }
}
// Three new walk-in businesses with detailed stock, seating and lit signs.
room(14.03,.414,9.25,3.55,2.76,0xffd298,'云帆茶室','tea')
room(20.15,.414,9.25,3.72,2.82,0xffe1ad,'海玻璃工坊','glass')
room(26.18,.414,9.25,3.66,2.82,0xffc989,'星砂食堂','diner')
// A row of individually proportioned homes, balconies, shutters and roof tiles.
for(const [x,z,w,h,c,a] of [[13.65,1.9,2.55,1.88,white,-.04],[18.9,1.9,2.76,2.12,0xffd8a6,.03],[24.3,1.9,2.48,1.72,0xf4b88a,-.06],[29.25,1.9,2.42,2.04,white,.04],[14.05,15.68,2.6,2.08,0xffe4bb,.03],[18.85,15.2,2.8,2.23,white,-.04],[24.5,15.2,2.5,1.83,0xffcea0,.05],[27.78,15.16,2.6,2.05,white,-.03]]){
  house(x,islandFloor-.018,z,w,h,2.15,c,a,true)
  barrier(x,z,w+.10,2.27)
}
for(const [x,z,s] of [[13.1,4.5,.68],[17.84,4.35,.66],[26.5,4.2,.65],[29.95,4.45,.62],
  [13.9,18.08,.67],[17.64,19.27,.71],[23.25,19.14,.65],[27.05,18.16,.68],
  [18.98,10.89,.57],[27.58,10.99,.56]]){
  orchard(x,islandFloor,z,s,z<5&&x%2>0)
  barrier(x,z,.36*s,.36*s)
  flowers(land,x-.28,islandFloor,z+.28,.51)
}
// The Sea-glass pavilion and its stepped, lantern-ringed lookout.
{
  const x=21.65,z=2.49
  roundBarrier(x,z,2.12)
  cyl(x,.8,z,2.05,2.18,.76,0xd7c39c,12)
  cyl(x,1.37,z,1.55,1.55,.42,teal,12)
  cyl(x,1.64,z,1.32,1.32,.14,linen,12)
  for(let i=0;i<12;i++){
    const a=i*pi/6
    const px=x+1.29*Math.cos(a),pz=z+1.29*Math.sin(a)
    box(px,1.13,pz,.12,.74,.14,white).rotation.y=-a
    const win=box(px,1.42,pz,.073,.36,.035,0x62aab0);win.rotation.y=-a
  }
  cyl(x,1.81,z,.2,.19,.48,brass,10)
  const roof=cyl(x,2.12,z,0,1.58,.75,0xb94c35,12);roof.rotation.y=pi/12
  sphere(land,x,2.53,z,.13,brass)
  for(let i=0;i<8;i++){
    const a=(i+.5)*pi/4,px=x+1.88*Math.cos(a),pz=z+1.88*Math.sin(a)
    const lampGround=1.18
    quayLamp(px,pz,lampGround,land,false)
    box(x+1.88*Math.cos(a),1.207,z+1.88*Math.sin(a),.29,.054,.33,0xc59b68).rotation.y=-a
  }
  plaque(x,1.46,z+1.565,'海玻璃亭',1.46)
}
// A calm northern headland park: one lookout, a walkable loop, and deliberate planting.
{
 const cx=21.55,cz=-3.38
 for(const [x,z,w,d] of [[cx,cz-1.46,2.8,.22],[cx-1.34,cz,.22,2.70],[cx+1.34,cz,.22,2.70],[cx,cz+1.46,2.8,.22]]){
  box(x,islandFloor+.017,z,w,.034,d,0xc5a985)
 }
 for(const [x,z] of [[cx-2.5,cz-.7],[cx+2.4,cz+.85],[cx-1.4,cz+1.8],[cx+1.5,cz-1.7]]){
  orchard(x,islandFloor,z,.56,false)
  barrier(x,z,.21,.21)
  flowers(land,x,islandFloor,z+.4,.50)
 }
 for(const [x,z] of [[cx-1.95,cz-.86],[cx+1.9,cz+.83]])islandBench(x,z,.83)
 const lookout=group(cx,islandFloor,cz,0)
 roundBarrier(cx,cz,1.09)
 cyl(0,.15,0,1.02,1.14,.3,0xd2bd9b,12,lookout)
 cyl(0,.34,0,.77,.86,.12,linen,12,lookout)
 cyl(0,.48,0,.27,.31,.24,brass,10,lookout)
 for(let i=0;i<8;i++){
  const a=i*pi/4
  rod(lookout,[0,.49,0],[.73*Math.cos(a),.37,.73*Math.sin(a)],.025,0x79a9a0)
 }
 plaque(cx,.72,cz+.72,'潮岬望台',1.3)
 // A slender beacon tower crowns the headland and balances the old harbor lighthouse.
 const tx=cx+2.97,tz=cz-1.25
 roundBarrier(tx,tz,.67)
 cyl(tx,.758,tz,.53,.69,.75,0xbca37c,10)
 cyl(tx,1.22,tz,.43,.49,.18,linen,10)
 cyl(tx,1.78,tz,.3,.38,.95,white,10)
 for(let k=0;k<4;k++){
  const a=k*pi/2,px=tx+.29*Math.cos(a),pz=tz+.29*Math.sin(a)
  box(px,1.82,pz,.09,.39,.045,0x78aeb1).rotation.y=-a
 }
 cyl(tx,2.32,tz,.47,.47,.13,brass,10)
 cyl(tx,2.6,tz,.34,.34,.46,teal,10)
 cyl(tx,2.87,tz,.4,.4,.1,brass,10)
 const cap=cyl(tx,3.18,tz,0,.51,.56,0xb95139,10);cap.rotation.y=pi/10
 sphere(land,tx,3.5,tz,.095,brass)
 plaque(tx,1.36,tz+.39,'潮岬灯台',.84)
 for(let i=0;i<3;i++){
  const x=13.3+i*1.35,z=-4.3+i*.3
  orchard(x,islandFloor,z,.52+i*.04,false)
  barrier(x,z,.25,.25)
 }
 // Stone approach joins the park without overlapping the boundary coping.
 for(const [x,z,w,d] of [[20.34,-2.08,.41,.38],[20.83,-2.16,.42,.38],[21.31,-2.24,.41,.38]]){
  if(!paved(x,z))box(x,islandFloor+.019,z,w,.038,d,0xd6c19e)
 }
 for(let i=0;i<6;i++){
  const x=26.2+i*.55,z=-4.8+Math.sin(i*.8)*.22
  grass(x,.43,z,.16+rand()*.09)
 }
}
// A sculpted tidal garden with stepping stones, benches, flower beds and a fountain.
for(let j=0;j<9;j++){
  const x=17.35+j*.72
  flowers(land,x,islandFloor,18.5,.62)
  for(let k=0;k<3;k++)rock(x+(rand()-.5)*.4,islandFloor+.02,18.1+rand()*.72,.08,.035,.08,[0xffe2a8,0xeb8a7c,0xc88bc6][(j+k)%3])
}
function islandBench(x,z,w=1.16){
  const y=islandFloor
  box(x,y+.27,z,w,.081,.31,oak)
  box(x,y+.43,z-.133,w,.16,.048,oak)
  for(const s of [-1,1]){
    box(x+s*(w/2-.12),y+.13,z,.072,.26,.26,wood)
    box(x+s*(w/2-.12),y+.38,z-.13,.06,.25,.063,wood)
  }
  barrier(x,z,w,.31)
}
for(const x of [18.35,21.6,24.86])islandBench(x,16.58)
roundBarrier(21.6,18.36,.79)
cyl(21.6,.568,18.36,.68,.78,.365,teal,12)
cyl(21.6,.792,18.36,.65,.68,.09,linen,12)
cyl(21.6,.957,18.36,.19,.21,.42,brass,10)
for(let j=0;j<8;j++){
  const a=j*pi/4
  rod(land,[21.6,1.09,18.36],[21.6+.57*Math.cos(a),.84,18.36+.57*Math.sin(a)],.027,0x75b8b3)
}
// The render and walking surface sample the same continuous ramp.
{
  const {west,east,z,width}=causeway,n=52,step=(east-west)/n
  for(let i=0;i<n;i++){
    const x=west+(i+.5)*step,y=bridgeTop(x)
    const slope=Math.atan2(bridgeTop(x+step/2)-bridgeTop(x-step/2),step)
    box(x,y-.062,z,step-.005,.124,width,i%4===0?0xd9a46e:0xc58c56).rotation.z=slope
    for(const side of [-1,1]){
      box(x,y-.169,z+side*.748,step+.003,.24,.125,side===1?jade:mail).rotation.z=slope
    }
  }
  for(const side of [-1,1]){
    const railZ=z+side*.741
    const last=east-.24,first=west+.27,count=17
    // Shore ground overlaps the ramp. Keep both rails solid through the landing.
    barrier((first+last)/2,railZ,last-first+.082,.092)
    for(let i=0;i<=count;i++){
      const x=first+(last-first)*i/count,y=bridgeTop(x)
      box(x,y+.215,railZ,.082,.43,.092,wood)
      if(i){
        const X=first+(last-first)*(i-1)/count
        for(const h of [.178,.38])rod(land,[X,bridgeTop(X)+h,railZ],[x,y+h,railZ],h>.2?.028:.018,h>.2?brass:wood)
      }
    }
    for(const f of [.16,.50,.84]){
      const x=west+(east-west)*f,y=bridgeTop(x)
      const lamp=group(x,y-.92,railZ)
      lamp.scale.set(.64,.69,.64)
      lamp.position.y=y-.92*.69
      buildLamp(lamp)
    }
  }
}
for(const [x,z] of [[12.69,6.04],[12.7,8.12],[12.68,15.1],[14.83,17.32],[29.9,5.19],[29.85,9.28],[29.3,13.84],[27.89,18.23]]){
  if(islandContains(x,z))quayLamp(x,z,islandFloor)
}
// Monumental but slender gate, aligned to the bridge and the main street.
{
 const x=21.6,z=6.65
 for(const s of [-1,1]){
  box(x+s*1.57,1.78,z,.56,2.79,.7,0xb39a78)
  barrier(x+s*1.57,z,.56,.7)
  box(x+s*1.57,3.16,z,.79,.18,.9,0xd8c4a1)
  box(x+s*1.57,3.52,z,.92,.49,1.03,0xe6d3b2)
  for(const t of [-1,1])box(x+s*1.57,3.87,z+t*.32,.96,.12,.13,brass)
  cyl(x+s*1.57,4.07,z,.06,.095,.3,brass,8)
 }
 add(new T.TorusGeometry(1.56,.105,8,32,pi),0xe4d0ad,x,1.63,z)
 box(x,3.19,z,3.25,.19,.74,0xd8c4a1)
 box(x,3.34,z,1.68,.08,.52,0x526f6c)
 plaque(x,3.45,z-.39,'雲帆門',1.2)
 for(const s of [-1,1]){
  box(x+s*1.57,.495,z,.77,.22,.91,0xc7af89)
 }
}
for(const [u,v] of [[-21.76,10.83],[-15.39,10.83],[-13.62,10.83],[-9.39,10.83],[-5.81,10.83],[-1.99,10.83],[-.21,10.83],[5.46,10.83],[-21.76,17.98],[-9.42,17.97],[-5.82,17.99],[5.44,17.98]])quayLamp(u,v)
for(const u of [-15.39,-13.62,-1.99,-.21]){
  const end=u< -9?5.57:6.52
  cyl(u,1.684,end,.024,.042,1.611,iron,8)
  chainLight(u,end,u,10.83,2.483,16)
}
for(const v of [12.21,13.46,14.78])chainLight(-16.48,v,-13.69,v,2.28,10)
for(const u of [-18.114,-15.97,-11.584,-3.824,.746]){
  const v=u< -8?17.77:18.027
  cyl(u,.995,v,.537,.553,.152,linen,12)
  cyl(u,1.071,v,.482,.491,.028,0x618737,12)
  orchard(u,1.083,v,.75+rand()*.28,u===-5.21?'blossom':false)
  barrier(u,v,.947,.946)
}
for(const u of [-21.173,-15.924,-9.45,-5.73,.018,5.376]){
  for(const v of [12.64,14.707]){
    tree(u,.92,v,1.79+rand()*.49);bush(u,.92,v);barrier(u,v,.51,.52)
  }
}

// Riveted copper observatory. The radial gaps between columns are passageways.
const ox=2.797,oz=13.537,R=1.86,rotunda=group(ox,.92,oz)
const midnight=0x143851, mint=0x50b4ac, sunDisk=new T.MeshBasicMaterial({color:0xffdf79})
const ring=(p,x,y,z,r,t,c,n=48)=>{
  const m=add(new T.TorusGeometry(r,t,6,n),c,x,y,z,p);m.rotation.x=pi/2;return m
}
function sphere(p,x,y,z,r,c){return add(new T.SphereGeometry(r,18,12),c,x,y,z,p)}
cyl(0,.017,0,2,2,.035,white,48,rotunda)
cyl(0,.036,0,1.736,1.74,.018,midnight,48,rotunda)
for(const r of [.67,1.395,1.463,1.698])ring(rotunda,0,.049,0,r,.009,brass)
for(let i=0;i<16;i++){
  const a=i*pi/8,p=group(0,0,0,a,rotunda)
  triangle([-.128,.051,.52],[.128,.051,.52],[0,.051,i%2?1:1.34],i%2?jade:brass,p)
  for(let t=0;t<4;t++)box(0,.052,1.534+t*.031,.02,.006,.017,brass,p)
  if(i%2===1){
    const X=ox+Math.sin(a)*R,Z=oz+Math.cos(a)*R
    barrier(X,Z,.29,.29)
    cyl(0,.711,R,.081,.115,1.41,white,12,p)
    for(let j=0;j<8;j++){
      const b=j*pi/4
      cyl(Math.sin(b)*.092,.726,R+Math.cos(b)*.092,.012,.014,1.096,0xe3b97f,6,p)
    }
    for(const y of [.111,1.337]){
      box(0,y,R,.29,.147,.29,midnight,p)
      cyl(0,y+.079,R,.172,.162,.039,brass,8,p)
      cyl(0,y-.077,R,.162,.17,.039,brass,8,p)
    }
    for(let j=0;j<3;j++)cyl(0,1.21+j*.029,R,.117,.12,.011,brass,16,p)
  }else{
    // Shallow fan arches spanning each bay.
    for(let j=0;j<12;j++){
      const t=(j+.5)*pi/12,u=.687*Math.cos(t),v=1.11+.277*Math.sin(t)
      box(u,v,1.721,.182,.072,.157,j%2?linen:0xf9d48f,p).rotation.z=Math.atan2(.277*Math.cos(t),-.687*Math.sin(t))
    }
    cyl(0,1.238,1.719,.008,.008,.28,brass,6,p)
    rock(0,1.105,1.719,.064,.095,.064,honey,p)
  }
}
for(const [v,r,t,c] of [[1.435,1.895,.084,midnight],[1.485,1.96,.034,brass],[1.52,1.86,.06,jade],[1.621,1.867,.031,brass],[1.691,1.832,.035,brass]]){
  ring(rotunda,0,v,0,r,t,c)
}
add(new T.CylinderGeometry(1.85,1.87,.24,48,1,true),midnight,0,1.562,0,rotunda)
const roof=add(new T.SphereGeometry(1.847,40,16,0,2*pi,0,pi/2),jade,0,1.664,0,rotunda)
roof.scale.y=.767
const ceiling=add(new T.SphereGeometry(1.837,40,16,0,2*pi,0,pi/2),midnight,0,1.663,0,rotunda)
ceiling.scale.set(-1,.767,1)
for(let j=0;j<20;j++){
  const p=group(0,1.661,0,j*pi/10,rotunda)
  for(let i=0;i<12;i++){
    const t=i*pi/24,T1=t+pi/24
    rod(p,[0,1.436*Math.sin(t),1.851*Math.cos(t)],[0,1.436*Math.sin(T1),1.851*Math.cos(T1)],.019,brass)
    if(i<9)rock(.06,1.368*Math.sin(t+.066),1.77*Math.cos(t+.066),.015,.018,.018,sunDisk,p)
  }
  for(let k=0;k<3;k++)box((k-1)*.178,-.105,1.876,.083,.083,.045,k===1?brass:mint,p).rotation.z=pi/4
}
for(let j=0;j<4;j++){
  const t=j*.27
  ring(rotunda,0,1.667+1.421*Math.sin(t),0,1.85*Math.cos(t),.015,0x156268)
}
cyl(0,3.153,0,.17,.362,.261,midnight,20,rotunda)
cyl(0,3.413,0,.027,.061,.552,brass,8,rotunda)
sphere(rotunda,0,3.699,0,.139,sunDisk)
ring(rotunda,0,3.699,0,.316,.024,brass).rotation.x=.17
ring(rotunda,0,3.699,0,.249,.024,brass).rotation.set(1.22,0,.32)
for(const [h,r,c] of [[.091,.612,brass],[.167,.529,midnight],[.217,.491,jade],[.271,.405,brass]])cyl(0,h,0,r,r+.025,.079,c,16,rotunda)
cyl(0,.41,0,.143,.309,.278,ink,16,rotunda)
ring(rotunda,0,.506,0,.192,.027,brass)
barrier(ox,oz,1.04,1.04)
const orrery=group(ox,1.889,oz,0,scene)
sphere(orrery,0,0,0,.154,sunDisk)
for(let k=0;k<4;k++){
  const p=group(0,0,0,k*1.39,orrery)
  p.rotation.x=k*.571
  const r=.229+k*.093
  ring(p,0,0,0,r,.009,brass)
  sphere(p,r,0,0,.041+k*.009,[0xb9442e,0x3387bb,0xffbc54,0x38aa97][k])
  if(k===3)ring(p,r,0,0,.11,.009,brass).rotation.x=.71
}
orrery.traverse(m=>m.castShadow=false)
plaque(ox,2.486,oz+1.971,'南湾观星馆',1.12)
// Market awnings, slatted crates, citrus, pumpkins, and flower buckets.
function market(x,z,cloth,k){
  const p=group(x,.92,z)
  barrier(x,z,1.591,.68)
  for(const u of [-.695,.695])for(const v of [-.29,.29]){
    box(u,.582,v,.046,1.179,.046,walnut,p)
    cyl(u,1.202,v,.051,.058,.074,brass,6,p)
  }
  box(0,.369,0,1.51,.081,.727,walnut,p)
  for(let j=0;j<5;j++)for(const v of [-.313,.313])box(0,.067+j*.069,v,1.45,.06,.064,j%2?oak:0xce8248,p)
  for(let j=0;j<13;j++){
    const u=(j-6)*.126,c=j%2?linen:cloth
    for(const t of [-1,1]){
      box(u,1.225,t*.239,.127,.042,.54,c,p).rotation.x=t*.341
      box(u,1.08,t*.492,.125,.127,.028,c,p)
      cyl(u,1.021,t*.492,.063,.063,.028,c,10,p).rotation.x=pi/2
    }
  }
  box(0,1.341,0,1.73,.046,.052,walnut,p)
  for(let i=-1;i<=1;i++){
    const u=i*.429
    for(const t of [-1,1]){
      box(u+t*.206,.472,0,.021,.137,.544,wood,p)
      box(u,.472,t*.266,.413,.137,.026,0xe3ad69,p)
    }
    for(let j=0;j<4;j++)for(let l=0;l<5;l++){
      const xx=u-.15+j*.098+rand()*.009,v=l*.101-.197,y=.528+rand()*.03
      rock(xx,y,v,.056,.059,.055,[0xffac18,0xeb4932,0x91b923,0xffd962,0x8061ac][(k+i+1)%5],p)
      if(j%2)rock(xx+.01,y+.051,v,.032,.009,.017,green,p)
    }
    box(u,.474,.286,.149,.087,.01,linen,p)
    for(let j=0;j<3;j++)box(u-.036+j*.034,.476,.295,.014,.035,.005,walnut,p)
  }
}
market(-4.31,12.85,mail,0)
market(-2.581,12.85,jade,2)
market(-4.31,14.865,0xffad25,1)
market(-2.581,14.865,mail,0)
for(const u of [-5.318,-1.65]){
  for(const v of [12.27,15.311]){
    cyl(u,1.701,v,.022,.036,1.58,wood,8)
    barrier(u,v,.075,.075)
  }
  chainLight(u,12.27,u,15.311,2.488,12)
}
for(let j=0;j<2;j++)chainLight(-5.318,12.27+j*3.041,-1.65,12.27+j*3.041,2.488,12)
for(const u of [-5.246,-1.546])for(const v of [12.79,14.865]){
  bouquet(land,u,.925,v,.185,terracotta,2)
  barrier(u,v,.242,.253)
}
// Mosaic paving and tiny moored rowing boats on the canal.
for(const z of [12.33,13.534,14.819]){
  const p=group(-14.83,.925,z)
  for(let i=0;i<8;i++){
    const q=group(0,0,0,i*pi/4,p)
    triangle([-.092,0,.179],[.092,0,.179],[0,0,.458],i%2?jade:terracotta,q)
  }
  cyl(0,0,0,.135,.135,.01,brass,12,p)
}
for(let j=0;j<2;j++){
  const p=group(-8.407+j*1.46,.065,13.242+j*.766,j?.137:-.133)
  cyl(0,.094,0,.32,.232,.231,j?mail:teal,10,p).scale.z=2.86
  cyl(0,.218,0,.284,.284,.028,walnut,10,p).scale.z=2.739
  for(let k=-1;k<=1;k++)box(0,.25,k*.32,.517,.061,.096,sand,p)
  for(let k=-1;k<=1;k+=2)rod(p,[k*.046,.31,-.65],[k*.22,.311,.492],.018,oak)
  rod(p,[0,.26,-.821],[j?.613:-.585,1.106,-.83],.011,linen)
}

// Low-tide beach. Broad steps, stitched parasols, slatted loungers and tide lines.
function tideLine(u){return 22.04+.63*Math.cos((u+1)*.51)+.26*Math.sin(u*1.51)}
for(let i=0;i<140;i++){
  const u=-22+(i+.5)*.2,v=tideLine(u)
  box(u,-.245,(18.43+v)/2,.202,.802,v-18.43,0xffde9d)
  if(i%2===0)rock(u,.113,v,.22,.073,.117,0xeab976)
  for(let j=0;j<2;j++){
    const q=rand()*.047+.011
    rock(u,.158,v-rand()*1.795,q,q*.371,q*.718,j?0xfbaf74:linen)
  }
}
for(let j=0;j<10;j++){
  const v=18.67+j*.152
  box(-8,.833-j*.076,v,28,.153,.155,j%2?0xdfaf79:0xf3c58a)
  for(let i=-22;i<=6;i+=2)box(i,.911-j*.076,v,.017,.002,.151,0x996b4a)
}
for(const u of [-21.9,-18,-11,-6,1,5.88]){
  rod(land,[u,1.281,18.579],[u,.516,20.13],.029,oak)
  for(let j=0;j<=4;j++)cyl(u,1.044-j*.18,18.63+j*.36,.027,.028,.439,wood,8)
  barrier(u,19.37,.063,1.637)
}
function parasol(u,v,c){
  const p=group(u,.153,v)
  cyl(0,.623,0,.021,.025,1.242,wood,8,p)
  for(let i=0;i<16;i++){
    const t=i*pi/8,a=[.78*Math.cos(t),.998,.78*Math.sin(t)],b=[.78*Math.cos(t+pi/8),.998,.78*Math.sin(t+pi/8)]
    triangle([0,1.249,0],a,b,i%2?linen:c,p)
    triangle(a,b,[(a[0]+b[0])/2,.898,(a[2]+b[2])/2],i%2?linen:c,p)
    rod(p,[0,1.224,0],a,.008,wood)
  }
  sphere(p,0,1.258,0,.042,brass)
  for(const k of [-1,1]){
    const q=group(.408*k,0,0,0,p)
    for(let j=-2;j<=2;j++){
      box(j*.082,.134,.171,.082,.022,.612,j%2?linen:c,q)
      box(j*.082,.322,-.25,.082,.022,.46,j%2?linen:c,q).rotation.x=.997
    }
    for(const dx of [-.204,.204]){
      rod(q,[dx,.018,-.255],[dx,.151,.341],.018,oak)
      rod(q,[dx,.018,.41],[dx,.151,-.147],.018,oak)
      rod(q,[dx,.119,-.12],[dx,.521,-.375],.022,wood)
    }
  }
  barrier(u,v,1.32,.91)
}
for(const [u,v,c] of [[-19.39,20.751,jade],[-16.97,20.968,red],[-12.664,20.786,brass],[-8.39,20.77,teal],[-4.21,20.86,red],[2.277,20.81,jade],[4.439,20.82,brass]])parasol(u,v,c)
for(const u of [-22.43,6.373]){
  for(let j=0;j<19;j++)if(u>0||Math.abs(10.8+j*.614-16.21)>1.24)rock(u+rand()*.41-.2,.163,10.8+j*.614,.536+rand()*.24,.365+rand()*.627,.58,0xb59172)
}
for(let i=0;i<24;i++){
  const u=-20.9+rand()*25,v=tideLine(u)-.279
  for(let j=0;j<5;j++)box(u+Math.sin(j*pi*.4)*.053,.172,v+Math.cos(j*pi*.4)*.053,.038,.019,.119,i%2?0xff734d:0xffad31).rotation.y=j*pi*.4
}
// Small things at eye level throughout both districts.
for(const r of rooms){
  const {x,y,z,a,f,door}=r
  const p=group(x,y,z)
  for(const t of [-1,1]){
    rod(p,[0,1.38+.43*a,f+.166],[t*(a+.136),1.365,f+.166],.034,walnut)
    for(let i=0;i<7;i++)box(t*(a-.084),.108+i*.19,f+.046,.166,.165,.05,i%2?0xe8bb86:linen,p)
    // Small brass mounting brackets under flower boxes.
    rod(p,[a/2+t*(a-.54)*.42,.203,f+.199],[a/2+t*(a-.54)*.42,.083,f+.042],.019,iron)
  }
  add(new T.TorusGeometry(.129,.023,6,28),walnut,0,1.609,f+.025,p)
  cyl(0,1.61,f+.01,.122,.122,.029,lamps,24,p).rotation.x=pi/2
  box(0,1.61,f+.042,.02,.253,.028,walnut,p);box(0,1.61,f+.042,.253,.02,.028,walnut,p)
  for(let j=0;j<5;j++)box(-.47,.034,f+.08+j*.048,.575,.006,.009,linen,p)
  for(let j=0;j<4;j++){
    const v=-f+.293+j*(f*2-.586)/3
    box(-a+.086,.794,v,.042,.441,.354,walnut,p)
    box(-a+.11,.794,v,.018,.39,.304,linen,p)
    box(-a+.124,.794,v,.019,.344,.251,[0x287981,0xeba358,0xcc6954,0x659769][j],p)
    rock(-a+.14,.86,v-.036,.012,.07,.071,linen,p)
    for(let k=0;k<4;k++)box(-a+.148,.669+k*.022,v,.011,.012,.196-k*.038,ink,p)
  }
}
for(const u of [-21,-18.35,-12.53,-10.09,-7.88]){
  const p=group(u,.92,4.42)
  for(let j=0;j<4;j++)box(0,.176,j*.056,1,.037,.049,oak,p)
  for(let j=0;j<3;j++)box(0,.259+j*.067,.204,1,.058,.028,wood,p)
  for(const t of [-1,1]){
    box(.372*t,.099,.085,.041,.18,.196,iron,p)
    box(.372*t,.29,.218,.036,.261,.034,iron,p)
  }
}
for(const [u,X] of [[-21.6,-18.15],[-17.86,-15.82],[-13.462,-10.245]]){
  for(const a of [u,X]){
    cyl(a,1.669,4.398,.019,.025,1.542,iron,8)
    chainLight(a,2.458,a,4.396,2.421,7,false)
  }
  chainLight(u,4.396,X,4.396,2.421,11)
}
for(const u of [-20.39,-16.82,-12.328,-8.81,-4.27,-.835,3.92]){
  for(const v of [17.53,17.78]){
    const x=u+(v>17.7?.262:0)
    bouquet(land,x,.92,v,.176,terracotta,2)
    barrier(x,v,.31,.31)
  }
}


// The breakwater is offset from the island. Fishing tackle, a coiled line and a lookout.
for(let j=0;j<30;j++){
  const u=-22.07-j*.156
  box(u,.853,16.21,.15,.131,j<18?1.464:2.82,j%3?0xa2643a:0xc08045)
  for(const sign of [-1,1]){
    const edge=16.21+sign*(j<18?.654:1.324)
    if(j%4===1){
      cyl(u,.664,edge,.076,.085,1.291,wood,9)
      for(let i=0;i<3;i++)cyl(u,1.179+i*.036,edge,.083,.083,.023,sand,10)
    }
    cyl(u,.921,edge,.014,.014,.007,iron,6)
  }
}
for(const sign of [-1,1])box(-24.32,.682,16.21+sign*.53,4.764,.238,.137,walnut)
for(let i=0;i<2;i++){
  const z=15.284+i*1.828
  barrel(-25.16,.92,z)
  barrier(-25.16,z,.361,.361)
  for(let j=0;j<5;j++)ring(land,-25.68,.941,z,.091+j*.028,.013,linen,20)
}
for(let j=0;j<2;j++){
  const u=-26.248+j*.4,z=15.339
  rod(land,[u,.926,z],[u-.515,1.995,z-.963],.019,walnut)
  rod(land,[u-.515,1.995,z-.963],[u-.735,.046,z-1.322],.003,linen)
  rock(u-.735,.052,z-1.322,.057,.082,.057,red)
  barrier(u,z,.145,.143)
}
quayLamp(-26.53,17.44)
box(-26.108,1.017,17.153,.534,.224,.341,jade)
box(-26.108,1.139,17.153,.559,.061,.361,linen)
barrier(-26.108,17.153,.569,.367)
for(let j=0;j<13;j++){
  const u=-27.83+.89*Math.sin(j*.68),z=13.48+j*.67
  rock(u,.016,z,.57,.392+.62*rand(),.626,0x93785b)
  if(j%3===0)rock(u,.558,z,.382,.228,.336,0x70863c)
}
// Seaside palms. Each frond has a curved spine and paired folded leaflets.
function palm(x,z,s){
  const p=group(x,.905,z,rand()*pi)
  p.scale.setScalar(s)
  const spine=t=>[.278*t*t,2.31*t,.064*t]
  for(let k=0;k<13;k++)rod(p,spine(k/13),spine((k+1)/13),.109-k*.003,k%2?0x96603d:0xa96e43)
  for(let i=0;i<12;i++){
    const q=group(.278,2.305,.064,i*2.403,p)
    const rise=.55+i*.054,span=1.34-i*.037
    const mid=t=>[0,t*(rise*1.94-t*1.64),span*t]
    for(let k=0;k<10;k++){
      const t=k*.1,m=mid(t),n=mid(t+.1)
      const c=[0x267052,0x50933f,0x78a638,0x97bc44][Math.floor(i/4)+k%2]
      rod(q,m,n,.012,0x608335)
      for(const side of [-1,1]){
        const w=.048+.24*Math.sin(t*pi)
        const tip=[side*w,n[1]-.119,n[2]+.134]
        triangle(m,n,tip,c,q)
        triangle(m,tip,[side*w*.928,m[1]-.141,m[2]+.146],c,q)
      }
    }
    if(i<5)rock(Math.cos(i*2.1)*.107,-.079,.117,.092,.113,.083,0xb67735,q)
  }
  barrier(x,z,.424,.401)
}
for(const [x,z,s] of [[-21.59,18.17,.969],[-20.9,17.7,1.2],[-14.375,17.97,.86],[-9.872,17.44,1.167],[-5.61,17.93,.928],[3.48,17.89,1.081],[5.398,17.442,1.37]])palm(x,z,s)
// Brass clock and open cupola on the mail sorting house.
{
  const p=group(-18.41,2.847,13.539)
  box(0,.761,0,1.107,1.559,1.092,0xf1b26d,p)
  for(let j=0;j<4;j++){
    const q=group(0,0,0,j*pi/2,p)
    for(let k=0;k<5;k++)box(.506,.423+k*.185,.546,.147,.169,.049,linen,q)
    for(const [z,r,c] of [[.551,.398,teal],[.577,.355,brass],[.598,.323,linen]])
      cyl(0,.977,z,r,r,.048,c,28,q).rotation.x=pi/2
    for(let k=0;k<12;k++){
      const a=k*pi/6
      box(.278*Math.sin(a),.977+.278*Math.cos(a),.626,.023,.062,.015,walnut,q).rotation.z=-a
    }
    rod(q,[0,.977,.638],[.154,1.077,.638],.022,iron)
    rod(q,[0,.977,.649],[-.164,1.156,.649],.016,iron)
    rock(0,.977,.659,.037,.037,.027,brass,q)
    for(const y of [.51,1.46])box(0,y,.568,1.281,.072,.107,white,q)
    box(.411,1.785,.411,.094,.587,.094,walnut,q)
  }
  box(0,1.529,0,1.282,.1,1.266,teal,p)
  cyl(0,1.816,0,.104,.227,.289,brass,12,p)
  cyl(0,1.656,0,.241,.251,.041,brass,12,p)
  box(0,2.044,0,1.22,.106,1.22,walnut,p)
  cyl(0,2.418,0,.067,.917,.692,teal,4,p).rotation.y=.7854
  cyl(0,2.874,0,.019,.041,.344,brass,8,p)
  sphere(p,0,3.067,0,.077,brass)
  triangle([0,3.027,0],[0,2.823,0],[.47,2.948,.063],red,p)
}
// Richer coastal strip: layered stone edges, driftwood, shells and coastal tufts.
for(let i=0;i<80;i++){
  const u=rand()*27.67-21.94
  const v=20.178+rand()*.174
  for(let j=0;j<6;j++){
    const h=.081+rand()*.141
    triangle([u-.029,.156,v],[u+.028,.156,v],[u+rand()*.24-.12,.156+h,v+rand()*.163],j%2?0x92a445:0xc2b748,land)
  }
  rock(u-.084,.172,v,.072,.036,.056,0xe1af77)
}
for(let j=0;j<4;j++){
  const u=-.01+j*.224,v=21.58
  cyl(u,.29,v,.084,.113,.255,0xe4ac62,9)
  for(let k=0;k<6;k++)box(u+.063*Math.cos(k*1.047),.439,v+.063*Math.sin(k*1.047),.043,.055,.044,0xe0af67)
}
barrier(.301,21.58,.902,.244)
// Stained glass and a vine canopy frame the florist's gable.
for(let j=0;j<13;j++){
  const u=-11.786+(j-6)*.132
  const roofline=3.087-Math.abs(j-6)*.056
  box(u,roofline,15.094,.115,.083,.025,j%3===1?0xd5ad56:jade)
}
for(const x of [-13.39,-10.24]){
  box(x,1.59,15.409,.063,1.374,.064,green)
  barrier(x,15.409,.067,.067)
}
for(let j=0;j<16;j++){
  const x=-13.39+j*.21
  box(x,2.295,15.32,.049,.074,.713,wood)
  for(let k=0;k<4;k++){
    const t=x+.11*rand(),v=15.166+.43*rand()
    rock(t,2.36,v,.164,.134,.139,k%2?green:0x6c943c)
    if(j<3||j>8||v<15.25){
      for(let m=0;m<3;m++)rock(t,2.321-m*.082,v,.077-m*.012,.088,.082,m%2?0xba78c5:0xe7b3ef)
    }
  }
}
box(-11.797,2.277,15.485,3.366,.081,.054,walnut)

// Slatted shutters, fanlights and ceramic address tiles along the side lanes.
for(const {a,x,y,z,f,kind} of rooms){
  if(kind!=='post'&&kind!=='flora')continue
  for(const sign of [-1,1]){
    const p=group(x+sign*a,y,z,sign*pi/2)
    const color=kind==='post'?mail:teal
    box(0,.092,.048,2*f,.174,.045,0xc49870,p)
    box(0,1.202,.048,2*f,.065,.059,walnut,p)
    for(const u of [-.688,.688]){
      box(u,.723,.051,.724,.744,.055,oak,p)
      box(u,.723,.083,.61,.65,.021,lamps,p)
      for(let j=-1;j<=1;j++){
        box(u+j*.147,.72,.106,.018,.668,.026,linen,p)
        box(u,.72+j*.158,.106,.618,.027,.026,linen,p)
      }
      for(const t of [-1,1]){
        const w=u+.463*t
        box(w,.719,.063,.213,.732,.061,color,p)
        for(let j=0;j<10;j++)box(w,.423+j*.065,.098,.173,.036,.027,color,p).rotation.x=.32
        for(let j of [.43,1.01])box(w,j,.107,.187,.027,.029,brass,p)
      }
      box(u,.342,.134,.88,.084,.219,white,p)
      flowers(p,u,.438,.144,.688)
      barrier(x+sign*(a+.124),z-u*sign,.222,.88)
    }
    for(let t=-1;t<=1;t++){
      box(0,.742+t*.153,.078,.135,.135,.044,linen,p)
      box(0,.742+t*.153,.104,.076,.076,.016,jade,p).rotation.z=.7854
    }
  }
}

// Keep static draw calls local to a neighbourhood. Group opaque colours in
// vertex buffers so an interior view need not submit the entire coastline.
land.updateMatrixWorld(true)
const batches=new Map(),vtx=new T.Vector3()
const stone=new T.MeshStandardMaterial({vertexColors:true,flatShading:true})
land.traverse(o=>{
  if(!o.isMesh)return
  const geo=o.geometry,attr=geo.attributes.position,idx=geo.index
  const mat=o.material.isMeshStandardMaterial?stone:o.material
  const key=mat.id+'|'+Math.floor(o.matrixWorld.elements[12]/7)+'|'+Math.floor(o.matrixWorld.elements[14]/7)
  if(!batches.has(key))batches.set(key,{mat,parts:[],n:0})
  const b=batches.get(key)
  b.parts.push(o);b.n+=idx?idx.count:attr.count
})
scene.remove(land)
for(const {mat,parts,n} of batches.values()){
  const g=new T.BufferGeometry(),pos=new Float32Array(n*3)
  const rgb=mat===stone?new Uint8Array(n*3):null
  let i=0
  for(const o of parts){
    const {index,attributes}=o.geometry,attr=attributes.position
    const count=index?index.count:attr.count,c=o.material.color,mirrored=o.matrixWorld.determinant()<0
    for(let j=0;j<count;j++,i+=3){
      const k=mirrored&&j%3?j+(j%3===1?1:-1):j
      vtx.fromBufferAttribute(attr,index?index.getX(k):k).applyMatrix4(o.matrixWorld).toArray(pos,i)
      if(rgb){
        rgb[i]=Math.round(c.r*255);rgb[i+1]=Math.round(c.g*255);rgb[i+2]=Math.round(c.b*255)
      }
    }
  }
  g.setAttribute('position',new T.BufferAttribute(pos,3))
  if(rgb)g.setAttribute('color',new T.BufferAttribute(rgb,3,true))
  g.computeVertexNormals();g.computeBoundingSphere()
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
const boats=[boat(3.25,5.56,.92,-.34),boat(-5.8,5.72,.68,.19),boat(-16.8,7.2,.55,-.4),boat(-10.6,8.15,.56,.18),boat(-21.5,8.59,.73,.5),boat(8.72,16.34,.81,-.62),boat(-6.78,24.17,.69,.33),boat(-24.465,13.416,.76,-.57),boat(-16,23.7,.56,-.41)]
const birds=[]
for(let j=0;j<5;j++){
  const g=group(0,0,0,0,scene)
  for(const sign of [-1,1])triangle([0,0,.07],[sign*.43,.17,.05],[0,0,-.1],0xfffaf2,g)
  birds.push(g)
}
const sea=new T.Mesh(new T.PlaneGeometry(1280,1280),new T.ShaderMaterial({
 uniforms:{t:{value:0},night:{value:0}},
 vertexShader:`varying vec2 p;
 void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec2 p;uniform float t,night;
 float hash(vec2 q){return fract(sin(dot(q,vec2(41.3,173.91)))*5831.55);}
 float sdIsland(vec2 p){
  vec2 q=p-vec2(21.6,7.1);float a=atan(q.y,q.x),r=length(q);
  float edge=10.1+1.06*sin(3.*a+.42)+.52*cos(5.*a-.7)+.27*sin(9.*a);
  return r-edge;
 }
 void main(){
 vec2 v=p-vec2(-1.5,1.);float d=min(length(v*vec2(.75,1.))-4.83,length(p-vec2(6.35,1.35))-2.1);
 vec2 m=vec2(p.x,-p.y);
 vec2 old=abs(m-vec2(-14.5,-2.))-vec2(7.8,7.42);
 vec2 quayA=abs(m-vec2(-15.55,14.55))-vec2(6.55,4.05);
 vec2 quayB=abs(m-vec2(-.18,14.55))-vec2(6.12,4.05);
 float tide=22.04+.63*cos((m.x+1.)*.51)+.26*sin(m.x*1.51);
 float surf=max(max(abs(m.x+8.)-14.,m.y-tide),18.58-m.y);d=min(d,sdIsland(m));
 d=min(d,min(min(max(old.x,old.y),surf),min(max(quayA.x,quayA.y),max(quayB.x,quayB.y))));
 float noise=.05*sin(m.x*7.+m.y*4.+t)+.038*sin(m.x*13.-m.y*7.-1.7*t);
 d+=noise;
 float f=smoothstep(2.,24.,d);
 vec3 col=mix(vec3(.085,.526,.654),vec3(.67,.89,.88),f);
 col=mix(col,vec3(.28,.817,.78),.89*(1.-smoothstep(0.,2.35,d)));
 float foam=d-.206-.097*sin(t*1.76+noise*9.);
 col=mix(col,vec3(.86,1.,.95),.71*(1.-smoothstep(.007,.069,abs(foam))));
 col+=vec3(.11,.08,.071)*(1.-smoothstep(.0,.035,abs(foam-.28+noise*.53)));
 col*=.76+.24*smoothstep(-.01,.192,d);
 vec2 st=vec2(p.x*1.25+.38*sin(p.y*4.+t),p.y*5.+.23*sin(p.x*2.+t));
 float h=hash(floor(st));vec2 q=fract(st)-.5;
 float glint=step(.855,h)*max(0.,sin(t*1.45+h*162.))*step(abs(q.x),.29)*step(abs(q.y),.09);
 col=mix(col,mix(vec3(.035,.16,.24),vec3(.18,.43,.51),f),night*.95);
 col+=glint*mix(.34,.19,night);
 col+=night*vec3(.45,.27,.09)*exp(-abs(p.x-6.35)*2.-abs(p.y+.4)*.42)*(.7+.3*sin(p.y*24.+t));
 col+=night*vec3(.47,.25,.08)*exp(-abs(m.x-2.8)*1.8-abs(m.y-10.46)*.66)*(.73+.37*sin(p.y*29.+t));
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
let yaw=.268,pitch=.694,zoom=.38,center=new T.Vector3(4.0,1.08,7.7),time=0,dirty=true
function aim(){
  const w=canvas.clientWidth,h=canvas.clientHeight,a=w/h
  const b=Math.max(8.2,(zoom<=.6?10.75:12.8)/a)/zoom
  Object.assign(camera,{left:-a*b,right:a*b,top:b,bottom:-b,far:150+b*3})
  camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(48+b*1.3).add(center)
  camera.lookAt(center);camera.updateProjectionMatrix();dirty=true
}
function resize(){
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75))
  renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);aim()
}
window.addEventListener('resize',resize);resize()
let startPoint='pier'
function view(x,y,z,angle,elev,magnify,caption,entry='pier'){
  startPoint=entry
  $('walk').textContent=startPoint==='bay'?'走进南湾':'进入小镇'
  document.body.classList.toggle("close",magnify>.63);center.set(x,y,z);yaw=angle;pitch=elev;zoom=magnify
  $('caption').textContent=caption;aim()
}
$('home').onclick=()=>view(4.0,1.08,7.7,.268,.694,.38,'海岬、老港与云帆新街，沿着湾岸连成一座小镇。')
$('bay').onclick=()=>view(-6.92,1.13,15.94,-.13,.57,.824,'星盘在东，花市在西，两道桥下潮水相通。','bay')
$('port').onclick=()=>view(-.8,1.4,3.27,-.36,.34,1.87,'沿着木栈桥，走到红白遮阳篷下。')
$('tower').onclick=()=>view(6,3,-1,1.02,.29,1.88,'过了木桥，便是岬角的守灯人。')
$('islandView').onclick=()=>view(21.6,4.1,7.2,.18,.52,.75,'穿过云帆长桥，新街、花园与海玻璃亭在潮声里相连。','island')
$('gardenView').onclick=()=>view(21.6,2.1,17.4,.31,.47,1.24,'坐在潮汐花园的石池旁，看南湾的灯慢慢亮起。','garden')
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
 vec2 grid=vec2(atan(n.z,n.x),asin(n.y))*75.;
 float star=fract(sin(dot(floor(grid),vec2(127.1,311.7)))*41372.51);
 col+=vec3(.93,.96,1.)*night*smoothstep(.06,.33,n.y)*step(.932,star)*(1.-smoothstep(.004,.117,length(fract(grid)-.5)));
 col+=night*(1.-smoothstep(.046,.05,s))*vec3(.86,.86,.74);
 gl_FragColor=vec4(col,1.);}`
}))
const beyond=new T.Group()
scene.add(dome,beyond)
dome.visible=beyond.visible=false
for(let k=0;k<32;k++){
  const a=k*pi/16
  const m=rock(-8+Math.cos(a)*54,-1,Math.sin(a)*54,8+rand()*4,Math.sin(a)>.15?2+rand()*3:5+rand()*10,8,0x568d89,beyond)
  m.castShadow=false
}
const warmLamp=new T.PointLight(0xffba6b,0,3.6,1.7)
scene.add(warmLamp)
const chart=$('map')
chart.onclick=()=>chart.setAttribute('aria-expanded',String(chart.classList.toggle('open')))
chart.onkeydown=e=>{
  if(e.key==='Enter'||e.key===' '){e.preventDefault();chart.onclick()}
}
const keys=new Set(),stick=$('stick'),dot=$('dot')
let walk=false,x,z,angle,tilt,joyX=0,joyY=0,stickID=null,pace=0
const destinations={pier:[-1.1,5.921,0],street:[-7.2,3.52,pi/2],stairs:[-14.5,3.59,0],bay:[-1.1,9.73,pi],stars:[ox,17.288,0],canal:[-7.66,16.21,0],market:[-5.67,13.84,-pi/2],fish:[-23.35,16.21,pi/2],beach:[-.82,21.041,1.741],island:[17,6.8,-1.32],garden:[21.6,17.2,0],pavilion:[21.6,5.42,0]}
for(const r of rooms){
  destinations[r.kind]=[r.door,r.z+r.f+1.26,0]
  const opt=document.createElement('option')
  opt.value=r.kind;opt.textContent=r.name+'门前';$('travel').append(opt)
  const marker=document.createElementNS('http://www.w3.org/2000/svg','rect')
  for(const [k,v] of Object.entries({x:r.x-r.a,y:r.z-r.f,width:2*r.a,height:2*r.f}))marker.setAttribute(k,v)
  $('buildings').append(marker)
}
function ground(u,v){
  if(walls.some(w=>u>w[0]&&u<w[1]&&v>w[2]&&v<w[3])||roundWalls.some(([x,z,r])=>(u-x)**2+(v-z)**2<r*r))return null
  for(const r of rooms)if(Math.abs(u-r.x)<r.a-.09&&v>=r.z-r.f+.09&&v<=r.z+r.f+.23)return r.y+.022
  if(u>=causeway.west&&u<=causeway.east&&Math.abs(v-causeway.z)<causeway.width/2-.17)return bridgeTop(u)
  if(islandContains(u,v))return paved(u,v)?pavingHeight:islandFloor
  if(u>=-26.531&&u<-21.87&&Math.abs(v-16.21)<(u<-24.991?1.18:.543))return .92
  for(const [bx,start,end,rise] of bridges){
    if(Math.abs(u-bx)<.571&&v>=start&&v<=end)return arcHeight((v-start)/(end-start),rise)
  }
  if(Math.abs(u+14.5)<.571&&v>=4.19&&v<=5.35)return .922
  if(v>=10.463&&v<=18.6&&quays.some(([l,r])=>u>l+.127&&u<r-.127))return .92
  if(crossings.some(c=>Math.abs(v-c)<.571)&&u>=-9.17&&u<=-6.13)
    return arcHeight(T.MathUtils.clamp((u+9)/2.7,0,1),.239)
  if(u> -21.81&&u<5.795&&v>=18.595&&v<=tideLine(u)-.135)
    return Math.max(.158,.92-(v-18.6)*.5)
  if(Math.abs(u+1.1)<.52&&v>3.72&&v<6.502&&!(u< -1.24&&v>5.54&&v<6.1))return .92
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
  const atlas=Math.hypot(x-ox,z-oz)<1.984
  const south=z>10.45
  const island=x>10.8&&x<32.2&&z>-7.8&&z<21.8
  const place=room?.name||(island?(z>16.2?'潮汐花园':z>11.2?'云帆住宅街':z>7.5?'海玻璃工坊街':x>25?'星砂巷':'云帆新街'):x< -22.1?'晚潮钓台':atlas?'南湾观星馆':z>18.604?'拾贝沙滩':south?(
    x< -9?'花房街':x< -6.3?'双拱水巷':x< -.8?'柠檬市集':'星盘广场'
  ):z>6.52||(z>5.3&&x< -10)?(x< -10?'西岸灯桥':'南湾栈桥'):x< -6.805?(z< -4.2?'风车山庄':z< -.6?'石阶小径':z<2.51?'山脚巷':'西岸 · 海樱街'):z>4?'木栈桥':z<2.85?'钟楼石阶':'旧港')
  if($('place').textContent!==place){
    $('place').textContent=place
    $('tip').textContent=room?'转身沿原门出去':atlas?'抬头看穹顶，绕着星盘走一圈':island?(z>16.2?'花园长椅与喷泉就在前面':z>11.2?'沿灯带走向海玻璃亭':z>7.5?'三间新店沿街排开':'穿过云帆长桥即可返回南湾'):south?(x< -22.1?'沿木桥返回花房街':z>18.6?'沿石阶返回南湾':x< -6.3?'蓝垫可进屋 · 向西走到钓台':'穿过集市去看星盘 · 向南到沙滩'):z>6.52?'南湾连接老港 · 循灯过桥':x> -6.8?'上岸左转去书屋 · 转身过桥去南湾':'蓝垫可进屋 · 沿灯桥可到花房街'
  }
  $('arrow').setAttribute('transform','translate('+x+' '+z+') rotate('+(-angle*180/pi)+')')
  eye.aspect=canvas.clientWidth/canvas.clientHeight;eye.fov=eye.aspect<1?81:71;eye.updateProjectionMatrix()
  eye.position.set(x,ground(x,z)+.567+(paused?0:.006*Math.sin(pace)),z)
  eye.rotation.set(tilt,angle,0,'YXZ')
  dome.position.copy(eye.position);dome.material.uniforms.night.value=+dark
  fog.color.setHex(dark?0x354266:0xffefd9);scene.fog=fog
  warmLamp.intensity=atlas?(dark?1.83:.96):room?(dark?1.78:1.02):0
  if(atlas)warmLamp.position.set(ox,2.32,oz)
  if(room)warmLamp.position.set(room.x,.965+room.y,room.z+.146)
}
function release(){keys.clear();joyX=joyY=0;stickID=null;dot.style.transform=''}
function arrive(name){
  if(!Object.hasOwn(destinations,name))return
  chart.classList.remove('open');chart.setAttribute('aria-expanded','false')
  release();pointers.clear();walk=true;document.body.classList.add('walk')
  ;[x,z,angle]=destinations[name];tilt=name==='stars'?.213:name==='market'?-.126:name==='beach'?-.149:-.026;pace=0
  dome.visible=beyond.visible=true
  $('travel').value='';$('walk').textContent='退出步行'
  canvas.focus({preventScroll:true});position();dirty=true
}
function exit(){
  walk=false;release();pointers.clear();document.body.classList.remove('walk')
  scene.fog=null;warmLamp.intensity=0;dome.visible=beyond.visible=false
  $('walk').textContent='进入小镇';$('home').click()
}
$('walk').onclick=()=>walk?exit():arrive(startPoint)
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
  orrery.rotation.y=time*.36;mill.rotation.z=-time*.31;renderer.render(scene,walk?eye:camera);$('hint').hidden=true
}
requestAnimationFrame(render)
