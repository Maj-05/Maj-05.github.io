// Count covered subpixels on an 8×8 grid. Only sample the narrow boundary.
export function coverage(width,height){
  const radius=Math.min(width,height)/2
  const mask=new Uint8Array(width*height)
  for(let y=0;y<height;y++){
    const dy=Math.abs(y+.5-height/2)
    for(let x=0;x<width;x++){
      const dx=Math.abs(x+.5-width/2)
      const distance=Math.sqrt(dx*dx+dy*dy)
      if(distance>=radius+Math.SQRT1_2) continue
      const i=y*width+x
      if(distance<=radius-Math.SQRT1_2){
        mask[i]=64
        continue
      }
      for(let a=-7;a<=7;a+=2){
        for(let b=-7;b<=7;b+=2){
          if((dx+a/16)**2+(dy+b/16)**2<=radius**2) mask[i]++
        }
      }
    }
  }
  return mask
}

export function maskedPixels(data,mask){
  const result=new Uint8ClampedArray(data)
  for(let i=0;i<mask.length;i++){
    const p=4*i
    const alpha=Math.round(data[p+3]*mask[i]/64)
    if(!alpha) result[p]=result[p+1]=result[p+2]=0
    result[p+3]=alpha
  }
  return result
}
