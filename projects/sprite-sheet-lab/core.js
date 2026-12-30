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
  return {w,h,x,y,c,r,boxes:Array.from({length:n},(_,i)=>[m+i%c*(x+g),m+Math.floor(i/c)*(y+g)])}
}
if(typeof module!=='undefined') module.exports={layout,size}
