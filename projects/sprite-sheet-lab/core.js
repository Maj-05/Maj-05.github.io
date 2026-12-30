function check(ok,msg){if(!ok) throw Error(msg)}
function size(w,h){
  check(w>0 && h>0 && Math.max(w,h)<=4096 && w*h<=8000000,'图片或图集超出尺寸限制')
}
function layout(split,w,h,n,c,x,y,m,g,k){
  const span=(count,cell)=>count*(cell+g)-g+2*m
  let r
  if(split){
    c=(w-2*m+g)/(x+g)
    r=(h-2*m+g)/(y+g)
    check([c,r].every(v=>Number.isInteger(v)&&v>0),'格宽、格高、边距与间隙必须刚好铺满图集')
    n=c*r
    check(n<=256 && k<=n,'最多 256 格，当前共 '+n+' 格，请检查格号')
  }else{
    x=w;y=h;r=Math.ceil(n/c)
    w=span(c,x);h=span(r,y)
  }
  size(w,h)
  return {w,h,x,y,c,r,margin:m,gap:g,boxes:Array.from({length:n},(_,i)=>[m+i%c*(x+g),m+Math.floor(i/c)*(y+g)])}
}
if(typeof module!=='undefined') module.exports={layout,size}

function frameMap(grid,atlas,names){
  const {w,h,x,y,c,r,margin,gap,boxes}=grid
  check(names.length>0 && names.length<=boxes.length,'有效帧数超出当前格数')
  const frames=names.map((name,i)=>{
    const [left,top]=boxes[i]
    check(left>=0 && top>=0 && left+x<=w && top+y<=h,'帧坐标越界')
    return {name,index:i+1,row:Math.floor(i/c)+1,column:i%c+1,
      x:left,y:top,width:x,height:y,sourceSize:{width:x,height:y}}
  })
  return {version:1,atlas:{name:atlas,width:w,height:h},
    grid:{columns:c,rows:r,margin,gap},frameCount:frames.length,frames}
}
if(typeof module!=='undefined') module.exports.frameMap=frameMap

// Alpha bounds within a single cell. Keep a 1x1 placeholder for empty frames.
function alphaBounds(bytes,stride,start,width,height){
  let left=width,top=height,right=-1,bottom=-1
  for(let y=0;y<height;y++){
    for(let x=0;x<width;x++){
      if(bytes[start+y*stride+x*4+3]===0)continue
      left=Math.min(left,x)
      top=Math.min(top,y)
      right=Math.max(right,x)
      bottom=y
    }
  }
  if(right<0)return {x:0,y:0,width:1,height:1,empty:true}
  return {x:left,y:top,width:right-left+1,height:bottom-top+1,empty:false}
}
if(typeof module!=='undefined') module.exports.alphaBounds=alphaBounds
