export function setDefault(frames,ms){
  for(const frame of frames) if(!frame.custom) frame.ms=ms
}

export function setFrame(frame,ms,defaultMs){
  frame.custom=ms!==null
  frame.ms=ms??defaultMs
}
