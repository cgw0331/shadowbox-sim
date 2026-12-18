'use strict';
// Work in the shared print plane. A stroke changes only the visible ink on
// either side of the selected contact. Keep source textures, alpha, depth
// grids and all other sheets intact. The saved document only stores strokes.
const SeamInk=(()=>{
 const regions=new WeakMap();
 function decode(m){
  let a=regions.get(m);
  if(!a){a=new Uint8Array(m.w*m.h);Recut.decode(m.data,a,0,1);regions.set(m,a)}
  return a
 }
 function patch(a,b,op,stroke){
  const m=op.region,r=stroke.radius,p=stroke.points;
  if(!m||!p.length)return;
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const [u,v] of p){x0=Math.min(x0,u);x1=Math.max(x1,u);y0=Math.min(y0,v);y1=Math.max(y1,v)}
  const reach=Math.max(2,Math.min(15,Math.ceil(r*.58))),pad=reach+2;
  const x=Math.max(m.x-pad,Math.floor(x0-r)-pad),y=Math.max(m.y-pad,Math.floor(y0-r)-pad);
  const w=Math.min(m.x+m.w+pad,Math.ceil(x1+r)+pad)-x,h=Math.min(m.y+m.h+pad,Math.ceil(y1+r)+pad)-y;
  if(w<=0||h<=0)return;
  const dx=Math.floor(a.x-b.x+.5),dy=Math.floor(a.y-b.y+.5);
  const c=surface(w,h).getContext('2d',{willReadFrequently:true});
  c.translate(-x,-y);c.lineCap=c.lineJoin='round';
  c.beginPath();for(const q of p)c.lineTo(...q);
  // Five concentric passes make taps and slow or fast strokes equally soft.
  for(let i=5;i>0;i--){
   const radius=r*i/5;
   c.fillStyle=c.strokeStyle='rgba(255,255,255,'+(.14+(5-i)*.16)+')';
   if(p.length===1){c.beginPath();c.arc(p[0][0],p[0][1],radius,0,TAU);c.fill()}
   else{c.lineWidth=2*radius;c.stroke()}
  }
  const ink=c.getImageData(0,0,w,h).data;
  const contact=decode(m),upper=Pieces.mapFor(a.tex),lower=Pieces.mapFor(b.tex);
  const paper=(mask,u,v)=>u>=0&&u<mask.w&&v>=0&&v<mask.h&&mask.a[u+v*mask.w]>=96;
  // 1 = visible upper. 2 = visible receiver. 3 = receiver over tucked ink.
  const owner=new Uint8Array(w*h),dist=new Uint8Array(w*h).fill(255);
  let touched=false;
  for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
   const u=x+i,v=y+j,tx=u-m.x,ty=v-m.y,under=paper(lower,u+dx,v+dy);
   const tab=under&&tx>=0&&tx<m.w&&ty>=0&&ty<m.h&&contact[ty*m.w+tx]>=96;
   owner[k]=paper(upper,u,v)?(tab?3:1):(under?2:0)
  }
  // Only a real change of visible sheet at this lock starts a blend.
  // Empty cuts stop the flood, even when the brush is much wider.
  const queue=new Int32Array(w*h);let end=0;
  function add(k,d){
   if(!owner[k]||dist[k]!==255)return;
   dist[k]=d;queue[end++]=k;
   if(ink[k*4+3]&&d===0)touched=true
  }
  for(let k=0;k<owner.length;k++){
   if(owner[k]!==3)continue;
   for(const v of [k-1,k+1,k-w,k+w]){
    if(v===k-1&&!(k%w)||v===k+1&&k%w===w-1)continue;
    if(owner[v]===1){add(k,0);add(v,0)}
   }
  }
  if(!touched)return;
  for(let i=0;i<end;i++){
   const k=queue[i],d=dist[k]+1;
   if(d>=reach)continue;
   if(k%w)add(k-1,d);
   if(k%w<w-1)add(k+1,d);
   if(k>=w)add(k-w,d);
   if(k+w<w*h)add(k+w,d)
  }
  return {x,y,w,h,dx,dy,owner,dist,reach,ink,queue,end}
 }
 function at(l,m){return {x:m.x+l.x,y:m.y+l.y,tex:m.tex}}
 function touches(l,lower,op,stroke){return !!patch(at(l,S.sprite(l)),at(lower,S.sprite(lower)),op,stroke)}
 function copy(tex){
  const canvas=surface(tex.width,tex.height);
  canvas.getContext('2d',{willReadFrequently:true}).drawImage(tex,0,0);
  return canvas
 }
 function stain(a,b,op,strokes){
  let top,bottom,shade;
  for(const stroke of strokes){
   const data=patch(a,b,op,stroke);if(!data)continue;
   const {x,y,w,h,dx,dy,owner,dist,reach,ink,queue,end}=data;
   top??=copy(a.tex);bottom??=copy(b.tex);
   const A=top.getContext('2d'),B=bottom.getContext('2d');
   const u=A.getImageData(x,y,w,h),v=B.getImageData(x+dx,y+dy,w,h);
   const pixels=new Uint8ClampedArray(w*h*3);
   for(let n=0;n<end;n++){
    const k=queue[n],face=owner[k]===1?u.data:v.data;
    for(let t=0;t<3;t++)pixels[k*3+t]=face[k*4+t]
   }
   const p=stroke.points,du=p.at(-1)[0]-p[0][0],dv=p.at(-1)[1]-p[0][1];
   const scale=1/Math.max(1,Math.hypot(du,dv)),vx=du*scale,vy=dv*scale;
   const radius=Math.max(1,Math.round(reach*.72));
   // Mix a small, normalized circular neighbourhood. Give the ink just
   // behind the moving fingertip more weight so a pass carries pigment.
   const samples=[];
   for(let j=-radius;j<=radius;j++)for(let i=-radius;i<=radius;i++){
    const weight=1-(i*i+j*j)/((radius+.5)**2);
    if(weight>0)samples.push([i,j,weight*(1-.89*(vx*i+vy*j)/radius)])
   }
   const soft=surface(w,h),sc=soft.getContext('2d'),fade=sc.createImageData(w,h);
   for(let n=0;n<end;n++){
    const k=queue[n],alpha=ink[k*4+3]/255;if(!alpha)continue;
    const col=k%w,row=(k-col)/w,d=dist[k]/reach;
    const power=alpha*stroke.force*(1-d*d*(3-2*d));
    let sum=0,R=0,G=0,B=0;
    for(const [i,j,weight] of samples){
     if(i+col<0||i+col>=w||j+row<0||j+row>=h)continue;
     const other=k+i+j*w;if(dist[other]===255)continue;
     R+=pixels[other*3]*weight;G+=pixels[other*3+1]*weight;B+=pixels[other*3+2]*weight;sum+=weight
    }
    if(!sum)continue;
    const out=owner[k]===1?u.data:v.data;
    out[4*k]+=(R/sum-out[4*k])*power;out[4*k+1]+=(G/sum-out[4*k+1])*power;out[4*k+2]+=(B/sum-out[4*k+2])*power;
    fade.data[k*4+3]=Math.round(255*power)
   }
   A.putImageData(u,x,y);B.putImageData(v,x+dx,y+dy);
   sc.putImageData(fade,0,0);
   shade??=a.shade?copy(a.shade):surface(top.width,top.height);
   shade.getContext('2d').drawImage(soft,x,y)
  }
  return top?{top,bottom,shade}:null
 }
 function combine(layers,sprites){
  for(let i=1;i<layers.length;i++){
   const l=layers[i];
   for(const op of l.ops||[]){
    if(!op.rubs?.length||!op.region)continue;
    const j=layers.findIndex(p=>p.id===op.targetId);if(j<0||j>=i)continue;
    const a=sprites[i],b=sprites[j];
    const result=stain({...at(l,a),shade:a.rubShade},at(layers[j],b),op,op.rubs);
    if(result){
     sprites[i]={...a,tex:result.top,rubShade:result.shade,front:null};
     sprites[j]={...b,tex:result.bottom,front:null}
    }
   }
  }
 }
 function preview(surfaces,g){
  const a=surfaces.find(s=>s.l===g.l),b=surfaces.find(s=>s.l===g.lower);
  if(!a||!b)return;
  if(g.sampleCount!==g.points.length){
   g.sampleCount=g.points.length;
   g.mix=stain(at(a.l,a.m),at(b.l,b.m),g.op,[g.rub])
  }
  if(g.mix){a.m={...a.m,tex:g.mix.top};b.m={...b.m,tex:g.mix.bottom}}
 }
 return {touches,combine,preview}
})();
