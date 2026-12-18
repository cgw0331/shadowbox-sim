'use strict';
// All sheets use one orthographic camera. Express its rays once in unscaled
// paper coordinates. A local point (u,v,h) lands at (u+stepX*h,v+stepY*h).
// Only the small regions where a curl can reverse the usual order need a
// depth buffer. Draw the original full-resolution paper through that mask.
const Weave=(()=>{
 const bounds=new WeakMap();
 const eps=.035;
 let memo;
 // A tab can curve upward to meet an embossed ledge and still sit behind it.
 // Request a depth check there regardless of the actual sign of the bend.
 const crossing=(f,i)=>f.tucked?.[i]?-1:(f.curl?.[i]||0);
 function extent(f){
  const old=bounds.get(f);
  if(old&&old.version===f.version&&old.top===f.top&&old.curl===f.curl)return old;
  let min=0,max=0;
  const blank=()=>({l:f.cols,r:-1,t:f.rows,b:-1});
  const low=blank(),high=blank();
  for(let i=0;i<f.top.length;i++){
   const z=f.top[i];
   if(z<min)min=z;if(z>max)max=z;
   const b=crossing(f,i);
   if(!(b>eps||b<-eps))continue;
   const d=b>0?high:low,x=i%f.cols,y=(i-x)/f.cols;
   if(x<d.l)d.l=x;if(x>d.r)d.r=x;
   if(y<d.t)d.t=y;if(y>d.b)d.b=y
  }
  // Include any partly bent triangles abutting the active vertices.
  const result={min,max,low:low.r<0?null:low,high:high.r<0?null:high,
   version:f.version,top:f.top,curl:f.curl};
  bounds.set(f,result);return result
 }
 function describe(s,kx,ky,back){
  const {m,i,raw}=s,f=raw?null:m.field,bulk=Depth.bulk(s.l);
  const z=s.z,x=s.x+kx*z,y=s.y+ky*z;
  const e=f?extent(f):{min:0,max:0};
  const min=back?-e.max-(f?.press?bulk:0):e.min,max=back?-e.min:e.max;
  const ox=m.x+x,oy=m.y+y;
  const x0=ox+Math.min(kx*min,kx*max),x1=ox+Math.max(kx*min,kx*max);
  const y0=oy+Math.min(ky*min,ky*max),y1=oy+Math.max(ky*min,ky*max);
  const project=d=>d&&{l:x0+(d.l-1)*f.dx,r:x1+(d.r+1)*f.dx,
   t:y0+(d.t-1)*f.dy,b:y1+(d.b+1)*f.dy};
  return {i,m,f,bulk,ox,oy,x,y,z,min,max,up:project(back?e.low:e.high),down:project(back?e.high:e.low),
   l:x0,r:x1+m.w,t:y0,b:y1+m.h}
 }
 // Only compare potentially crossing sheets. Preserve the established
 // painter's order for ordinary embossing and deliberately coplanar peers.
 function region(sheets){
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
  function include(a,c){
   const x=Math.max(a.l,c.l),right=Math.min(a.r,c.r);
   const y=Math.max(a.t,c.t),bottom=Math.min(a.b,c.b);
   if(x>=right||y>=bottom)return false;
   l=Math.min(l,x);r=Math.max(r,right);t=Math.min(t,y);b=Math.max(b,bottom);return true
  }
  for(let j=1;j<sheets.length;j++){
   const later=sheets[j];
   for(let i=0;i<j;i++){
    const first=sheets[i];
    if(first.z+first.max<=later.z+later.min+eps)continue;
    const lifted=first.up&&include(first.up,later);
    const tucked=later.down&&include(later.down,first);
    if(lifted||tucked)first.used=later.used=true
   }
  }
  return l<r&&t<b?{l,r,t,b}:null
 }
 function raster(s,g,depth,bend){
  const {m,f,ox,oy,z,bulk}=s,{w,h,left,top,hx,hy,kx,ky,back}=g;
  const x0=left+hx*.5-ox,y0=top+hy*.5-oy;
  const {a:mask,w:width,h:height}=Pieces.mapFor(m.tex);
  if(!f){
   const start=Math.max(0,Math.ceil(-x0/hx)),end=Math.min(w,Math.ceil((m.w-x0)/hx));
   const a=Math.max(0,Math.ceil(-y0/hy)),b=Math.min(h,Math.ceil((m.h-y0)/hy));
   for(let j=a;j<b;j++)for(let i=start,k=j*w+i;i<end;i++,k++){
    if(mask[((y0+j*hy)|0)*width+((x0+i*hx)|0)]>=96)depth[k]=z
   }
   return
  }
  // A folded cell may face away or overlap another cell of the same
  // strand. Keep the nearest opaque hit, even in the steep part of a bend.
  const {dx,dy,cols,rows}=f;
  const a=Math.max(0,Math.floor((x0-Math.max(kx*s.min,kx*s.max))/dx)-1);
  const b=Math.min(cols-1,Math.ceil((x0+w*hx-Math.min(kx*s.min,kx*s.max))/dx)+1);
  const p=Math.max(0,Math.floor((y0-Math.max(ky*s.min,ky*s.max))/dy)-1);
  const q=Math.min(rows-1,Math.ceil((y0+h*hy-Math.min(ky*s.min,ky*s.max))/dy)+1);
  if(a>=b||p>=q)return;
  const n=b-a+1,count=n*2;
  const X=new Float64Array(count),Y=new Float64Array(count);
  const Z=new Float32Array(count),D=new Float32Array(count);
  const stencil=f.stencil,prior=stencil&&new Float32Array(count);
  function tri(A,B,C){
   const ax=X[A],ay=Y[A],bx=X[B],by=Y[B],cx=X[C],cy=Y[C];
   const i0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),i1=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)));
   const j0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),j1=Math.min(h-1,Math.floor(Math.max(ay,by,cy)));
   if(i1<i0||j1<j0)return;
   const det=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
   if(Math.abs(det)<1e-9)return;
   const ib=(cy-ay)/det,jb=(ax-cx)/det,ic=(ay-by)/det,jc=(bx-ax)/det;
   const az=Z[A],bz=Z[B]-az,cz=Z[C]-az;
   for(let j=j0;j<=j1;j++){
    let u=(i0-ax)*ib+(j-ay)*jb,v=(i0-ax)*ic+(j-ay)*jc;
    for(let i=i0,k=j*w+i;i<=i1;i++,k++,u+=ib,v+=ic){
     if(u<-.000001||v<-.000001||u+v>1.000001)continue;
     const dz=az+u*bz+v*cz;
     if(z+dz<depth[k])continue;
     // The common projection makes barycentric UV recovery affine in Z.
     const tx=x0+i*hx-kx*dz,ty=y0+j*hy-ky*dz;
     if(tx<0||ty<0||tx>=width||ty>=height||mask[(ty|0)*width+(tx|0)]<96)continue;
     depth[k]=z+dz;
     // Adjacent triangles share vertices, whereas a one-pixel hair or a
     // hole is independent in the printed texture. Limit depth reversal
     // to the original selection on both the front and reverse views.
     let attribute=D;
     if(stencil){
      attribute=prior;
      for(const test of stencil.test)if(test(tx,ty)){attribute=D;break}
     }
     bend[k]=attribute[A]*(1-u-v)+attribute[B]*u+attribute[C]*v
    }
   }
  }
  const compression=bulk*(f.instant?.999:.99);
  for(let j=p;j<=q;j++){
   const row=(j&1)*n;
   for(let i=a,v=j*cols+a,k=row;i<=b;i++,v++,k++){
    const height=back?-f.top[v]-compression*(f.press?.[v]||0):f.top[v];
    X[k]=(i*dx+kx*height-x0)/hx;Y[k]=(j*dy+ky*height-y0)/hy;
    Z[k]=height;D[k]=(back?-1:1)*crossing(f,v);
    if(stencil)prior[k]=(back?-1:1)*crossing(stencil.base,v)
   }
   if(j===p)continue;
   for(let i=0;i<n-1;i++){
    const u=n-row+i,v=row+i;
    tri(u,u+1,v);tri(v+1,v,u+1)
   }
  }
 }
 // A face is tested at texel centres, but its antialiased cut and side
 // wall extend beyond the last opaque centre. Hide that fringe too, only
 // where there is actual paper in front and no visible ink on this sheet.
 // Keep this display-only expansion out of the editable hit mask.
 function coverRim(mask,depth,front,path,grid,x,y,x0,x1,y0,y1,pad){
  const {w,hx,hy}=grid;
  const reach=mask.slice();
  // A sloping cut projects the side wall along both axes at once.
  const adjacent=(k,i,d)=>reach[k]===d||(i>x0&&reach[k-1]===d)||(i+1<x1&&reach[k+1]===d);
  for(let pass=1;pass<=pad;pass++){
   let added=false;
   for(let j=y0;j<y1;j++){
    let start=-1;
    for(let i=x0,k=j*w+x0;i<=x1;i++,k++){
     if(i<x1&&!reach[k]&&depth[k]===-Infinity&&front[k]!==-Infinity&&
       (adjacent(k,i,pass)||(j>y0&&adjacent(k-w,i,pass))||(j+1<y1&&adjacent(k+w,i,pass)))){
      reach[k]=pass+1;added=true;
      if(start<0)start=i;
      continue
     }
     if(start>=0){
      path.rect(x+start*hx,y+j*hy,(i-start)*hx,hy);start=-1
     }
    }
   }
   if(!added)break
  }
 }
 function build(sheets,kx,ky,back){
  const regionBox=region(sheets);if(!regionBox)return null;
  const {l,r,t,b}=regionBox;
  // Scale the raster along the foreshortened axes. The cap bounds scratch
  // space even near an edge-on view or a large set of distant curls.
  const sx=Math.hypot(1,kx),sy=Math.hypot(1,ky/sx);
  // A flat area mask already has one coverage sample per print pixel.
  const precise=kx===0&&ky===0&&(r-l)*(b-t)<=1200000&&sheets.some(s=>s.f?.stencil);
  const step=precise?1:Math.max(.8,Math.sqrt((r-l)*(b-t)/(sx*sy*520000)));
  // Changing the blend width changes the first active mesh vertex.
  // Keep exact front/back masks on print pixels as those bounds move.
  const guard=sheets.some(s=>s.f?.blended)?5:1;
  const hx=step*sx,hy=step*sy,left=(precise?Math.floor(l):l)-hx*guard,top=(precise?Math.floor(t):t)-hy*guard;
  const w=Math.ceil((r-l)/hx)+2*guard,h=Math.ceil((b-t)/hy)+2*guard;
  const grid={hx,hy,w,h,left,top,kx,ky,back};
  const closest=new Float32Array(w*h).fill(-Infinity),raised=closest.slice();
  const depth=new Float32Array(w*h),bend=new Float32Array(w*h),cuts=new Map();
  for(const s of sheets){
   if(!s.used)continue;
   // Distant curls can make the shared grid almost as large as the card.
   // Clear and visit only this sheet's projected bounds, with a guard cell.
   const margin=s.f?.blended?guard:1;
   const x0=Math.max(0,Math.floor((s.l-left)/hx)-margin),x1=Math.min(w,Math.ceil((s.r-left)/hx)+margin);
   const y0=Math.max(0,Math.floor((s.t-top)/hy)-margin),y1=Math.min(h,Math.ceil((s.b-top)/hy)+margin);
   if(x0>=x1||y0>=y1)continue;
   for(let j=y0;j<y1;j++){
    depth.fill(-Infinity,j*w+x0,j*w+x1);bend.fill(0,j*w+x0,j*w+x1)
   }
   raster(s,grid,depth,bend);
   const x=left-s.x,y=top-s.y;
   let path,mask;
   for(let j=y0;j<y1;j++){
    let run=-1;
    for(let i=x0,k=j*w+x0;i<=x1;i++,k++){
     const z=i<x1?depth[k]:-Infinity;
     if(z!==-Infinity){
      const hidden=raised[k]>z+eps||(bend[k]<-eps&&closest[k]>z+eps);
      if(z>closest[k])closest[k]=z;
      if(bend[k]>eps&&z>raised[k])raised[k]=z;
      if(hidden){
       if(run<0)run=i;
       continue
      }
     }
     if(run<0)continue;
     if(!path){
      path=new Path2D();
      const pad=120*(1+Math.max(Math.abs(kx),Math.abs(ky)));
      path.rect(s.m.x-pad,s.m.y-pad,s.m.w+pad*2,s.m.h+pad*2);
      mask=new Uint8Array(w*h);cuts.set(s.i,{path,mask,x,y})
     }
     path.rect(x+run*hx,y+j*hy,(i-run)*hx,hy);
     mask.fill(1,j*w+run,k);
     run=-1
    }
   }
   if(mask&&s.f?.blended)coverRim(mask,depth,closest,path,grid,x,y,x0,x1,y0,y1,guard)
  }
  if(!cuts.size)return null;
  return {
   clip(c,i){const cut=cuts.get(i);if(cut)c.clip(cut.path,'evenodd')},
   hidden(i,x,y){
    const cut=cuts.get(i);if(!cut)return false;
    const u=Math.floor((x-cut.x)/hx),v=Math.floor((y-cut.y)/hy);
    return u>=0&&v>=0&&u<w&&v<h&&!!cut.mask[u+v*w]
   }
  }
 }
 function resolve(surfaces,{stepX,stepY,back}){
  if(surfaces.length<2||!surfaces.some(s=>s.m.field?.curl&&!s.raw))return null;
  if(!Number.isFinite(stepX+stepY))return null;
  // Keep one view only. Zoom, pan and hover all share a projection.
  const keys=[stepX,stepY,!!back];
  for(const {m,l,i,x,y,z,raw} of surfaces){
   keys.push(i,m.tex,m.field,m.field?.version,m.field?.top,m.field?.curl,x,y,z,raw,Depth.bulk(l))
  }
  if(memo&&memo.keys.length===keys.length&&keys.every((v,i)=>v===memo.keys[i]))return memo.result;
  const sheets=surfaces.map(s=>describe(s,stepX,stepY,back));
  const result=build(sheets,stepX,stepY,back);
  memo={keys,result};return result
 }
 return Object.freeze({resolve})
})();
