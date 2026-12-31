// Clockwise ports, starting at north. Each chart lists a witness route.
const charts = [
  ['初潮',3,'345',[],[0,1,2,6,7,8]],
  ['月牙湾',3,'3678541',[7],[0]],
  ['双星礁',4,'012659ab',[2,9],[7,12,14]],
  ['逆风岬',4,'c895401267ba',[4,2,11],[13]],
  ['雾中岛',5,'afklmhgb61238dijo',[20,11,3,18],[0,9,12,23]],
  ['长夜归航',5,'klgfabc7612349ejihmn',[15,12,1,14,22],[5]]
]
const bits=[1,2,4,8]
const rotate=m=>((m<<1)&15)|(m>>3)
function chart(index){
  if(!Number.isInteger(index)||!charts[index]) throw RangeError()
  const [name,n,path,stars,rocks]=charts[index]
  const route=Array.from(path,c=>parseInt(c,36))
  const start=route[0], end=route.at(-1)
  const fixed=i=>i===start||i===end||rocks.includes(i)
  const step=(i,d)=>[i-n,i%n===n-1?-1:i+1,i+n,i%n?i-1:-1][d]
  const target=Array(n*n).fill(0)
  route.slice(1).forEach((b,k)=>{
    const a=route[k],d=bits.findIndex((_,j)=>step(a,j)===b)
    if(d<0||b>=target.length||rocks.includes(b)) throw Error(name)
    target[a]|=bits[d]
    target[b]|=bits[(d+2)%4]
  })
  const cells=target.map((m,i)=>{
    if(fixed(i)) return m
    let v=m||(i%3?3:5)
    for(let j=0;j<(i*7+index*3+1)%4;j++) v=rotate(v)
    return index===0?5:v
  })
  function trace(){
    const lit=new Set()
    let i=start
    while(i>=0&&!lit.has(i)){
      lit.add(i)
      const d=bits.findIndex((bit,j)=>{
        const b=step(i,j)
        return (cells[i]&bit)&&!lit.has(b)&&(cells[b]&bits[(j+2)%4])
      })
      i=d<0?-1:step(i,d)
    }
    const count=stars.filter(s=>lit.has(s)).length
    return {lit,count,won:lit.has(end)&&count===stars.length}
  }
  const history=[]
  function undo(){
    if(!history.length) return false
    const i=history.pop()
    cells[i]=rotate(rotate(rotate(cells[i])))
    return true
  }
  function turn(i){
    if(!Number.isInteger(i)||i<0||i>=cells.length||fixed(i)||trace().won) return false
    history.push(i)
    cells[i]=rotate(cells[i])
    return true
  }
  const hint=()=>route.find(i=>cells[i]!==target[i])
  return {name,n,start,end,stars,cells,trace,turn,hint,fixed,undo,get moves(){return history.length}}
}
const progress=s=>/^[0-6]$/.test(s)&&typeof s==='string'?Number(s):0
function readBest(value){
  if(typeof value!=='string'||!/^[1-9]\d*$/.test(value))return null
  const n=Number(value)
  return Number.isSafeInteger(n)?n:null
}
function personalBest(previous,game){
  return game.trace().won ? Math.min(previous??Infinity,game.moves) : previous
}
if(typeof module!=='undefined') module.exports={chart,progress,charts,readBest,personalBest}
