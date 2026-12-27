// Used by the picker and the publishing validator. Existing selections aren't rewritten.
export function videoMatches(name,path){
  if(name==='hoverVideoWebm')return /\.webm$/i.test(path);
  if(name==='hoverVideoMp4')return /\.mp4$/i.test(path);
  return name==='og_video' && /\.(mp4|webm)$/i.test(path);
}
