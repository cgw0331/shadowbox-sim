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
  const floor=others.length?new Float32Array(n).fill(-Infinity):null;
  const pinch=item.t*(f.instant?.999:.99);
  let contact=0;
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
     delta[k]=base+support.rise(Math.max(0,Math.min(U,support.w)),Math.max(0,Math.min(V,support.h)))-bottom
    }
    // Other sheets stop penetration, but do not pull free strands down
    // onto the flat board where the chosen curved support ends.
    if(floor&&(printed||fixed[k]))for(let a=0;a<others.length;a++){
     const p=others[a],r=X-p.x,s=Y-p.y;
     if(!p.has(r+u-x,s+v-y))continue;
     floor[k]=Math.max(floor[k],levels[p.i]+p.rise(r,s)-bottom)
    }
    if(fixed[k]&&floor)delta[k]=Math.max(delta[k],floor[k])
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
  if(contact<n)extend(delta,fixed,cols,rows);
  let lo=0,hi=0,changed=false;
  const top=new Float32Array(n);
  for(let k=0;k<n;k++){
   const shift=floor?Math.max(delta[k],floor[k]):delta[k];
   if(Math.abs(shift)>.000001)changed=true;
   top[k]=f.top[k]+shift;
   lo=Math.min(lo,top[k]);hi=Math.max(hi,top[k])
  }
  if(!changed)return m;
  const field={...f,top,uncompressed:f.uncompressed||f};
  return {...m,field,range:[lo,hi],front:null,bleedView:null}
 }
 return Object.freeze({pick,fit})
})();
