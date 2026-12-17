'use strict';
// All distances in unscaled artwork pixels. The sheet is drawn afterwards and
// occludes the front of the tape, including the inner walls of any cut holes.
const BlackTape=(()=>{
 const footprints=new WeakMap(),patterns=new WeakMap();
 let grain;
 function texture(c){
  if(patterns.has(c))return patterns.get(c);
  if(!grain){
   const tile=document.createElement('canvas');tile.width=tile.height=83;
   const t=tile.getContext('2d'),pixels=t.createImageData(83,83),d=pixels.data;
   let seed=21845;
   for(let i=0;i<d.length;i+=4){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const n=23+(seed>>>28)+((seed&31)===0?13:0);
    d[i]=n;d[i+1]=n+1;d[i+2]=n+2;d[i+3]=255;
   }
   t.putImageData(pixels,0,0);grain=tile;
  }
  const value=c.createPattern(grain,'repeat')||'#1e1f20';patterns.set(c,value);return value
 }
 // Simplify each closed loop as two open arcs. Subpixel tolerance keeps small
 // long, single-pixel strips intact while removing the alpha-grid staircase.
 function simplify(points){
  const n=points.length-2;
  let split=2,best=0;
  for(let j=2;j<n;j+=2){
   const dx=points[j]-points[0],dy=points[j+1]-points[1],d=dx*dx+dy*dy;
   if(d>best){best=d;split=j}
  }
  const keep=new Uint8Array(n/2),work=[0,split,split,n];
  const tolerance=n<120?.45:n<540?.86:1.58;
  while(work.length){
   const b=work.pop(),a=work.pop(),x=points[a],y=points[a+1],u=points[b]-x,v=points[b+1]-y;
   keep[a/2]=1;
   let far=-1,limit=tolerance;
   const inv=1/(u*u+v*v||1);
   for(let i=a+2;i<b;i+=2){
    const xx=points[i]-x,yy=points[i+1]-y,q=Math.max(0,Math.min(1,(xx*u+yy*v)*inv));
    const dx=xx-q*u,dy=yy-q*v,d=dx*dx+dy*dy;
    if(d>limit){limit=d;far=i}
   }
   if(far!==-1)work.push(a,far,far,b)
  }
  const result=[];
  for(let j=0;j<n;j+=2)if(keep[j/2])result.push(points[j],points[j+1]);
  result.push(points[0],points[1]);
  return new Float32Array(result.length<8?points:result)
 }
 function footprint(tex){
  const w=tex.width,h=tex.height,s=w+2,size=s*(h+2);
  if(!w||!h)return null;
  const rgba=tex.getContext('2d').getImageData(0,0,w,h).data;
  // An extra pixel of air handles both a flush rectangle and a frame.
  const d=new Uint8Array(size);
  for(let y=1,j=3;y<=h;y++){
   for(let i=y*s+1,end=i+w;i<end;i++,j+=4){
    if(rgba[j]>=116)d[i]=Math.min(23,d[i-1]+3,d[i-s]+3,d[i-s-1]+4,d[i-s+1]+4);
   }
  }
  const near=[];
  for(let y=h;y>0;y--){
   for(let i=y*s+w,end=i-w;i>end;i--){
    if(!d[i])continue;
    const value=d[i]=Math.min(d[i],d[i+1]+3,d[i+s]+3,d[i+s-1]+4,d[i+s+1]+4);
    if(value<=12)near.push(i);
   }
  }
  // Erode by four pixels on broad pieces. For a thin strip or a narrow
  // branch, use its local interior radius instead. Propagate only through
  // connected paper so a large neighbour cannot erase a separate sprite.
  const core=d.slice(),local=new Uint8Array(near.length);
  for(let pass=0;pass<5;pass++){
   for(let k=0;k<near.length;k++){
    const i=near[k];
    local[k]=Math.max(core[i],core[i-1],core[i+1],core[i-s],core[i+s]);
   }
   for(let k=0;k<near.length;k++)core[near[k]]=local[k];
  }
  for(let k=0;k<near.length;k++){
   const i=near[k],r=core[i],erosion=r>=14?4:r>=12?3:r>=8?2:r>=6?1:0;
   if(d[i]<=erosion*3)d[i]=0;
  }
  return trace(d,w,h,core)
 }
 function trace(d,w,h,core=new Uint8Array(d.length)){
  const s=w+2;
  // Direct each boundary with material on its right. Holes automatically
  // wind in the opposite direction. Only boundary pixels produce geometry.
  const edges=core;edges.fill(0);
  const seeds=[],delta=[1,s,-1,-s];
  for(let y=1;y<=h;y++){
   for(let i=y*s+1,end=i+w;i<end;i++){
    if(!d[i])continue;
    if(!d[i-s]){edges[i]|=1;seeds.push(i)}
    if(!d[i+1])edges[i+1]|=2;
    if(!d[i+s])edges[i+s+1]|=4;
    if(!d[i-1])edges[i+s]|=8;
   }
  }
  const loops=[],cap=new Path2D();
  let cost=0;
  for(const start of seeds){
   if(!(edges[start]&1))continue;
   let i=start,dir=0;const points=[i%s-1,Math.floor(i/s)-1];
   do{
    edges[i]&=~(1<<dir);i+=delta[dir];
    if(i===start)break;
    const next=edges[i];
    if(!next)break;
    if(next&(1<<((dir+1)&3)))dir=(dir+1)&3;
    else if(next&(1<<dir))continue;
    else dir=(dir+3)&3;
    points.push(i%s-1,Math.floor(i/s)-1);
   }while(true);
   if(i!==start||points.length<8)continue;
   points.push(points[0],points[1]);
   if(points.length===10&&Math.abs(points[0]-points[4])*Math.abs(points[1]-points[5])<3)continue;
   const p=simplify(points);
   loops.push(p);cap.moveTo(p[0],p[1]);
   for(let j=2;j<p.length;j+=2)cap.lineTo(p[j],p[j+1]);
   cap.closePath();cost+=p.length;
   if(cost>64000)break;
  }
  return loops.length?{loops,cap}:null;
 }
 // Keep the original inset silhouette for ordinary sheets. Only when a
 // ledge, overhang or bent tip interrupts the pad do we need a second mask.
 // Sample support in paper coordinates, never in the rotated viewport.
 const padCache=new WeakMap(),coverage=new WeakMap();
 const tones={
  black:['#0e0e0e',null,'#101010'],spacer:['#292828','#393737','#201e1e'],
  tape:['#c2ab7e','#e8d6ad','#af966d'],foam:['#d5cebb','#f2eedf','#bcb49e'],
  paste:['#bed0c7','#d6e5dd','#9baea6']
 };
 function contactPad(m,shape,pad){
  const w=m.tex.width,h=m.tex.height;
  const pitch=Math.max(1,Math.min(8,Math.floor(Math.sqrt(w*h/4300))));
  const cols=Math.ceil(w/pitch),rows=Math.ceil(h/pitch),dx=w/cols,dy=h/rows;
  let pixels=coverage.get(shape);
  if(!pixels){
   const el=document.createElement('canvas');el.width=cols;el.height=rows;
   const g=el.getContext('2d');g.scale(1/dx,1/dy);g.fill(shape.cap,'evenodd');
   pixels=g.getImageData(0,0,cols,rows).data;coverage.set(shape,pixels)
  }
  const floor=new Float32Array(cols*rows).fill(NaN);
  let n=0,split=false;
  // The clearances between different supporting papers are abrupt. Leave a
  // seam so their pads do not turn into a ramp through the higher paper.
  for(let j=0,k=0;j<rows;j++)for(let i=0;i<cols;i++,k++){
   if(!pixels[k*4+3])continue;
   const x=(i+.5)*dx,y=(j+.5)*dy;
   const z=pad.omit?.(x,y)?null:pad.profile(x,y);
   if(!Number.isFinite(z)||(pad.gap===0&&pad.level-pad.bulk-z<=1)||pad.under(x,y)-z<.05){
    if(pixels[k*4+3]>=120)split=true;
    continue
   }
   floor[k]=z;n++;
   if((i&&Math.abs(z-floor[k-1])>3)||(j&&Math.abs(z-floor[k-cols])>3))split=true
  }
  if(!n)return null;
  let loops=shape.loops;
  if(split){
   // Clip once per placement. Preserve the full-resolution cut edges,
   // including holes, even on cards substantially larger than the screen.
   const el=document.createElement('canvas');el.width=w;el.height=h;
   const g=el.getContext('2d');g.fill(shape.cap,'evenodd');
   const alpha=g.getImageData(0,0,w,h).data,s=w+2;
   const solid=new Uint8Array(s*(h+2)),u=new Int32Array(w);
   for(let x=0;x<w;x++)u[x]=Math.floor((x+.5)/dx);
   for(let y=0;y<h;y++){
    const row=Math.floor((y+.5)/dy),base=cols*row;
    const seam=row!==Math.floor((y-.5)/dy);
    for(let x=0,p=(y+1)*s+1,k=4*y*w+3;x<w;x++,p++,k+=4){
     if(alpha[k]<96)continue;
     const b=base+u[x],f=floor[b];
     if(!Number.isFinite(f))continue;
     if(x&&u[x]!==u[x-1]&&Math.abs(f-floor[b-1])>3)continue;
     if(y&&seam&&Math.abs(f-floor[b-cols])>3)continue;
     solid[p]=1
    }
   }
   loops=trace(solid,w,h)?.loops;
   if(!loops)return null
  }
  // Densify long straight edges so the ceiling follows embossing too.
  // Sample just inside the right-hand face, especially at a split ledge.
  const contours=[];
  for(const p of loops){
   const points=[];
   for(let i=0;i<p.length-2;i+=2){
    const a=p[i+2]-p[i],b=p[i+3]-p[i+1],len=Math.hypot(a,b);
    if(!len)continue;
    const count=Math.ceil(len/7),rx=-b/len*.8,ry=a/len*.8;
    for(let j=0;j<count;j++){
     const x=p[i]+a*j/count,y=p[i+1]+b*j/count;
     const u=Math.max(0,Math.min(w-.01,x+rx+a/len*.45));
     const v=Math.max(0,Math.min(h-.01,y+ry+b/len*.45));
     const sample=floor[Math.floor(v/dy)*cols+Math.floor(u/dx)];
     const low=pad.omit?.(u,v)?null:pad.profile(u,v);
     const base=Number.isFinite(sample)&&(!Number.isFinite(low)||Math.abs(sample-low)>3)?sample:low;
     const top=pad.under(x,y);
     if(Number.isFinite(base)&&top>base)points.push(x,y,top-pad.level,base-pad.level)
    }
   }
   if(points.length>=12){
    points.push(points[0],points[1],points[2],points[3]);contours.push(new Float32Array(points))
   }
  }
  return contours.length?{contours}:null
 }
 // The broad band users see at a low viewing angle is often the foam
 // beneath the paper. Pigment covers just its exposed walls. Neither the
 // support height nor the contact profile is changed by a coat of paint.
 const paintRuns=new WeakMap();
 function padColours(ink,p){
  let cache=paintRuns.get(ink);if(!cache)paintRuns.set(ink,cache=new WeakMap());
  if(cache.has(p))return cache.get(p);
  const n=p.length/4-1,source=[],colors=[];
  for(let j=0;j<n;j++){
   const i=j*4;
   source.push(EdgeInk.sample(ink,(p[i]+p[i+4])/2,(p[i+1]+p[i+5])/2))
  }
  // A narrow cut behind a tuft of fur can pick up a few pixels of the
  // background. Don't stretch that speck into a prominent vertical line
  // on a tall spacer. Keep hand-painted details sharp.
  for(let j=0;j<n;j++){
   if(!ink.automatic){colors.push(EdgeInk.hex(source[j]));continue}
   let rgb=0;
   for(let shift=0;shift<=16;shift+=8){
    let value=0;
    for(let k=-2;k<=2;k++)value+=(source[(j+n+k)%n]>>shift&255)*(3-Math.abs(k));
    rgb|=Math.round(value*.83/9)<<shift
   }
   colors.push(EdgeInk.hex(rgb))
  }
  cache.set(p,colors);return colors
 }
 function paintPad(c,pose,contours,ink,stepX,stepY,back){
  if(typeof ink==='string'){
   c.fillStyle=ink;c.fill(pose.body);return
  }
  if(pose.ink!==ink){
   const strips=[],sign=back?1:-1;
   for(const p of contours)for(let i=0;i<p.length-4;i+=4){
    if(sign*((p[i+5]-p[i+1])*stepX-(p[i+4]-p[i])*stepY)<=0)continue;
    const x=p[i],y=p[i+1],u=p[i+4],v=p[i+5];
    const col=padColours(ink,p)[i/4];
    const strip=new Path2D();
    strip.moveTo(x+p[i+2]*stepX,y+p[i+2]*stepY);
    strip.lineTo(u+p[i+6]*stepX,v+p[i+6]*stepY);
    strip.lineTo(u+p[i+7]*stepX,v+p[i+7]*stepY);
    strip.lineTo(x+p[i+3]*stepX,y+p[i+3]*stepY);
    strip.closePath();strips.push({col,strip})
   }
   pose.strips=strips;pose.ink=ink
  }
  // Cover sub-pixel seams between adjacent strips, without bleeding paint
  // outside the original tape silhouette or onto the face of the print.
  c.save();c.clip(pose.body);c.lineWidth=1.05;
  for(const {col,strip} of pose.strips){
   c.strokeStyle=c.fillStyle=col;c.fill(strip);c.stroke(strip)
  }
  c.restore()
 }
 function padSolid(m,shape,pad){
  const key=pad.key||pad;
  // A drag can invalidate support heights for an entire stack at once.
  // Carry each stationary pad with its paper until release, then resolve
  // against the new supports. Never store a transient result in padCache.
  const moving=typeof gesture!=='undefined'&&gesture;
  const transient=moving&&['drag','brush','bend'].includes(moving.type);
  let solid=padCache.get(key);
  if(solid===undefined&&transient&&shape.recent!==undefined&&
     !(moving.type==='bend'&&moving.l&&moving.l.id===pad.id))solid=shape.recent;
  if(solid===undefined){
   solid=contactPad(m,shape,pad);padCache.set(key,solid)
  }
  shape.recent=solid;
  return solid
 }
 // The support never changes shape when the camera turns. The shared
 // depth pass can draw its vertical strips from the unprojected contour.
 function mesh(m,pad){
  if(!pad?.profile||!(pad.height>.05))return null;
  const key=m.edge||m.tex;
  if(!footprints.has(key))footprints.set(key,footprint(m.tex));
  const shape=footprints.get(key),solid=shape&&padSolid(m,shape,pad);
  if(!solid)return null;
  const ink=m.supportInk||(tones[pad.bond]||tones.spacer)[1]||'#1e1f20';
  if(solid.mesh?.ink===ink)return solid.mesh;
  const count=solid.contours.reduce((n,p)=>n+p.length/4-1,0);
  const data=new Float32Array(count*6*6);
  let n=0;
  for(const p of solid.contours){
   const colors=typeof ink==='string'?null:padColours(ink,p);
   for(let i=0;i<p.length-4;i+=4){
    const color=parseInt((colors?colors[i/4]:ink).slice(1),16);
    // Vertices store a local (x,y,z) and linear byte-normalized RGB.
    for(const j of [0,1,2,2,1,3]){
     const k=i+(j>>1)*4;
     data[n++]=p[k];data[n++]=p[k+1];data[n++]=p[k+2+(j&1)];
     data[n++]=(color>>16)/255;data[n++]=(color>>8&255)/255;data[n++]=(color&255)/255
    }
   }
  }
  return solid.mesh={ink,data}
 }
 function drawPad(c,m,shape,stepX,stepY,pad,back){
  const solid=padSolid(m,shape,pad);
  if(!solid)return;
  let pose=solid.pose;
  if(!pose||pose.stepX!==stepX||pose.stepY!==stepY||pose.back!==back){
   const body=new Path2D(),cap=new Path2D(),rim=new Path2D();
   const near=back?3:2,far=back?2:3,sign=back?1:-1;
   for(const p of solid.contours){
    let start=-1;
    for(let i=0;i<p.length;i+=4){
     const x=p[i]+p[i+near]*stepX,y=p[i+1]+p[i+near]*stepY;
     if(i)cap.lineTo(x,y);else cap.moveTo(x,y);
     if(i<p.length-4&&sign*((p[i+5]-p[i+1])*stepX-(p[i+4]-p[i])*stepY)>0){
      if(start<0){start=i;body.moveTo(x,y);rim.moveTo(x,y)}
      const u=p[i+4]+p[i+4+near]*stepX,v=p[i+5]+p[i+4+near]*stepY;
      body.lineTo(u,v);rim.lineTo(u,v)
     }else if(start>=0){
      for(let k=i;k>=start;k-=4)body.lineTo(p[k]+p[k+far]*stepX,p[k+1]+p[k+far]*stepY);
      body.closePath();start=-1
     }
    }
    cap.closePath()
   }
   solid.pose=pose={stepX,stepY,back,body,cap,rim}
  }
  const [face,wall,lip]=tones[pad.bond]||tones.spacer;
  c.save();c.translate((m.x||0)+(back?stepX*pad.bulk:0),(m.y||0)+(back?stepY*pad.bulk:0));
  c.lineJoin='round';c.lineCap='round';
  const ink=m.supportInk;
  c.fillStyle=ink?'#202020':wall||texture(c);c.fill(pose.body);
  if(ink)paintPad(c,pose,solid.contours,ink,stepX,stepY,back);
  c.fillStyle=ink?(typeof ink==='string'?ink:'#242424'):face;c.fill(pose.cap);
  if(!ink){c.strokeStyle=lip;c.lineWidth=.94;c.stroke(pose.rim)}
  c.restore();return solid.contours
 }
 function draw(c,m,stepX,stepY,height,paperDepth=0,contact=null,back=false){
  if(!(height>0)||!m?.tex||!Number.isFinite(stepX+stepY+height+paperDepth))return;
  const length=Math.hypot(stepX,stepY)*height;
  if(length<.12)return;
  // The existing immutable paper edge is shared by paint-only updates.
  const key=m.edge||m.tex;
  if(!footprints.has(key))footprints.set(key,footprint(m.tex));
  const shape=footprints.get(key);if(!shape)return;
  if(contact?.profile)return drawPad(c,m,shape,stepX,stepY,contact,back);
  const tx=-stepX*height,ty=-stepY*height;
  // An extrusion of a closed shape is its cap plus the sweep of every
  // front-facing contour edge. Trace adjacent edges as one strip to avoid
  // pinholes between triangles. Also cache the last projection for zoom,
  // translation, editing and still export without rebuilding paths.
  let pose=shape.pose;
  if(!pose||pose.tx!==tx||pose.ty!==ty){
   const body=new Path2D(),rim=new Path2D();
   for(const p of shape.loops){
    let first=-1;
    for(let j=0;j<p.length;j+=2){
     const visible=j<p.length-2&&(p[j+3]-p[j+1])*tx>(p[j+2]-p[j])*ty;
     if(visible){
      if(first<0){first=j;body.moveTo(p[j],p[j+1]);rim.moveTo(p[j],p[j+1])}
      body.lineTo(p[j+2],p[j+3]);rim.lineTo(p[j+2],p[j+3]);
     }else if(first>=0){
      for(let k=j;k>=first;k-=2)body.lineTo(p[k]+tx,p[k+1]+ty);
      body.closePath();first=-1;
     }
    }
   }
   shape.pose=pose={body,rim,tx,ty}
  }
  c.save();c.translate((m.x||0)-stepX*paperDepth,(m.y||0)-stepY*paperDepth);
  c.lineJoin='round';c.lineCap='round';
  c.save();c.translate(tx,ty);
  // The studio casts the broader paper shadow. Only add a contact shadow
  // at the grounded end and a dark adhesive skin on the foam itself.
  c.translate(.9,1.5);c.fillStyle='rgba(10,8,7,.25)';c.fill(shape.cap);
  c.translate(-.9,-1.5);c.fillStyle='#0c0d0d';c.fill(shape.cap);c.restore();
  c.fillStyle=texture(c);c.fill(pose.body);
  if(length>3){
   const edge=Math.min(1.75,length*.17);
   c.save();c.translate(tx,ty);
   c.strokeStyle='#0d0d0e';c.lineWidth=edge;c.stroke(pose.rim);c.restore();
   c.strokeStyle='#101112';c.lineWidth=edge*1.15;c.stroke(pose.rim);
   if(length>9){
    c.translate(tx*.92,ty*.92);
    c.strokeStyle='#9998904f';c.lineWidth=1.25;c.stroke(pose.rim);
   }
  }
  c.restore()
 }
 return Object.freeze({draw,footprint,mesh});
})();
