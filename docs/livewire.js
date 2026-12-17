'use strict';
// Live wire for free cutting. All points are [x,y] in the original image.
// The graph sits on pixel boundaries, so a vertical edge after pixel 17 is x=18.
const LiveWire=(()=>{
 const clamp=(v,a,b)=>v<a?a:v>b?b:v;
 const DX=[1,1,0,-1,-1,-1,0,1],DY=[0,1,1,1,0,-1,-1,-1];
 const lengths=[1,Math.SQRT2,1,Math.SQRT2,1,Math.SQRT2,1,Math.SQRT2];
 const bends=[0,.024,.09,.23,.5,.23,.09,.024];

 function prepare(rgba,w,h){
  const n=w*h,stride=w*4,mag=new Uint8Array(n),edge=new Uint8Array(n);
  const nx=new Int8Array(n),ny=new Int8Array(n);
  let src=rgba;
  // Ignore hidden colors under transparent pixels; treat alpha itself as a
  // fourth contrast channel. Color edges of equal brightness are also valid.
  for(let i=3;i<n*4;i+=4)if(rgba[i]!==255){
   src=new Uint8ClampedArray(rgba);
   for(let j=i;j<n*4;j+=4)if(src[j]!==255){
    const a=src[j]/255;src[j-3]*=a;src[j-2]*=a;src[j-1]*=a;
   }
   break
  }
  // Separable [1 2 1] filtering suppresses grain before computing gradients.
  // Only the last two rows are needed. Keep normals quantized for CPU/cache.
  const buf=new Uint16Array(stride);
  let prev=new Uint8Array(stride),line=new Uint8Array(stride);
  for(let y=0;y<h;y++){
   const row=y*stride,above=Math.max(0,row-stride),below=Math.min((h-1)*stride,row+stride);
   for(let i=0;i<stride;i++)buf[i]=src[above+i]+2*src[row+i]+src[below+i];
   for(let i=0;i<stride;i++)line[i]=(buf[i<4?i:i-4]+2*buf[i]+buf[i+4<stride?i+4:i]+8)>>4;
   if(y)for(let x=1,k=y*w+1;x<w;x++,k++){
    let gx=0,gy=0,power=0;
    for(let c=x*4;c<x*4+4;c++){
     const d=line[c]-prev[c-4],e=prev[c]-line[c-4],a=d+e,b=d-e,q=a*a+b*b;
     if(q>power){gx=a;gy=b;power=q}
    }
    if(power<25)continue;
    const m=Math.sqrt(power),inv=127/m;
    mag[k]=Math.min(255,m);nx[k]=Math.round(gx*inv);ny[k]=Math.round(gy*inv)
   }
   const t=prev;prev=line;line=t
  }
  // Favor the crest, not the shoulders of a blurred boundary.
  for(let y=1;y<h;y++)for(let x=1,i=y*w+1;x<w;x++,i++){
   const m=mag[i];if(!m)continue;
   const ux=nx[i],uy=ny[i],ax=Math.abs(ux),ay=Math.abs(uy);
   const step=ax>2.414*ay?1:ay>2.414*ax?w:ux*uy<0?w-1:w+1;
   const peak=Math.max(m,mag[i-step]||0,mag[i+step]||0);
   const q=(m-4)*(m-4),ridge=m===peak?1:.43+.46*m/peak;
   edge[i]=Math.round(255*ridge*q/(q+205))
  }
  const root={w,h,edge,nx,ny,step:1};
  // Build this once on image import rather than while a pointer is moving.
  for(let g=root;g.w*g.w+g.h*g.h>90000;g=coarser(g)){}
  return root
 }

 function snap(p,x,y,radius=10){
  const {w,h,edge}=p,r=Math.max(0,+radius||0);
  x=clamp(x,0,w);y=clamp(y,0,h);
  if(!r)return [x,y];
  const l=Math.max(0,Math.ceil(x-r)),t=Math.max(0,Math.ceil(y-r));
  const b=Math.min(h-1,Math.floor(y+r)),right=Math.min(w-1,Math.floor(x+r));
  let best=41,px=x,py=y;
  for(let j=t;j<=b;j++)for(let i=l;i<=right;i++){
   const d2=((j-y)*(j-y)+(i-x)*(i-x))/(r*r);
   if(d2>1)continue;
   const q=edge[j*w+i]*(1-.71*d2);
   if(q>best){best=q;px=i;py=j}
  }
  return [px,py]
 }

 // Max-pool the crest and its tangent instead of blurring thin boundaries.
 function coarser(p){
  if(p.coarse)return p.coarse;
  const w=(p.w+1)>>1,h=(p.h+1)>>1,n=w*h;
  const edge=new Uint8Array(n),nx=new Int8Array(n),ny=new Int8Array(n);
  for(let y=0,i=0;y<p.h;y++)for(let x=0;x<p.w;x++,i++){
   const k=(y>>1)*w+(x>>1);
   if(p.edge[i]>edge[k]){edge[k]=p.edge[i];nx[k]=p.nx[i];ny[k]=p.ny[i]}
  }
  return p.coarse={w,h,nx,ny,edge,step:p.step*2}
 }

 function workspace(p,n){
  if(!p.work||p.work.size<n){
   const size=Math.max(2048,Math.ceil(n*1.28));
   p.work={size,heap:new Int32Array(size+1),pos:new Int32Array(size),
    cost:new Float32Array(size),rank:new Float32Array(size),dir:new Int8Array(size)}
  }
  p.work.pos.fill(0,0,n);
  return p.work
 }

 // Douglas-Peucker simplification keeps vertices on corners while eliminating
 // staircase noise along curves. Anchors are never shifted.
 function simplify(points,eps){
  const last=points.length-1,keep=new Uint8Array(last+1),todo=[0,last];
  keep[0]=keep[last]=1;
  while(todo.length){
   const hi=todo.pop(),lo=todo.pop();
   const [x,y]=points[lo],dx=points[hi][0]-x,dy=points[hi][1]-y;
   const inv=1/(dx*dx+dy*dy||1);
   let max=eps*eps,j=0;
   for(let i=lo+1;i<hi;i++){
    const a=points[i][0]-x,b=points[i][1]-y,t=clamp((a*dx+b*dy)*inv,0,1);
    const dd=(a-t*dx)**2+(b-t*dy)**2;
    if(dd>max){max=dd;j=i}
   }
   if(j){keep[j]=1;todo.push(lo,j,j,hi)}
  }
  return points.filter((_,i)=>keep[i])
 }

 function path(p,pointA,pointB,strength=65){
  const [x0,y0]=pointA,[x1,y1]=pointB,D=Math.hypot(x1-x0,y1-y0);
  const straight=[[x0,y0],[x1,y1]],s=clamp(Number(strength)/100,0,1);
  if(!s||D<3)return straight;
  const near=Math.min(7,Math.max(2,D*.09));
  const support=(x,y)=>{
   const [u,v]=snap(p,x,y,near);
   return (p.edge[clamp(Math.round(v),0,p.h-1)*p.w+clamp(Math.round(u),0,p.w-1)]||0)/255
  };
  const a=support(x0,y0),b=support(x1,y1);
  if(a<.16&&b<.16)return straight;
  let g=p;
  while(D/g.step>300)g=coarser(g);
  const {w,h,edge,nx,ny,step}=g;
  const ax=clamp(Math.floor(x0/step),0,w-1),ay=clamp(Math.floor(y0/step),0,h-1);
  const bx=clamp(Math.floor(x1/step),0,w-1),by=clamp(Math.floor(y1/step),0,h-1);
  const dx=bx-ax,dy=by-ay,len=Math.sqrt(dx*dx+dy*dy);
  if(len<2)return straight;
  // Only one reliable endpoint means the cursor may be crossing a blank
  // region. Tighten the search band instead of straying to a distant contour.
  const anchored=clamp(Math.min(a,b)*2.7,0,1);
  const radius=3+len*(.044+.74*s*(.15+.85*anchored));
  const xmin=Math.max(0,Math.floor(Math.min(ax,bx)-radius)),ymin=Math.max(0,Math.floor(Math.min(ay,by)-radius));
  const W=Math.min(w-1,Math.ceil(Math.max(ax,bx)+radius))-xmin+1;
  const H=Math.min(h-1,Math.ceil(Math.max(ay,by)+radius))-ymin+1;
  const start=(ay-ymin)*W+ax-xmin,goal=(by-ymin)*W+bx-xmin;
  const {heap,pos,cost,rank,dir}=workspace(p,W*H);
  const pull=.955*(1-Math.pow(1-s,1.7))*(.60+.40*anchored);
  const heuristic=1-.815*pull,invRange=1/(len*radius),drag=.16+.35*(1-s);
  const maxVisited=Math.min(W*H,Math.round(1200+len*48));
  let size=1,visits=0;
  heap[1]=start;pos[start]=1;cost[start]=0;rank[start]=0;dir[start]=-1;
  while(size&&visits++<maxVisited){
   const node=heap[1],tail=heap[size--];pos[node]=-1;
   if(node===goal)break;
   if(size){
    let k=1;
    while(k*2<=size){
     let kid=k*2;if(kid<size&&rank[heap[kid+1]]<rank[heap[kid]])kid++;
     if(rank[tail]<=rank[heap[kid]])break;
     heap[k]=heap[kid];pos[heap[k]]=k;k=kid
    }
    heap[k]=tail;pos[tail]=k
   }
   const column=node%W,row=(node/W)|0,x=xmin+column,y=ymin+row;
   const i=y*w+x,base=cost[node],last=dir[node];
   for(let d=0;d<8;d++){
    const xx=column+DX[d],yy=row+DY[d];
    if(xx<0||xx>=W||yy<0||yy>=H)continue;
    const next=yy*W+xx,at=pos[next];if(at<0)continue;
    const X=x+DX[d],Y=y+DY[d],j=Y*w+X,dist=lengths[d];
    const lateral=((X-ax)*dy-(Y-ay)*dx)*invRange;
    if(Math.abs(lateral)>1)continue;
    const e=(edge[i]+edge[j])/510;
    const dot1=nx[i]*DX[d]+ny[i]*DY[d],dot2=nx[j]*DX[d]+ny[j]*DY[d];
    const across=(dot1*dot1+dot2*dot2)/(2*127*127*dist*dist);
    const bend=last<0?0:bends[(d-last)&7];
    const candidate=base+dist*(1-pull*e*(1-.37*across)+drag*lateral*lateral*(1-.79*e))+bend;
    if(at&&candidate>=cost[next])continue;
    dir[next]=d;cost[next]=candidate;
    const rx=Math.abs(X-bx),ry=Math.abs(Y-by);
    const score=candidate+heuristic*(Math.max(rx,ry)+.41421356*Math.min(rx,ry));
    rank[next]=score;
    let k=at||++size;
    while(k>1&&rank[heap[k>>1]]>score){
     heap[k]=heap[k>>1];pos[heap[k]]=k;k>>=1
    }
    heap[k]=next;pos[next]=k
   }
  }
  if(!pos[goal])return straight;
  const raw=[[x1,y1]];
  for(let node=goal;node!==start;){
   const d=dir[node];node-=DY[d]*W+DX[d];
   if(node===start)break;
   let X=(xmin+node%W)*step,Y=(ymin+((node/W)|0))*step;
   if(step>1){
    const mid=(step-1)/2;
    [X,Y]=snap(p,X+mid,Y+mid,step*.94);
    X=clamp(X,0,p.w);Y=clamp(Y,0,p.h)
   }
   raw.push([X,Y])
  }
  raw.push([x0,y0]);raw.reverse();
  const smooth=raw.map(([x,y],i)=>{
   if(!i||i===raw.length-1)return [x,y];
   const prev=raw[i-1],next=raw[i+1];
   const corner=(x-prev[0])*(next[0]-x)+(y-prev[1])*(next[1]-y);
   if(corner<=0)return [x,y];
   return [(prev[0]+2*x+next[0])/4,(prev[1]+2*y+next[1])/4]
  });
  return simplify(smooth,.50+.15*step)
 }
 return Object.freeze({prepare,snap,path})
})();
