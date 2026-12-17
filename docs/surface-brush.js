'use strict';
// A view stroke is first projected onto the paper as it was on pointer-down.
// Store only its local footprint. Subsequent camera changes, sculpting and
// re-cutting cannot drag the paint, or cause it to jump to another sheet.
const SurfaceBrush=(()=>{
 const decoded=new WeakMap();
 function bytes(mask){
  let b=decoded.get(mask);
  if(!b){b=new Uint8Array(mask.w*mask.h);Recut.decode(mask.data,b,0,1);decoded.set(mask,b)}
  return b
 }
 function pigment(c,mask,removed){
  const {x,y,w,h}=mask,alpha=bytes(mask);
  const ink=surface(w,h),c2=ink.getContext('2d');
  const im=c2.createImageData(w,h),n=parseInt(c.fillStyle.slice(1),16);
  for(let i=0,j=0;i<alpha.length;i++,j+=4){
   im.data[j]=n>>16;im.data[j+1]=(n>>8)&255;im.data[j+2]=n&255;im.data[j+3]=alpha[i]
  }
  c2.putImageData(im,0,0);
  if(removed){c2.globalCompositeOperation='destination-out';c2.drawImage(removed,-x,-y)}
  c.drawImage(ink,x,y)
 }
 function pressure(grid,mask,weights){
  // Relief masks are sampled at the very same lattice nodes as the height mesh.
  const alpha=bytes(mask),{x,y,w,h}=mask;
  const x0=Math.max(x,0),y0=Math.max(y,0),x1=Math.min(x+w-1,grid.cols-1),y1=Math.min(y+h-1,grid.rows-1);
  for(let v=y0;v<=y1;v++)for(let u=x0;u<=x1;u++)
   weights[v*grid.cols+u]=alpha[(v-y)*w+u-x]/255;
  return {x0,x1,y0,y1}
 }
 function covers(id,ox,oy,s){
  // Collect opaque surfaces in front of the initial hit. Test them in their
  // own rendered coordinates, including holes and projected relief.
  const list=[],parts=new Map(Assembly.all().map(l=>[l.id,l]));
  let above=false;
  for(const [key,p] of S.ports){
   if(key===id){above=true;continue}
   if(!above)continue;
   const l=parts.get(key);if(!l)continue;
   const m=S.back?S.rearSprites.get(key):S.viewSprites?.get(key)||S.sprite(l);if(!m)continue;
   const sign=S.back?-1:1;
   // Reuse the visible raster, including the direct side-on view. Rebuilding
   // this in an unprojected plane near 90 degrees can allocate a huge canvas.
   const view=p.raster?.view;
   const visible=S.weave&&((weave,index)=>(U,V)=>{
    const v=(oy+s*V-p.f)/p.d,u=(ox+s*U-p.e-p.c*v)/p.a;
    return !weave.hidden(index,u,v)
   })(S.weave,p.index);
   if(p.raster?.direct){
    const tx=sign*(ox-p.e-p.a*m.x-p.c*m.y)/s-view.x;
    const ty=(oy-p.f-p.d*m.y)/s-view.y;
    list.push({visible,view,tex:view.canvas,ax:sign,ay:0,by:1,tx,ty});
    continue
   }
   const tex=view?.canvas||m.tex;
   const dx=m.x+(view?.x||0),dy=m.y+(view?.y||0);
   const ax=s/p.a,ay=-s*p.c/p.d/p.a,by=s/p.d;
   const tx=(ox-p.e-p.c*(oy-p.f)/p.d)/p.a-dx,ty=(oy-p.f)/p.d-dy;
   list.push({visible,view,tex,ax,ay,by,tx,ty})
  }
  return list
 }
 function begin(g){
  if(!['press','paint'].includes(tool))return;
  const id=g.l.id,p=S.ports.get(id);
  if(!p)return;
  const s=S.unit,a=p.a/s,c=p.c/s,d=p.d/s;
  const m=S.back?S.rearSprites.get(id):S.viewSprites?.get(id)||S.sprite(g.l);
  if(!m)return;
  const ox=p.e+p.a*m.x+p.c*m.y,oy=p.f+p.d*m.y;
  const blockers=covers(id,ox,oy,s);
  if(!blockers.length&&!S.yaw&&!S.pitch&&!S.weave)return;
  const press=tool==='press',step=press?Math.max(1,Math.max(m.w,m.h)/456):1;
  const nx=Math.ceil(m.w/step),ny=Math.ceil(m.h/step);
  const dx=m.w/nx,dy=m.h/ny,w=press?nx+1:nx,h=press?ny+1:ny;
  const px=Math.sin(S.yaw)*Math.cos(S.pitch),py=(S.back?1:-1)*Math.sin(S.pitch);
  const kx=(px-c*py/d)/a,ky=py/d;
  const radius=press?Math.max(step*1.9,g.op.radius+.35*step):g.op.radius;
  const r=radius+1,[low,high]=m.range||[0,0];
  g.trace={m,press,weave:S.weave,index:p.index,blockers,ox,oy,radius,w,h,s,dx,dy,a,c,d,px,py,kx,ky,
   rx:r*(1+Math.abs(c/d))/Math.abs(a),ry:r/d,
   left:Math.min(kx*low,kx*high),right:Math.max(kx*low,kx*high),
   top:Math.min(ky*low,ky*high),bottom:Math.max(ky*low,ky*high),
   x0:w,y0:h,x1:-1,y1:-1,field:new Uint8Array(w*h)};
  if(press&&g.op.mode!=='unpress')g.op.force*=Math.pow(Math.max(.12,Math.abs(a*d)),.38)
 }
 function extend(g,x,y){
  const t=g.trace;
  const {m,press,blockers,ox,oy,radius:r,w,h,s,dx,dy,a,c,d,px,py,field}=t;
  const bx=(x-ox)/s,by=(y-oy)/s,ax=t.lastX??bx,ay=t.lastY??by;
  t.lastX=bx;t.lastY=by;
  const vx=bx-ax,vy=by-ay,l2=vx*vx+vy*vy;
  const u=(ax-c*ay/d)/a,v=ay/d,u1=(bx-c*by/d)/a,v1=by/d;
  const x0=Math.max(0,Math.floor((Math.min(u,u1)-t.rx-t.right)/dx));
  const x1=Math.min(w-1,Math.ceil((Math.max(u,u1)+t.rx-t.left)/dx));
  const y0=Math.max(0,Math.floor((Math.min(v,v1)-t.ry-t.bottom)/dy));
  const y1=Math.min(h-1,Math.ceil((Math.max(v,v1)+t.ry-t.top)/dy));
  const offset=press?0:.5,rr=(r+.5)**2;
  // At steep angles a relief can fold back over itself. For each projected
  // cell keep the highest material sample on the camera side.
  const folded=m.field&&Math.hypot(t.kx,t.ky)>.35;
  const unit=press?Math.max(dx,dy):1;
  const minX=Math.min(ax,bx)-r-2,minY=Math.min(ay,by)-r-2;
  const cols=Math.ceil((Math.abs(vx)+2*r+5)/unit),rows=Math.ceil((Math.abs(vy)+2*r+5)/unit);
  const zbuf=folded&&cols*rows<5000000?new Float32Array(cols*rows).fill(-Infinity):null;
  const slack=1.8*unit/Math.max(.05,Math.abs(a*d));
  let any=false;
  for(let pass=zbuf?0:1;pass<2;pass++){
   for(let j=y0;j<=y1;j++){
    const Y=(j+offset)*dy;
    pixels:for(let i=x0,k=j*w+x0;i<=x1;i++,k++){
     const X=(i+offset)*dx;
     const z=m.field?S.heightAt(m,X+m.x,Y+m.y):0;
     const U=a*X+c*Y+px*z,V=d*Y+py*z;
     const f=l2?clamp(((U-ax)*vx+(V-ay)*vy)/l2,0,1):0;
     const dist=(U-ax-f*vx)**2+(V-ay-f*vy)**2;
     if(dist>=rr)continue;
     if(zbuf){
      const cell=Math.floor((U-minX)/unit)+Math.floor((V-minY)/unit)*cols;
      if(!pass){
       if(z>zbuf[cell]&&Pieces.pick(m.tex,X,Y))zbuf[cell]=z;
       continue
      }
      if(z<zbuf[cell]-slack)continue;
      // Suppress the rear-facing slope even between sampling bins.
      const dzx=S.heightAt(m,m.x+X+.5,m.y+Y)-S.heightAt(m,m.x+X-.5,m.y+Y);
      const dzy=S.heightAt(m,m.x+X,m.y+Y+.5)-S.heightAt(m,m.x+X,m.y+Y-.5);
      if(1+t.kx*dzx+t.ky*dzy<=0)continue
     }
     const value=Math.round(255*(press?1-dist/(r*r):Math.min(1,r+.5-Math.sqrt(dist))));
     if(value<=field[k])continue;
     if(!press&&!Pieces.pick(m.tex,X,Y))continue;
     if(t.weave&&t.weave.hidden(t.index,m.x+X+t.kx*z,m.y+Y+t.ky*z))continue;
     for(const b of blockers)if(Pieces.pick(b.tex,b.ax*U+b.ay*V+b.tx,b.by*V+b.ty,b.view)&&(!b.visible||b.visible(U,V)))continue pixels;
     field[k]=value;any=true;
     if(i<t.x0)t.x0=i;if(i>t.x1)t.x1=i;if(j<t.y0)t.y0=j;if(j>t.y1)t.y1=j
    }
   }
  }
  if(any||!g.op.mask){
   const x=any?t.x0:0,y=any?t.y0:0,width=any?t.x1-x+1:1,height=any?t.y1-y+1:1;
   const mask=g.op.mask={x,y,w:width,h:height,data:''};
   const crop=new Uint8Array(width*height);
   for(let j=0;j<height;j++)crop.set(field.subarray((y+j)*w+x,(y+j)*w+x+width),j*width);
   decoded.set(mask,crop)
  }
 }
 function finish(g){
  if(!g.trace)return;
  const mask=g.op.mask;
  if(mask)mask.data=Recut.encode(bytes(mask));
  g.trace=null
 }
 return {begin,extend,finish,pressure,pigment}
})();
