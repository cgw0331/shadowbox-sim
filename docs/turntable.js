'use strict';
// One full revolution, excluding the repeated endpoint. The selected pose
// supplies frame zero. GIF has only binary transparency, so composite soft
// shadows over a matte instead of dropping the shadows at a hard threshold.
const Turntable=(()=>{
 const count=96,delay=6,longSide=640;
 const yieldToUI=()=>new Promise(resolve=>setTimeout(resolve,0));
 function check(signal){
  if(signal?.aborted)throw new DOMException('Canceled','AbortError')
 }
 async function build(exhibit,onProgress=()=>{},signal){
  check(signal);
  const size=exhibit.size(),scale=longSide/Math.max(size.width,size.height);
  const w=Math.max(1,Math.round(size.width*scale)),h=Math.max(1,Math.round(size.height*scale));
  const encoder=GifCodec.create(w,h);
  const matte=surface(w,h),ctx=matte.getContext('2d',{willReadFrequently:true,alpha:false});
  ctx.fillStyle='#f6f2e8';
  try{
   onProgress(0);await yieldToUI();
   for(let i=0;i<count;i++){
    check(signal);
    const frame=exhibit.animateFrame(i/count,w,h);
    ctx.fillRect(0,0,w,h);ctx.drawImage(frame,0,0,w,h);
    frame.width=frame.height=1;
    encoder.add(ctx.getImageData(0,0,w,h).data,delay);
    onProgress((i+1)/count);
    if(i+1<count)await yieldToUI()
   }
   check(signal);
   return encoder.finish()
  }finally{matte.width=matte.height=1}
 }
 return Object.freeze({build})
})();
