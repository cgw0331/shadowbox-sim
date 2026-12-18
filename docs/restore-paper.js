'use strict';
// Cut coordinates refer to the print. A moved piece, even in an assembly,
// must never borrow the picture of the sheet currently visible beneath it.
const RestorePaper=(()=>{
 const prints=new WeakMap();
 const cuts=new Set(['trim','inside','outside','erasePart','restore']);
 const pressure=new Set(['raise','dent','smooth','edge','compress','unpress']);
 function stock(l){
  const frame=l.frame||l.fragment?.frame;
  if(l.external){
   const src=S.externals.get(l.external);
   if(!src)return null;
   if(!prints.has(src)){
    const tex=surface(src.w,src.h);
    tex.getContext('2d').drawImage(ExternalArt.image(src),0,0,src.w,src.h);
    prints.set(src,{x:src.x,y:src.y,tex})
   }
   return prints.get(src)
  }
  // A printed border is part of the original artwork. A separate wood or
  // gilt mat, on the other hand, has no printable material in its opening.
  if(frame&&frame.kind!=='border'){
   if(!prints.has(frame)){
    const d=MatFrame.pad(S.w,S.h,S.b,frame);
    prints.set(frame,{x:-d,y:-d,tex:MatFrame.make(S.art,S.w,S.h,S.b,frame)})
   }
   return prints.get(frame)
  }
  return S.base
 }
 function draw(c,points,r,tab){
  const [x,y]=points[0];
  c.beginPath();
  if(tab){
   const [u,v]=points[1],length=Math.hypot(u-x,v-y);
   if(length<1)return;
   const corner=Math.min(length/3,r*.32,9);
   c.translate(x,y);c.rotate(Math.atan2(v-y,u-x));
   c.roundRect(0,-r,length+1,2*r,[0,corner,corner,0]);c.fill()
  }else if(points.length===1||points.every(p=>x===p[0]&&y===p[1])){
   c.arc(x,y,r,0,Math.PI*2);c.fill()
  }else{
   c.lineWidth=2*r;c.lineJoin=c.lineCap='round';c.moveTo(x,y);
   for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
   c.stroke()
  }
 }
 const at=(map,x,y)=>x<0||y<0||x>=map.w||y>=map.h?0:map.a[y*map.w+x];
 // Work in a small rectangle around the path. A four-connected sweep rejects
 // stray islands beyond cuts and transparent gaps in an imported effect.
 function patch(m,print,points,r,options){
  const ink=Pieces.mapFor(print.tex),old=Pieces.mapFor(m.tex);
  const px=Math.round(print.x-m.x),py=Math.round(print.y-m.y);
  let x=Infinity,y=Infinity,endX=-Infinity,endY=-Infinity;
  for(const [u,v] of points){
   x=Math.min(x,u);y=Math.min(y,v);endX=Math.max(endX,u);endY=Math.max(endY,v)
  }
  x=Math.max(px,Math.floor(x-r-1));y=Math.max(py,Math.floor(y-r-1));
  const w=Math.min(px+ink.w,Math.ceil(endX+r+1))-x,h=Math.min(py+ink.h,Math.ceil(endY+r+1))-y;
  if(!(w>0&&h>0))return;
  const c=surface(w,h).getContext('2d');c.translate(-x,-y);draw(c,points,r,options.tab);
  const coverage=c.getImageData(0,0,w,h).data;
  const candidates=new Uint8Array(w*h),added=new Uint8Array(w*h),queue=new Int32Array(w*h);
  let n=0;
  function take(k){
   if(!candidates[k])return;
   added[k]=candidates[k];candidates[k]=0;
   if(added[k]>=8)queue[n++]=k
  }
  for(let v=y,k=0;v<y+h;v++)for(let u=x;u<x+w;u++,k++){
   const alpha=coverage[k*4+3];
   if(!alpha)continue;
   const target=Math.round(ink.a[(v-py)*ink.w+u-px]*alpha/255),prior=at(old,u,v);
   if(target<=prior||options.clip&&!options.clip(u+.5,v+.5))continue;
   candidates[k]=target;
   if(prior>=8||at(old,u-1,v)>=8||at(old,u+1,v)>=8||at(old,u,v-1)>=8||at(old,u,v+1)>=8)take(k)
  }
  if(!n)return;
  for(let head=0;head<n;head++){
   const k=queue[head];
   if(k%w)take(k-1);
   if(k%w!==w-1)take(k+1);
   if(k>=w)take(k-w);
   if(k+w<added.length)take(k+w)
  }
  return {x,y,w,h,added,count:n}
 }
 function grid(w,h){
  const step=Math.max(1,Math.max(w,h)/456),cols=Math.ceil(w/step),rows=Math.ceil(h/step);
  return {dx:w/cols,dy:h/rows,width:cols+1,height:rows+1}
 }
 // Projected stylus masks are sampled in pressure-grid cells, not image
 // pixels. Resample when the grid spacing changes on an expanded sheet.
 function sample(a,w,h,x,y){
  const u=Math.floor(x),v=Math.floor(y),s=x-u,t=y-v;
  const read=(i,j)=>i<0||i>=w||j<0||j>=h?0:a[j*w+i];
  return (read(u,v)*(1-s)+read(u+1,v)*s)*(1-t)+(read(u,v+1)*(1-s)+read(u+1,v+1)*s)*t
 }
 function pressureMask(mask,old,next,dx,dy){
  const {x,y,w,h}=mask;
  const left=Math.max(0,Math.floor(((x-1)*old.dx+dx)/next.dx));
  const up=Math.max(0,Math.floor(((y-1)*old.dy+dy)/next.dy));
  const width=Math.min(next.width,Math.ceil(((x+w)*old.dx+dx)/next.dx)+1)-left;
  const height=Math.min(next.height,Math.ceil(((y+h)*old.dy+dy)/next.dy)+1)-up;
  if(width<1||height<1)return {x:0,y:0,w:1,h:1,data:Recut.encode([0])};
  const pixels=new Uint8Array(w*h),out=new Uint8Array(width*height);
  Recut.decode(mask.data,pixels,0,1);
  for(let j=0,k=0;j<height;j++)for(let i=0;i<width;i++,k++)
   out[k]=Math.round(sample(pixels,w,h,((i+left)*next.dx-dx)/old.dx-x,((j+up)*next.dy-dy)/old.dy-y));
  return {x:left,y:up,w:width,h:height,data:Recut.encode(out)}
 }
 // Re-cut fragments can carry inherited compression and detached bends.
 // Prefer padding their existing lattice exactly. A much larger print may
 // require coarser sampling to stay inside the saved document's 512² limit.
 function relief(seed,w,h,dx,dy,next){
  const left=Math.ceil((dx-seed.x)/seed.dx),up=Math.ceil((dy-seed.y)/seed.dy);
  let x=seed.x-dx+left*seed.dx,y=seed.y-dy+up*seed.dy;
  let width=Math.ceil((w+x)/seed.dx)+1,height=Math.ceil((h+y)/seed.dy)+1;
  const exact=width<=512&&height<=512;
  if(!exact){x=y=0;width=next.width;height=next.height}
  const n=width*height,low=new Uint8Array(n),high=new Uint8Array(n);
  const faces=seed.frontLoss&&new Uint8Array(n);
  const lo=seed.flex&&new Uint8Array(n),hi=seed.flex&&new Uint8Array(n);
  for(let j=0,k=0;j<height;j++)for(let i=0;i<width;i++,k++){
   const u=exact?i-left:(i*next.dx+seed.x-dx)/seed.dx;
   const v=exact?j-up:(j*next.dy+seed.y-dy)/seed.dy;
   const read=a=>sample(a,seed.width,seed.height,u,v);
   const z=Math.round(read(seed.top)*16),p=read(seed.press);
   low[k]=z&255;high[k]=((z>>8)&7)|(Math.round(31*p)<<3);
   if(faces&&p)faces[k]=Math.round(255*Math.min(1,read(seed.frontLoss)/p));
   if(lo){
    const b=Math.round(read(seed.flex)*16);
    lo[k]=b&255;hi[k]=(b>>8)&255
   }
  }
  return {x,y,width,height,dx:exact?seed.dx:next.dx,dy:exact?seed.dy:next.dy,
   low:Recut.encode(low),high:Recut.encode(high),...(faces?{faces:Recut.encode(faces)}:{}),
   ...(lo?{flex:{low:Recut.encode(lo),high:Recut.encode(hi)}}:{})}
 }
 function expand(l,m,b,dx,dy,w,h){
  const src=Pieces.mapFor(m.source.tex),alpha=new Uint8Array(w*h);
  for(let i=0;i<src.h;i++)alpha.set(src.a.subarray(i*src.w,(i+1)*src.w),(i+dy)*w+dx);
  for(let j=0,k=0;j<b.h;j++)for(let i=0;i<b.w;i++,k++){
   if(!b.added[k])continue;
   const target=(j+b.y+dy)*w+i+b.x+dx;
   alpha[target]=Math.max(alpha[target],b.added[k])
  }
  const frame=l.frame||l.fragment?.frame;
  const fragment={x:m.x-dx,y:m.y-dy,w,h,data:Recut.encode(alpha)};
  if(frame?.kind==='border')l.rim??=true;
  else if(frame)fragment.frame=frame;
  if(w!==src.w||h!==src.h){
   const old=grid(src.w,src.h),next=grid(w,h);
   const offset=op=>({...op,points:op.points.map(([x,y])=>[x+dx,y+dy]),
    ...(op.rubs?{rubs:op.rubs.map(offset)}:{}),
    ...(op.refine?{refine:op.refine.map(offset)}:{}),
    ...(op.region?{region:{...op.region,x:op.region.x+dx,y:op.region.y+dy}}:{}),
    ...(op.mask?{mask:pressure.has(op.mode)?pressureMask(op.mask,old,next,dx,dy):
     {...op.mask,x:op.mask.x+dx,y:op.mask.y+dy}}:{})});
   for(const key of ['ops','backOps','edgeStrokes','glaze'])if(l[key])l[key]=l[key].map(offset);
   if(m.seed)fragment.relief=relief(m.seed,w,h,dx,dy,next)
  }else if(l.fragment?.relief)fragment.relief=l.fragment.relief;
  l.fragment=fragment;delete l.custom;delete l.frame
 }
 function apply(l,points,radius,options={}){
  if(!l||l.id==='base'&&!l.cutUnlocked||!points?.length||!(radius>0)||options.tab&&points.length!==2)return null;
  const print=stock(l);
  if(!print)return null;
  const m=S.sprite(l),b=patch(m,print,points,radius,options);
  return b?deposit(l,m,b,options.tab):null
 }
 // Keep the exact user mask, including narrow channels, holes and multiple
 // locks. A printable pixel can extend a cut only if a four-neighbour path
 // inside the selection connects it to existing material.
 function reachable(l,mask,alpha){
  const src=stock(l);
  if(!src)return null;
  const {x,y,w,h}=mask,m=S.sprite(l),old=Pieces.mapFor(m.tex),ink=Pieces.mapFor(src.tex);
  const ox=x+Math.round(m.x-src.x),oy=y+Math.round(m.y-src.y);
  const added=new Uint8Array(w*h),queue=new Int32Array(w*h),dist=new Int32Array(w*h);
  let n=0;
  for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
   if(!alpha[k])continue;
   const u=x+i,v=y+j;
   const prior=at(old,u,v);if(prior>=96)continue;
   const target=Math.round(at(ink,i+ox,j+oy)*alpha[k]/255);
   if(target<=prior)continue;
   added[k]=target;
   if(target<96)continue;
   if(at(old,u-1,v)>=96||at(old,u+1,v)>=96||at(old,u,v-1)>=96||at(old,u,v+1)>=96){
    dist[k]=1;queue[n++]=k
   }
  }
  if(!n)return null;
  function step(i,d){
   if(added[i]>=96&&!dist[i]){dist[i]=d;queue[n++]=i}
  }
  for(let head=0;head<n;head++){
   const k=queue[head],d=dist[k]+1;
   if(k%w)step(k-1,d);
   if(k%w!==w-1)step(k+1,d);
   if(k>=w)step(k-w,d);
   if(k+w<added.length)step(k+w,d)
  }
  return {x,y,w,h,dist,queue,n,added}
 }
 // Follow the connected paths back from actual contact. Keep paper across
 // a gap but trim unreachable islands and excess around the receiver.
 function extendArea(l,reach,has){
  if(!reach)return null;
  const {x,y,w,h,dist,queue,n,added}=reach;
  let count=0;
  for(let i=0;i<added.length;i++)if(!dist[i]&&added[i]>=96)added[i]=0;
  for(let i=n-1;i>=0;i--){
   const k=queue[i],u=k%w,d=dist[k];
   if(has(x+u+.5,y+Math.floor(k/w)+.5)||
     (u&&added[k-1]&&dist[k-1]>d)||(u!==w-1&&added[k+1]&&dist[k+1]>d)||
     (k>=w&&added[k-w]&&dist[k-w]>d)||(k+w<added.length&&added[k+w]&&dist[k+w]>d))count++;
   else added[k]=0
  }
  if(!count)return null;
  // Preserve the antialias fringe alongside the retained paper. It cannot
  // connect islands or make a translucent edge count as a landing.
  for(let k=0;k<added.length;k++){
   if(!added[k]||added[k]>=96)continue;
   if(!(k%w&&added[k-1]>=96)&&!(k%w!==w-1&&added[k+1]>=96)&&
     !(k>=w&&added[k-w]>=96)&&!(k+w<added.length&&added[k+w]>=96))added[k]=0
  }
  return deposit(l,S.sprite(l),{x,y,w,h,added,count},true)
 }
 function deposit(l,m,b,tab){
  const old=Pieces.mapFor(m.tex),source=Pieces.mapFor(m.source.tex);
  const restore=new Uint8Array(b.added.length),remove=tab&&new Uint8Array(b.added.length);
  const hide=l.ops?.some(op=>op.mode==='paint'||op.mode==='erasePart')&&new Uint8Array(b.added.length);
  let dx=0,dy=0,right=old.w,bottom=old.h,grow=false;
  for(let j=0,k=0;j<b.h;j++)for(let i=0;i<b.w;i++,k++){
   const target=b.added[k];if(!target)continue;
   const u=b.x+i,v=b.y+j,raw=at(source,u,v),prior=at(old,u,v);
   if(target>raw){
    grow=true;dx=Math.max(dx,-u);dy=Math.max(dy,-v);right=Math.max(right,u+1);bottom=Math.max(bottom,v+1);
    if(hide&&!raw)hide[k]=255
   }
   // Undo only the opacity we added, including partial coverage on either
   // side of an antialiased cut. Existing opaque paper never enters the mask.
   if(remove)remove[k]=Math.round(255*(target-prior)/target);
   restore[k]=target>=raw?255:Math.round(255*(target-prior)/(raw-prior))
  }
  const w=right+dx,h=bottom+dy;
  if(w>2048||h>2048||grow&&l.id==='base')return null;
  if(grow)expand(l,m,b,dx,dy,w,h);
  const mask=a=>({x:b.x+dx,y:b.y+dy,w:b.w,h:b.h,data:Recut.encode(a)});
  // A prior paint stroke or island deletion must only see paper that
  // existed at the time. Keep old trim and restore history in order.
  const ops=l.ops||=[];
  if(grow&&hide&&hide.includes(255))ops.unshift({mode:'trim',points:[],radius:1,mask:mask(hide)});
  if(ops.some(op=>cuts.has(op.mode)))ops.push({mode:'restore',points:[],radius:1,mask:mask(restore)});
  return {dx,dy,count:b.count,...(remove?{mask:mask(remove)}:{})}
 }
 return Object.freeze({apply,stock,reachable,extendArea})
})();
