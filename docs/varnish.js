'use strict';
// Two mutually exclusive material masks, in the same local pixels as paint.
const Varnish=(()=>{
 const cache=new WeakMap();
 function dab(g,op,kind,x,y){
  const {points,radius}=op;if(!points.length)return;
  g.globalCompositeOperation=op.kind===kind?'source-over':'destination-out';
  g.strokeStyle=g.fillStyle='#000';
  g.beginPath();
  if(points.length===1){
   g.arc(points[0][0]-x,points[0][1]-y,radius,0,TAU);g.fill()
  }else{
   g.lineWidth=radius*2;g.lineCap=g.lineJoin='round';g.moveTo(points[0][0]-x,points[0][1]-y);
   for(let i=1;i<points.length;i++)g.lineTo(points[i][0]-x,points[i][1]-y);
   g.stroke()
  }
 }
 // Keep the working canvases tight: a tiny drop on a full-size card
 // should only need a few dozen pixels of blending in either direction.
 function layer(l,m,kind,live,prev){
  const {width:w,height:h}=m.tex,whole=!live&&kind===l.resin;
  let x=prev?.x??w,y=prev?.y??h,right=prev?.right??0,bottom=prev?.bottom??0;
  const ops=live?[live]:l.glaze||[];
  if(whole){x=y=0;right=w;bottom=h}
  else for(const op of ops)if(op.kind===kind)for(const [u,v] of op.points){
   const r=op.radius+1;
   x=Math.min(x,u-r);y=Math.min(y,v-r);right=Math.max(right,u+r);bottom=Math.max(bottom,v+r)
  }
  x=Math.max(0,Math.floor(x));y=Math.max(0,Math.floor(y));
  right=Math.min(w,Math.ceil(right));bottom=Math.min(h,Math.ceil(bottom));
  if(right<=x||bottom<=y)return;
  const mask=surface(right-x,bottom-y),g=mask.getContext('2d');
  if(whole)g.fillRect(0,0,w,h);
  if(prev)g.drawImage(prev.mask,prev.x-x,prev.y-y);
  for(const op of ops)dab(g,op,kind,x,y);
  g.globalCompositeOperation='destination-in';g.drawImage(m.tex,-x,-y);
  return {mask,x,y,right,bottom}
 }
 function coats(l,m){
  const old=cache.get(m),n=l.glaze?.length||0;
  if(old&&old.resin===l.resin&&old.ops===l.glaze&&old.n===n&&old.rev===l.rev)return old;
  const entry={resin:l.resin,ops:l.glaze,n,rev:l.rev,masks:[],visible:[]};
  for(const kind of [1,2])entry.masks[kind]=layer(l,m,kind);
  cache.set(m,entry);return entry
 }
 function has(l,m,kind){
  const entry=coats(l,m),mask=entry.masks[kind]?.mask;
  if(!mask)return false;
  if(entry.visible[kind]===undefined){
   const data=mask.getContext('2d').getImageData(0,0,mask.width,mask.height).data;
   let i=3;while(i<data.length&&data[i]<96)i+=4;
   entry.visible[kind]=i<data.length
  }
  return entry.visible[kind]
 }
 // Small curved light reflected near the crown of a droplet.
 function glimmer(g,op,kind,angle,ox,oy){
  if(op.kind!==kind)return dab(g,op,kind,ox,oy);
  if(!op.points.length||op.radius<7)return;
  g.globalCompositeOperation='source-over';
  const r=op.radius,dx=Math.cos(angle),dy=Math.sin(angle);
  const first=op.points[0],last=op.points[op.points.length-1];
  const tip=(last[0]-first[0])*dx+(last[1]-first[1])*dy>0?first:last;
  const x=tip[0]-ox,y=tip[1]-oy;
  g.strokeStyle='#ffffffe0';g.lineWidth=clamp(r*.12,1.3,5);g.lineCap='round';
  g.beginPath();g.arc(x,y,r*.7,angle+2.71,angle+3.35);g.stroke();
  g.fillStyle='#fffef8dd';g.beginPath();
  g.arc(x+r*.7*Math.cos(angle+3.65),y+r*.7*Math.sin(angle+3.65),g.lineWidth*.5,0,TAU);g.fill()
 }
 function texture(l,m,live,yaw,pitch){
  const entry=coats(l,m),{width:w,height:h}=m.tex;
  if(!live&&entry.yaw===yaw&&entry.pitch===pitch)return entry.tex;
  // Mesh renderers cache by texture identity. Never alter the source raster.
  const tex=surface(w,h),out=tex.getContext('2d');
  out.drawImage(m.tex,0,0);out.globalCompositeOperation='source-atop';
  const phase=yaw*.72+pitch*.44,angle=.95+1.25*yaw-.95*pitch;
  const dx=Math.cos(angle),dy=Math.sin(angle);
  for(const kind of [1,2]){
   const prev=entry.masks[kind],coat=live?layer(l,m,kind,live,prev):prev;
   if(!coat)continue;
   const {mask,x,y}=coat,work=surface(mask.width,mask.height),g=work.getContext('2d');
   // A shifted copy leaves a curved meniscus along the combined silhouette.
   // Adjacent strokes of the same material share one continuous rim.
   const edge=surface(mask.width,mask.height),light=edge.getContext('2d');
   function rim(amount,color){
    light.globalCompositeOperation='copy';light.drawImage(mask,0,0);
    light.globalCompositeOperation='destination-out';light.drawImage(mask,dx*amount,dy*amount);
    light.globalCompositeOperation='source-in';light.fillStyle=color;light.fillRect(0,0,mask.width,mask.height);
    g.drawImage(edge,0,0)
   }
   g.translate(-x,-y);resinSheen(g,w,h,kind,phase);
   for(const op of l.glaze||[])glimmer(light,op,kind,angle,x,y);
   if(live)glimmer(light,live,kind,angle,x,y);
   g.resetTransform();g.globalCompositeOperation='source-over';g.drawImage(edge,0,0);
   g.globalCompositeOperation='destination-in';g.drawImage(mask,0,0);
   g.globalCompositeOperation='source-over';
   rim(-3,'#32184962');rim(5,'#c9f6ff50');rim(2,'#fffeefe0');
   out.drawImage(work,x,y)
  }
  if(!live)Object.assign(entry,{tex,yaw,pitch});
  return tex
 }
 // Keep a single live swatch per piece, keyed by its gloss phase. Small
 // pointer deltas reuse the texture. Still images use the exact phase.
 function preview(l,m,yaw,pitch){
  const entry=coats(l,m);
  const a=Math.round(yaw*32)/32,b=Math.round(pitch*32)/32;
  if(entry.live&&entry.a===a&&entry.b===b)return entry.live;
  entry.a=a;entry.b=b;
  if(l.glaze?.length)return entry.live=texture(l,m,null,a,b);
  const tex=surface(m.w,m.h),g=tex.getContext('2d');
  g.drawImage(m.tex,0,0);g.globalCompositeOperation='source-atop';
  resinSheen(g,m.w,m.h,l.resin,a*.72+b*.44);
  return entry.live=tex
 }
 return {texture,has,preview}
})();
