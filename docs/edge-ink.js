'use strict';
// All wall colours and brush points live in the print's pixel coordinates.
// Never alter the printed texture, the height field or the adhesive material.
const EdgeInk=(()=>{
 const masks=new WeakMap(),charts=new WeakMap();
 const {min,max,floor,round}=Math;
 const hex=n=>'#'+n.toString(16).padStart(6,'0');
 const unpack=s=>parseInt(s.slice(1),16);
 const pack=(r,g,b)=>(round(r)<<16)|(round(g)<<8)|round(b);
 const tile=12;
 // Each segment starts at a lattice corner. A hole winds in the opposite
 // direction from an outside edge, so its sample still comes from paper.
 function contour(tex){
  const prev=masks.get(tex);if(prev)return prev;
  const w=tex.width,h=tex.height,a=tex.getContext('2d').getImageData(0,0,w,h).data;
  const segments=[];
  for(let y=0;y<=h&&segments.length<320000;y++){
   let left=false;
   for(let x=0,j=y*w*4+3;x<=w;x++,j+=4){
    const solid=y<h&&x<w&&a[j]>=96;
    if(solid!==left)segments.push(x,y,0,solid?-1:1);
    if(x<w&&solid!==(y>0&&a[j-w*4]>=96))segments.push(x,y,1,solid?-1:1);
    left=solid
   }
  }
  const data=new Int16Array(segments);masks.set(tex,data);return data
 }
 function chart(tex){
  const data=contour(tex),old=charts.get(data);if(old)return old;
  const n=data.length/4,X=new Float32Array(n),Y=new Float32Array(n);
  const cols=floor(tex.width/tile)+1,rows=floor(tex.height/tile)+1;
  const cells=new Array(cols*rows);
  for(let k=0,i=0;k<n;k++,i+=4){
   const x=X[k]=data[i]+data[i+2]*.5,y=Y[k]=data[i+1]+(1-data[i+2])*.5;
   (cells[floor(x/tile)+cols*floor(y/tile)]??=[]).push(k)
  }
  const map={X,Y,cols,rows,cells,contour:data,n};
  charts.set(data,map);return map
 }
 // The narrower contours of inset spacers, and the sub-pixel vertices of
 // the GLB, both use the closest point on the original cut.
 function nearest(map,x,y){
  const {cells,cols,rows,X,Y}=map;
  const a=floor(x/tile),b=floor(y/tile);
  let id=-1,best=Infinity;
  for(let d=1;d<=max(cols,rows)+1;d*=2){
   for(let j=max(0,b-d);j<=min(rows-1,b+d);j++)
    for(let i=max(0,a-d);i<=min(cols-1,a+d);i++){
     const list=cells[i+j*cols];if(!list)continue;
     for(const k of list){
      const v=(x-X[k])**2+(y-Y[k])**2;
      if(v<best){id=k;best=v}
     }
    }
   if(best<=(d*tile)**2)break
  }
  return id
 }
 function sample(paint,x,y){
  if(typeof paint==='string')return unpack(paint);
  const i=3*nearest(paint.map,x,y),c=paint.rgb;
  return i<0?0:pack(c[i],c[i+1],c[i+2])
 }
 function match(tex,map){
  if(map.match)return map.match;
  const {width:w,height:h}=tex,a=tex.getContext('2d').getImageData(0,0,w,h).data;
  const {n,contour:c}=map,out=new Uint8Array(3*n);
  for(let i=0,k=0;k<n;i+=4,k++){
   const hor=c[i+2],sign=c[i+3],nx=hor?0:-sign,ny=hor?-sign:0;
   const x=c[i]-(nx<0?1:0),y=c[i+1]-(ny<0?1:0);
   let R=0,G=0,B=0,W=0;
   // Bias toward the print immediately inside the edge. Alpha weighting
   // avoids pale fringes. Don't sample through a thin strip into a neighbour.
   for(let j=-1;j<=1;j++)for(let d=0;d<6;d++){
    const u=x+nx*d+hor*j,v=y+ny*d+(1-hor)*j;
    if(u<0||u>=w||v<0||v>=h)break;
    const f=(v*w+u)*4,alpha=a[f+3];if(alpha<96)break;
    const weight=alpha*(j===0?2:1)*(d===0?1:6-d);
    R+=a[f]*weight;G+=a[f+1]*weight;B+=a[f+2]*weight;W+=weight
   }
   out[3*k]=round(R/W);out[3*k+1]=round(G/W);out[3*k+2]=round(B/W)
  }
  return map.match=out
 }
 function solid(n,tint){
  const c=unpack(tint),rgb=new Uint8Array(n*3);
  for(let i=0;i<rgb.length;i+=3){rgb[i]=c>>16;rgb[i+1]=c>>8;rgb[i+2]=c}
  return rgb
 }
 // Paint once per gesture (including when a brush backtracks). The spatial
 // index limits replay to contour points under the stroke, not the full face.
 function draw(map,ink,extra,strokes){
  const {X,Y,cells,n,cols,rows}=map;
  const visited=new Uint32Array(n);let id=0;
  for(const op of strokes){
   const r=op.radius,points=op.points,c=unpack(op.color),a=op.opacity??1;
   if(!points.length||!a)continue;
   id++;
   const R=(c>>16)*a,G=(c>>8&255)*a,B=(c&255)*a;
   function blend(dst,i){
    dst[i]=round(dst[i]*(1-a)+R);dst[i+1]=round(dst[i+1]*(1-a)+G);dst[i+2]=round(dst[i+2]*(1-a)+B)
   }
   let [x,y]=points[0];
   for(const [u,v] of points){
    const dx=u-x,dy=v-y,ll=dx*dx+dy*dy;
    const x0=max(0,floor((min(x,u)-r)/tile)),x1=min(cols-1,floor((max(x,u)+r)/tile));
    const y0=max(0,floor((min(y,v)-r)/tile)),y1=min(rows-1,floor((max(y,v)+r)/tile));
    for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
     const cell=cells[i+j*cols];if(!cell)continue;
     for(const k of cell){
      if(visited[k]===id)continue;
      const xx=X[k]-x,yy=Y[k]-y,t=ll?max(0,min(1,(xx*dx+yy*dy)/ll)):0;
      if((xx-t*dx)**2+(yy-t*dy)**2>r*r)continue;
      visited[k]=id;blend(ink,k*3);if(extra)blend(extra,k*3)
     }
    }
    x=u;y=v
   }
  }
 }
 const adhesive={black:'#1f2021',foam:'#f2eedf',tape:'#e8d6ad',paste:'#d6e5dd',spacer:'#373535'};
 function bind(m,l,previous){
  const tint=m.edgeTint,active=l.edgeMatch||l.edgeSupports;
  if(!l.edgeMatch&&!l.edgeStrokes?.length){
   m.edgePaint=tint;m.supportInk=active?tint:null;
   return
  }
  const basis=active?null:adhesive[l.bond]||adhesive.spacer;
  const key=JSON.stringify([l.edgeMatch,tint,basis,l.edgeStrokes]);
  m.wallKey=key;
  if(previous?.wallKey===key&&previous.tex===m.tex){
   m.edgePaint=previous.edgePaint;m.supportInk=previous.supportInk;return
  }
  const map=chart(m.tex),rgb=l.edgeMatch?match(m.tex,map).slice():solid(map.n,tint);
  const extra=basis?solid(map.n,basis):null;
  if(l.edgeStrokes?.length)draw(map,rgb,extra,l.edgeStrokes);
  m.edgePaint={contour:map.contour,rgb,map,automatic:!!l.edgeMatch&&!l.edgeStrokes?.length};
  m.supportInk=extra?{contour:map.contour,rgb:extra,map}:m.edgePaint
 }
 // Skip the silhouettes in front of a selected edge, including holes and
 // curved surfaces. The stored rasters use the same projection as the desk.
 function covered(st,l,x,y){
  let above=false;
  for(const [id,p] of st.ports){
   if(id===l.id){above=true;continue}
   if(!above)continue;
   const m=(st.back?st.rearSprites:st.viewSprites||st.sprites).get(id);
   if(!m)continue;
   const view=p.raster?.view;
   const v=(y-p.f)/p.d,u=(x-p.e-p.c*v)/p.a;
   if(st.weave?.hidden(p.index,u,v))continue;
   const a=p.raster?.direct?(st.back?-1:1)*(x-p.e-p.a*m.x-p.c*m.y)/st.unit:u-m.x;
   const b=p.raster?.direct?(y-p.f-p.d*m.y)/st.unit:v-m.y;
   if(Pieces.pick(view?.canvas||m.tex,a-(view?.x||0),b-(view?.y||0),view||m.tex))return true
  }
  return false
 }
 // Return the nearest material point, not a ray through the layer below.
 // A single brush stroke spans the thickness of the wall it touches.
 function hit(st,l,x,y,maxDistance=12){
  const p=l&&st.ports.get(l.id);if(!p||st.compare)return null;
  const paper=st.viewSprites?.get(l.id)||st.sprite(l),m=st.back?st.rearSprites.get(l.id):paper;
  if(!m)return null;
  const map=chart(paper.tex),{X,Y,n,contour:c}=map;
  if(!n)return null;
  const t=Depth.bulk(l,st),sign=st.back?-1:1;
  const vx=st.unit*Math.sin(st.yaw)*Math.cos(st.pitch),vy=-st.unit*sign*Math.sin(st.pitch);
  const ox=p.e+p.a*m.x+p.c*m.y,oy=p.f+p.d*m.y;
  const dx=-(vx-p.c*vy/p.d)/p.a,dy=-vy/p.d;
  const drop=(m.field ? .82:l.id==='base'?1:.55)*max(0,1-1.2*Math.hypot(dx,dy));
  const wx=-vx+p.c*drop,wy=-vy+p.d*drop;
  let best=maxDistance**2,result=null;
  function ray(k,ax,ay,bx,by){
   const len=bx*bx+by*by,q=len?max(0,min(1,((x-ax)*bx+(y-ay)*by)/len)):0;
   const sx=ax+q*bx,sy=ay+q*by,d=(x-sx)**2+(y-sy)**2;
   if(d>best)return;
   const v=(sy-p.f)/p.d,u=(sx-p.e-p.c*v)/p.a;
   if(st.weave?.hidden(p.index,u,v))return;
   if(covered(st,l,sx,sy))return;
   best=d;result={x:X[k],y:Y[k],screen:[sx,sy],distance:Math.sqrt(d)}
  }
  const press=m.field?.press&&{...m,field:{...m.field,top:m.field.press}};
  for(let k=0;k<n;k++){
   const x=X[k],y=Y[k],u=x+m.x,v=y+m.y;
   const z=m.field?st.heightAt(m,u,v):0;
   // The hidden edge remains paintable from a front-on view. A tilted
   // view only gets an extended pick area on the facing side of the cut.
   const side=(c[k*4+2]?dy+drop:dx)*c[k*4+3];
   const depth=side<=0?0:press?t*(1-(m.field.instant?.999:.99)*st.heightAt(press,u,v)):t;
   ray(k,ox+p.a*x+p.c*y+vx*z,oy+p.d*y+vy*z,wx*depth,wy*depth)
  }
  // A foam spacer is narrower than the paper and can be much taller.
  // Its projected visible surface maps back to the nearest paper contour.
  if(p.edgePads)for(const a of p.edgePads){
   for(let i=0;i<a.length-4;i+=4){
    const tx=a[i+4]-a[i],ty=a[i+5]-a[i+1];
    if(ty*dx-tx*dy<=0)continue;
    const count=max(1,Math.ceil(Math.hypot(tx,ty)*st.unit/2));
    for(let j=0;j<count;j++){
     const q=(j+.5)/count,u=a[i]+q*tx,v=a[i+1]+q*ty;
     const z=(a[i+2]+q*(a[i+6]-a[i+2]))*sign-(st.back?t:0);
     const dz=(a[i+3]-a[i+2]+q*(a[i+7]-a[i+3]-a[i+6]+a[i+2]))*sign;
     const ax=ox+p.a*u+p.c*v+vx*z,ay=oy+p.d*v+vy*z,bx=vx*dz,by=vy*dz;
     if(x<ax+min(0,bx)-maxDistance||x>ax+max(0,bx)+maxDistance||
        y<ay+min(0,by)-maxDistance||y>ay+max(0,by)+maxDistance)continue;
     const k=nearest(map,u,v);if(k>=0)ray(k,ax,ay,bx,by)
    }
   }
  }
  return result
 }
 return Object.freeze({contour,sample,bind,hit,hex})
})();
