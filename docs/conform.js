'use strict';
// A flush joint constrains the *underside* of a sheet. Its editable sprite
// stays separate so releasing the joint restores the original sculpt.
const Conform=(()=>{
 const overlaps=(a,b)=>a!==b&&a.i!==b.i&&a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
 function pick(item,candidates,levels,fallback){
  const list=candidates.filter(b=>overlaps(item,b)&&Number.isFinite(levels[b.i]));
  if(!list.length)return null;
  const parent=list.find(p=>item.parent?p.i===item.parent.i:item.l?.tapedTo&&p.l?.id===item.l.tapedTo);
  // A taped sliver can fall between the coarser support probes.
  if(parent){
   const dx=item.x-parent.x,dy=item.y-parent.y;
   const endX=Math.min(item.w,parent.w-dx),endY=Math.min(item.h,parent.h-dy);
   for(let j=Math.max(0,Math.floor(-dy));j<endY;j++)for(let i=Math.max(0,Math.floor(-dx));i<endX;i++){
    if(item.has(i+.5,j+.5)&&parent.has(dx+i+.5,dy+j+.5))return parent
   }
  }
  const preferred=typeof fallback==='number'?fallback:fallback?.i;
  // Count the uppermost actual material, not the bounding boxes of frames
  // or holes. Prefer a broad contact to a single stray pixel at a corner.
  const votes=new Uint32Array(list.length);
  let area=0,hits=0;
  for(let step=Math.max(1,Math.floor(Math.sqrt(item.w*item.h/5000)));;step=1){
   votes.fill(0);hits=area=0;
   for(let j=Math.min(item.h-1,step>>1);j<item.h;j+=step){
    const y=j+.5,Y=y+item.y;
    for(let i=Math.min(item.w-1,step>>1);i<item.w;i+=step){
     const x=i+.5;if(!item.has(x,y))continue;
     const X=item.x+x;area++;
     let best=-1,z=-Infinity;
     for(let k=0;k<list.length;k++){
      const p=list[k],u=X-p.x,v=Y-p.y;
      if(!p.has(u,v))continue;
      const h=levels[p.i]+p.rise(u,v);
      if(h>=z){z=h;best=k}
     }
     if(best>=0){votes[best]++;hits++}
    }
   }
   if(step===1||hits&&area>=50)break
  }
  if(!hits)return null;
  const min=Math.max(1,Math.ceil(.012*area));
  let chosen=-1;
  for(let k=0;k<list.length;k++){
   if(votes[k]<min)continue;
   const p=list[k],prev=list[chosen];
   if(!prev||levels[p.i]>levels[prev.i]||
      levels[p.i]===levels[prev.i]&&(p.i===preferred||prev.i!==preferred&&votes[k]>votes[chosen]))chosen=k
  }
  if(chosen<0)chosen=votes.indexOf(Math.max(...votes));
  return list[chosen]
 }
 // Extend displacement, rather than absolute height, across unsupported
 // tips. Coarse-to-fine interpolation avoids long seams between nearest
 // points. A few relaxation passes join the free area to the fixed rim.
 function extend(z,fixed,w,h){
  const W=Math.ceil(w/2),H=Math.ceil(h/2);
  const low=new Float32Array(W*H),counts=new Uint8Array(W*H);
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++)if(fixed[k]){
   const j=(y>>1)*W+(x>>1);
   low[j]+=z[k];counts[j]++
  }
  let missing=false;
  for(let j=0;j<low.length;j++){
   if(counts[j])low[j]/=counts[j];else missing=true
  }
  if(missing&&low.length>1)extend(low,counts,W,H);
  for(let y=0,k=0;y<h;y++){
   const a=(y>>1)*W,b=Math.max(0,Math.min(H-1,(y>>1)+(y%2?1:-1)))*W;
   for(let x=0;x<w;x++,k++)if(!fixed[k]){
    const i=x>>1,j=Math.max(0,Math.min(W-1,i+(x%2?1:-1)));
    z[k]=(9*low[a+i]+3*(low[a+j]+low[b+i])+low[b+j])/16
   }
  }
  for(let pass=0;pass<4;pass++)for(let y=0;y<h;y++){
   for(let x=(pass+y)%2,k=y*w+x;x<w;x+=2,k+=2)if(!fixed[k]){
    z[k]=.25*(z[x?k-1:k]+z[x<w-1?k+1:k]+z[y?k-w:k]+z[y<h-1?k+w:k])
   }
  }
 }
 // An alpha boundary may cut through a triangle. Pin adjacent vertices
 // too, so interpolating the visible half of that triangle keeps contact.
 function rimContact(a,b,x,y,u,v,rx,ry){
  return a.has(x-rx,y-ry)&&b.has(u-rx,v-ry)||
         a.has(x+rx,y-ry)&&b.has(u+rx,v-ry)||
         a.has(x-rx,y+ry)&&b.has(u-rx,v+ry)||
         a.has(x+rx,y+ry)&&b.has(u+rx,v+ry)
 }
 // A sheet bridges a cut lip. Following the last row of the lower cut
 // exactly would stamp its silhouette into the middle of the upper print.
 // Two sliding box passes give a smooth tent filter in linear time.
 function tent(values,w,h,r,tmp){
  const norm=1/(2*r+1);
  for(let pass=0;pass<2;pass++){
   for(let start=0;start<values.length;start+=w){
    let sum=0;
    for(let x=-r;x<=r;x++)sum+=values[start+Math.max(0,Math.min(w-1,x))];
    for(let x=0;x<w;x++){
     tmp[start+x]=sum*norm;
     sum+=values[start+Math.min(w-1,x+r+1)]-values[start+Math.max(0,x-r)]
    }
   }
   for(let x=0;x<w;x++){
    let sum=0;
    for(let y=-r;y<=r;y++)sum+=tmp[x+Math.max(0,Math.min(h-1,y))*w];
    for(let y=0;y<h;y++){
     values[x+y*w]=sum*norm;
     sum+=tmp[x+Math.min(h-1,y+r+1)*w]-tmp[x+Math.max(0,y-r)*w]
    }
   }
  }
 }
 function spreadLift(smooth,w,h,radius,tmp){
   // Expand by the exact reach of the tent. Every smoothed sample then
   // includes at least the clearance required at the point it covers.
   for(let reach=2*radius,step=1;reach;step*=2){
    const d=Math.min(step,reach);reach-=d;
    for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++)
     tmp[i]=Math.max(smooth[i],smooth[i-Math.min(d,x)],smooth[i+Math.min(d,w-1-x)]);
    for(let y=0,i=0;y<h;y++){
     const a=Math.min(d,y)*w,b=Math.min(d,h-1-y)*w;
     for(let x=0;x<w;x++,i++)smooth[i]=Math.max(tmp[i],tmp[i-a],tmp[i+b])
    }
   }
   tent(smooth,w,h,radius,tmp)
 }
 function bridge(delta,fixed,free,lip,grid,floor){
  const {cols:w,rows:h,dx,dy}=grid;
  // Stay below 1 mm per pass and scale down for small parts.
  const r=Math.max(1,Math.round(Math.min(14/Math.max(dx,dy),.038*Math.max(w-1,h-1))));
  const mix=Float32Array.from(fixed),tmp=new Float32Array(delta.length);
  tent(mix,w,h,r,tmp);
  tent(free,w,h,r,tmp);
  // The free-side weight fades inward from the last printed contact.
  // A transparent margin or the upper cut itself is not a support edge.
  // Leave the small contact patch of a thin strand securely seated.
  let peak=0;
  for(let i=0;i<mix.length;i++)if(mix[i]>peak)peak=mix[i];
  if(peak<=.35){extend(delta,fixed,w,h);return}
  const strength=Math.min(1,(peak-.35)/.4);
  for(let i=0;i<mix.length;i++){
   const t=1-Math.min(1,free[i]);
   mix[i]=strength*(1-t*t*t*t*t*t)
  }
  // Bridge only the pressed front lip, not a rear indentation. Work on
  // offsets: preserve stock thickness, the original print and free bends.
  const extended=delta.slice();
  if(lip)for(let i=0;i<mix.length;i++)extended[i]+=mix[i]*lip[i];
  extend(extended,fixed,w,h);
  const smooth=free;
  if(floor)for(let i=0;i<extended.length;i++)extended[i]=Math.max(extended[i],floor[i]);
  smooth.set(extended);
  tent(smooth,w,h,r,tmp);
  // Where the receiving edge rises, simply clipping the smoothed result
  // to it would create a second seam. Spread the missing clearance to
  // both sides before tapering it back into the contact patch.
  let lift=false;
  for(let i=0;i<delta.length;i++){
   const shift=extended[i]+mix[i]*(smooth[i]-extended[i]);
   const constraint=fixed[i]?delta[i]:floor?floor[i]:-Infinity;
   extended[i]=shift;
   smooth[i]=mix[i]>0?Math.max(0,constraint-smooth[i]):0;
   if(smooth[i]>1e-5)lift=true
  }
  if(lift)spreadLift(smooth,w,h,Math.max(1,Math.round(r/4)),tmp);
  for(let i=0;i<delta.length;i++)delta[i]=extended[i]+mix[i]*smooth[i]
 }
 // Distance to a glued edge, including the free side of a contact.
 // A taper based on the receiver's binary mask would leave a step.
 function pinDistance(pins,d,w,h,dx,dy){
  const diag=Math.hypot(dx,dy);
  for(let i=0;i<d.length;i++)d[i]=pins[i]?0:Infinity;
  for(const dir of [1,-1]){
   const row=w*dir;
   for(let y=0,k=dir>0?0:d.length-1;y<h;y++)for(let x=0;x<w;x++,k+=dir){
    if(pins[k])continue;
    if(x)d[k]=Math.min(d[k],d[k-dir]+dx);
    if(y){
     d[k]=Math.min(d[k],d[k-row]+dy);
     if(x)d[k]=Math.min(d[k],d[k-row-dir]+diag);
     if(x+1<w)d[k]=Math.min(d[k],d[k-row+dir]+diag)
    }
   }
  }
 }
 // Only the upper cut line is bonded. Extend the rim displacement, never
 // its absolute height, so embossing, thickness and bends keep their shape.
 // Everywhere else contact is unilateral: a lower sheet can push up but
 // it cannot pull the middle of a raised cutout down into a hollow.
 function rimFit(item,f,contact,need,free,lip,floor,overhang){
  const {cols:w,rows:h,dx,dy}=f,n=need.length,step=Math.max(dx,dy);
  const {distance,outside}=EdgeField.rim(item.m.tex,f);
  const pins=new Uint8Array(n),rest=new Float32Array(n);
  let count=0;
  for(let i=0;i<n;i++)if(contact[i]&&!outside[i]&&distance[i]<=step){
   pins[i]=1;rest[i]=need[i];count++
  }
  // A support completely enclosed by a larger cutout touches no rim.
  // Keep the original sculpt and allow it to rest above the obstruction.
  if(!count){
   let lift=0;
   for(let i=0;i<n;i++){
    if(contact[i])lift=Math.max(lift,need[i]);
    if(floor)lift=Math.max(lift,floor[i])
   }
   return rest.fill(lift)
  }
  if(count<n)extend(rest,pins,w,h);
  let blocked=false,sculpted=false;
  const pinch=item.t*(f.instant?.999:.99);
  for(let i=0;i<n;i++){
   if(floor)floor[i]-=rest[i];
   if(contact[i]){
    need[i]=Math.max(0,need[i]-rest[i]);
    if(lip&&!need[i])lip[i]=0
   }
   if(need[i]>1e-5||floor&&floor[i]>1e-5){
    blocked=true;
    if(!outside[i]&&distance[i]>step&&Math.abs(f.top[i]+pinch*(f.press?.[i]||0))>.05)sculpted=true
   }
  }
  if(!blocked)return rest;
  // Smooth the reaction around a lower cut edge, leaving actual glue
  // points fixed even when they are close to the receiver's edge.
  const limits=need.slice();
  if(overhang)bridge(need,contact,free,lip,f,floor);
  else extend(need,contact,w,h);
  // A recess pressed against solid stock needs clearance around it. Raise
  // the surrounding shoulder instead of squashing the recess into a plane.
  if(sculpted){
   if(floor)for(let i=0;i<n;i++)need[i]=Math.max(floor[i],need[i]);
   const reach=Math.max(1,Math.round(Math.min(18/step,.095*Math.min(w,h))));
   spreadLift(need,w,h,reach,free)
  }
  pinDistance(pins,free,w,h,dx,dy);
  const span=Math.min(item.w,item.h);
  const radius=Math.max(4*step,sculpted?Math.min(55,.32*span):Math.min(13,.08*span));
  for(let i=0;i<n;i++){
   if(pins[i])continue;
   const u=Math.min(1,free[i]/radius);
   const blend=u*u*(3-2*u);
   rest[i]+=Math.max(limits[i],floor?floor[i]:0,blend*need[i])
  }
  return rest
 }
 // A translated assembly and edits on a different stack can reuse a fit.
 // Keep just one solution per editable sprite without retaining old supports.
 const cache=new WeakMap(),ids=new WeakMap();
 let serial=0;
 function fit(item,support,level,levels,candidates){
  const m=item.m;
  if(!support||!Number.isFinite(levels[support.i]))return m;
  const others=candidates.filter(p=>p.i!==support.i&&overlaps(item,p)&&Number.isFinite(levels[p.i]));
  const relative=p=>{
   if(!ids.has(p.m))ids.set(p.m,++serial);
   return [ids.get(p.m),p.x-item.x,p.y-item.y,levels[p.i]-level,p.m.field?.version]
  };
  const key=JSON.stringify([m.token,m.field?.version,item.t,relative(support),others.map(relative)]);
  const prior=cache.get(m);
  if(prior?.key===key)return prior.sprite;
  const sprite=solve(item,support,level,levels,others);
  cache.set(m,{key,sprite});return sprite
 }
 function solve(item,support,level,levels,others){
  const m=item.m,base=levels[support.i];
  if(!m.field&&!support.m.field&&!others.length&&Math.abs(base+item.t-level)<1e-6)return m;
  const f=m.field||EdgeField.build(m.tex),{cols,rows,dx,dy,press}=f;
  const n=cols*rows,delta=new Float32Array(n),fixed=new Uint8Array(n);
  const free=new Float32Array(n),pressed=support.frontLoss;
  const lip=pressed?new Float32Array(n):null;
  const floor=others.length?new Float32Array(n).fill(-Infinity):null;
  const pinch=item.t*(f.instant?.999:.99);
  let contact=0,overhang=false;
  for(let j=0,k=0;j<rows;j++){
   const y=j*dy,Y=item.y+y;
   for(let i=0;i<cols;i++,k++){
    const x=i*dx,X=item.x+x;
    // Sample the closed outer edge using the last printed pixel.
    const u=Math.min(x,item.w-.0001),v=Math.min(y,item.h-.0001);
    const printed=item.has(u,v);
    const bottom=level+f.top[k]-item.t+pinch*(press?.[k]||0);
    const U=X-support.x,V=Y-support.y;
    if((printed&&support.has(U+u-x,V+v-y))||rimContact(item,support,x,y,U,V,dx*.5,dy*.5)){
     fixed[k]=1;contact++;
     const a=Math.max(0,Math.min(U,support.w)),b=Math.max(0,Math.min(V,support.h));
     const face=base+support.rise(a,b);
     delta[k]=face-bottom;
     if(lip)lip[k]=support.frontLoss(a,b)
    }else if(printed){free[k]=1;overhang=true}
    // Other sheets stop penetration, but do not pull free strands down
    // onto the flat board where the chosen curved support ends.
    if(floor&&(printed||fixed[k]))for(let a=0;a<others.length;a++){
     const p=others[a],r=X-p.x,s=Y-p.y;
     if(!p.has(r+u-x,s+v-y))continue;
     floor[k]=Math.max(floor[k],levels[p.i]+p.rise(r,s)-bottom)
    }
    if(fixed[k]&&floor&&floor[k]>delta[k]){
     delta[k]=floor[k];if(lip)lip[k]=0
    }
   }
  }
  // A one-pixel strand on large artwork may sit entirely between mesh
  // samples. Use native pixel centres to pin its intersected cells.
  if(!contact){
   const ox=item.x-support.x,oy=item.y-support.y;
   const endX=Math.min(item.w,support.w-ox),endY=Math.min(item.h,support.h-oy);
   for(let j=Math.max(0,Math.floor(-oy));j<endY;j++)for(let i=Math.max(0,Math.floor(-ox));i<endX;i++){
    const x=i+.5,y=j+.5;
    if(!item.has(x,y)||!support.has(ox+x,oy+y))continue;
    const start=Math.floor(y/dy)*cols+Math.floor(x/dx);
    const z=base+support.rise(ox+x,oy+y)-level+item.t;
    for(const k of [start,start+1,start+cols,start+cols+1])if(!fixed[k]){
     fixed[k]=1;contact++;
     delta[k]=z-f.top[k]-pinch*(press?.[k]||0)
    }
   }
   if(!contact)return m
  }
  const shifts=rimFit(item,f,fixed,delta,free,lip,floor,overhang);
  let lo=0,hi=0,changed=false;
  const top=new Float32Array(n);
  for(let k=0;k<n;k++){
   const shift=shifts[k];
   if(Math.abs(shift)>.000001)changed=true;
   top[k]=f.top[k]+shift;
   lo=Math.min(lo,top[k]);hi=Math.max(hi,top[k])
  }
  if(!changed)return m;
  const field={...f,top,conformed:true,uncompressed:f.uncompressed||f};
  return {...m,field,range:[lo,hi],front:null,bleedView:null}
 }
 return Object.freeze({pick,fit})
})();
