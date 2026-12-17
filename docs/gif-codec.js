'use strict';
// Standalone GIF89a writer. Only the frame being encoded and its histogram
// are kept uncompressed, so even a long turn does not retain a stack of canvases.
const GifCodec=(()=>{
 const key=(r,g,b)=>(r>>3)<<10|(g>>3)<<5|(b>>3);
 function quantizer(){
  const count=new Uint32Array(32768),r=new Float64Array(32768),g=new Float64Array(32768),b=new Float64Array(32768);
  const bins=new Uint16Array(32768),index=new Uint8Array(32768),prior=new Uint8Array(32768);
  const hist=new Float64Array(32),red=hist.slice(),green=hist.slice(),blue=hist.slice();
  let used=0,previous=null;
  // Pick the channel with the most variance. Prefer luminance detail, and
  // weight by actual coverage instead of giving each occupied bin one vote.
  function box(start,end){
   let n=0,x=0,y=0,z=0,xx=0,yy=0,zz=0;
   for(let i=start;i<end;i++){
    const k=bins[i],w=count[k],a=r[k],c=g[k],d=b[k];
    n+=w;x+=a*w;y+=c*w;z+=d*w;xx+=a*a*w;yy+=c*c*w;zz+=d*d*w
   }
   const vr=2*(xx-x*x/n),vg=3*(yy-y*y/n),vb=2*(zz-z*z/n);
   return {start,end,n,x,y,z,shift:vg>=vr&&vg>=vb?5:vr>=vb?10:0,score:end-start>1?vr+vg+vb:0}
  }
  // Split at the threshold that minimizes the two child clusters' combined
  // squared error. A 32-bin scan avoids sorting pixels on every subdivision.
  function divide(q){
   const {start,end,n,x,y,z,shift}=q;
   hist.fill(0);red.fill(0);green.fill(0);blue.fill(0);
   for(let i=start;i<end;i++){
    const k=bins[i],at=(k>>shift)&31,w=count[k];
    hist[at]+=w;red[at]+=r[k]*w;green[at]+=g[k]*w;blue[at]+=b[k]*w
   }
   let a=0,c=0,d=0,m=0,cut=-1,best=-1;
   for(let i=0;i<31;i++){
    if(!hist[i])continue;
    m+=hist[i];if(m===n)break;
    a+=red[i];c+=green[i];d+=blue[i];
    const score=(2*a*a+3*c*c+2*d*d)/m+(2*(x-a)**2+3*(y-c)**2+2*(z-d)**2)/(n-m);
    if(score>best){best=score;cut=i}
   }
   let mid=start;
   for(let i=start;i<end;i++){
    const k=bins[i];
    if(((k>>shift)&31)<=cut){bins[i]=bins[mid];bins[mid++]=k}
   }
   return mid
  }
  function match(palette,map){
   // Sort the colors once by 2R+3G+2B. Cauchy-Schwarz bounds the difference
   // of those sums by sqrt(7*distance), so a lookup only needs to scan the
   // nearby portion of the palette to find the exact weighted nearest RGB.
   const n=palette.length/3;
   const sums=new Float64Array(n),order=Array.from({length:n},(_,i)=>3*i);
   sums[0]=-Infinity;
   for(let i=1;i<n;i++)sums[i]=2*palette[i*3]+3*palette[i*3+1]+2*palette[i*3+2];
   order.sort((a,b)=>sums[a/3]-sums[b/3]);
   const sorted=new Float64Array(n+1),lower=new Uint16Array(7*255+1);
   for(let i=0;i<n;i++)sorted[i]=sums[order[i]/3];
   sorted[n]=Infinity;
   for(let i=0,j=1;i<lower.length;i++){while(sorted[j]<i)j++;lower[i]=j}
   let error=0;
   for(let i=0;i<used;i++){
    const k=bins[i],x=r[k],y=g[k],z=b[k],sum=2*x+3*y+2*z;
    let min=1e6,offset=3,hi=lower[Math.ceil(sum)],lo=hi-1;
    for(;;){
     const left=sum-sorted[lo],right=sorted[hi]-sum;
     if(Math.min(left,right)**2>7*min)break;
     const j=order[left<right?lo--:hi++];
     const a=x-palette[j],c=y-palette[j+1],d=z-palette[j+2];
     const dist=2*a*a+3*c*c+2*d*d;
     if(dist<min||dist===min&&j<offset){min=dist;offset=j;if(!dist)break}
    }
    map[k]=offset/3;error+=count[k]*min
   }
   return error
  }
  return function quantize(rgba,out){
   // GIF transparency is binary. Reserve entry 0 on every frame, including
   // opaque ones, and keep flat illustrations with <=255 colors lossless.
   const colors=new Map();
   let palette=new Uint8Array(768),exact=true;
   for(let i=0,p=0;i<rgba.length;i+=4,p++){
    if(rgba[i+3]<128){out[p]=0;continue}
    const rgb=rgba[i]<<16|rgba[i+1]<<8|rgba[i+2];
    let j=colors.get(rgb);
    if(!j){
     if(colors.size===255){exact=false;break}
     j=colors.size+1;colors.set(rgb,j);
     palette[j*3]=rgba[i];palette[j*3+1]=rgba[i+1];palette[j*3+2]=rgba[i+2]
    }
    out[p]=j
   }
   if(exact)return palette.subarray(0,3*(colors.size+1));
   used=0;count.fill(0);r.fill(0);g.fill(0);b.fill(0);
   for(let i=0;i<rgba.length;i+=4){
    if(rgba[i+3]<128)continue;
    const k=key(rgba[i],rgba[i+1],rgba[i+2]);
    if(!count[k])bins[used++]=k;count[k]++;
    r[k]+=rgba[i];g[k]+=rgba[i+1];b[k]+=rgba[i+2]
   }
   for(let i=0;i<used;i++){
    const k=bins[i],n=count[k];r[k]/=n;g[k]/=n;b[k]/=n
   }
   const boxes=[box(0,used)];
   while(boxes.length<255&&boxes.length<used){
    let next=0;
    for(let i=1;i<boxes.length;i++)if(boxes[i].score>boxes[next].score)next=i;
    const q=boxes[next],mid=divide(q);
    if(mid===q.start||mid===q.end)break;
    boxes[next]=box(q.start,mid);boxes.push(box(mid,q.end))
   }
   palette=palette.subarray(0,(boxes.length+1)*3);
   for(let i=0;i<boxes.length;i++){
    const {n,x,y,z}=boxes[i],j=3*i+3;
    palette[j]=Math.round(x/n);palette[j+1]=Math.round(y/n);palette[j+2]=Math.round(z/n)
   }
   // Deterministic nearest-color lookup, with no frame-randomized dither.
   // Reuse the last palette while it still fits, to limit color shimmer on
   // the stationary parts of a slow pan. A newly visible face gets its own.
   const error=match(palette,index);
   let lookup=index;
   if(previous&&match(previous,prior)<=error*1.08){palette=previous;lookup=prior}
   previous=palette;
   for(let i=0,p=0;i<rgba.length;i+=4,p++)out[p]=rgba[i+3]<128?0:lookup[key(rgba[i],rgba[i+1],rgba[i+2])];
   return palette
  }
 }

 // GIF LZW codes are little-endian bit strings packed into 255-byte blocks.
 // The encoder creates a dictionary entry one code before the decoder can.
 function image(indices,palette,w,h,delay,dict){
  const bits=Math.max(1,Math.ceil(Math.log2(palette.length/3))),min=Math.max(2,bits);
  const clear=1<<min,end=clear+1;
  const bytes=new Uint8Array(indices.length*2+1024);
  bytes.set([0x21,0xf9,4,9,delay&255,delay>>8,0,0, // clear this frame before drawing the next
             0x2c,0,0,0,0,w&255,w>>8,h&255,h>>8,0x80|(bits-1)]);
  bytes.set(palette,18);
  let at=18+3*(1<<bits);bytes[at++]=min;
  let block=at++,pending=0,length=0,width=min+1,next=end+1;
  function push(v){
   if(at-block===256){bytes[block]=255;block=at++}
   bytes[at++]=v
  }
  function emit(code){
   pending|=code<<length;length+=width;
   while(length>=8){push(pending&255);pending>>>=8;length-=8}
  }
  dict.fill(0);emit(clear);
  let prefix=indices[0];
  for(let i=1;i<indices.length;i++){
   const suffix=indices[i],key=prefix<<8|suffix;
   let pos=Math.imul(key,0x9e3779b1)>>>19;
   while(dict[pos]&&(dict[pos]>>>12)!==key)pos=(pos+1)&8191;
   if(dict[pos]){prefix=dict[pos]&4095;continue}
   emit(prefix);
   if(next<4096){
    if(next===1<<width)width++;
    dict[pos]=(key<<12)|next++
   }else{
    emit(clear);dict.fill(0);width=min+1;next=end+1
   }
   prefix=suffix
  }
  emit(prefix);
  if(next===1<<width&&width<12)width++;
  emit(end);
  if(length)push(pending&255);
  bytes[block]=at-block-1;bytes[at++]=0;
  return bytes.slice(0,at)
 }

 function create(w,h){
  if(![w,h].every(n=>Number.isInteger(n)&&n>0&&n<=65535)||w*h>16777216)throw new RangeError('Invalid GIF dimensions');
  const table=new Uint32Array(8192),indices=new Uint8Array(w*h),quantize=quantizer();
  const chunks=[Uint8Array.of(
   71,73,70,56,57,97,w&255,w>>8,h&255,h>>8,0xf0,0,0,0,0,0,255,255,255,
   0x21,0xff,11,78,69,84,83,67,65,80,69,50,46,48,3,1,0,0,0 // NETSCAPE2.0, loop forever
  )];
  let result=null;
  function add(rgba,delayCentiseconds=6){
   if(result)throw new Error('GIF is already complete');
   if(!ArrayBuffer.isView(rgba)||rgba.BYTES_PER_ELEMENT!==1||rgba.length!==indices.length*4||!Number.isFinite(delayCentiseconds))throw new TypeError('Invalid GIF frame');
   const palette=quantize(rgba,indices);
   chunks.push(image(indices,palette,w,h,Math.max(1,Math.min(65535,Math.round(delayCentiseconds))),table))
  }
  function finish(){
   if(result)return result;
   if(chunks.length===1)throw new Error('GIF has no frames');
   chunks.push(Uint8Array.of(0x3b));
   result=new Blob(chunks,{type:'image/gif'});chunks.length=0;
   return result
  }
  return {add,finish}
 }
 return {create}
})();
