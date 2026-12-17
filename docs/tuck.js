'use strict';
// Evaluate tucks after contact fitting so the hinge stays in the selected
// piece's printed coordinates while the tip can follow a moving support.
const Tuck=(()=>{
 const smooth=v=>v<=0?0:v>=1?1:v*v*(3-2*v);
 // Mesh vertices lie on pixel boundaries. A vertex on the right or
 // lower edge must still move with the last opaque texel it bounds.
 const covers=(s,x,y)=>s.has(x,y)||s.has(x-1e-5,y)||s.has(x,y-1e-5)||s.has(x-1e-5,y-1e-5);
 // The restored paper goes *under* its recipient. Excluding just these
 // pixels from initial support tests keeps the rest of the piece seated.
 const tabs=new WeakMap();
 function pixels(m){
  if(!tabs.has(m)){
   const a=new Uint8Array(m.w*m.h);Recut.decode(m.data,a,0,1);tabs.set(m,a)
  }
  return tabs.get(m)
 }
 function slots(l){
  const list=l.ops?.filter(op=>op.mode==='tuck'&&op.mask&&op.targetId);
  if(!list?.length)return null;
  return (id,x,y)=>list.some(op=>{
   if(op.targetId!==id)return false;
   const m=op.mask,u=x-m.x,v=y-m.y;
   return u>=0&&v>=0&&u<m.w&&v<m.h&&pixels(m)[Math.floor(u)+Math.floor(v)*m.w]>0
  })
 }
 // Find the true entry lip, not a fixed fraction of the handle distance.
 // A flush cut, a small gap and an off-centre landing all need the entire
 // inserted width to pass under the lip, including the tab's shoulders.
 function landing(item,lower,mask,ax,ay,dx,dy,len){
  const {x,y,w,h}=mask,a=pixels(mask),ox=item.x-lower.x,oy=item.y-lower.y;
  let first=Infinity,last=-Infinity,r=0,best=Infinity,u,v;
  for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
   if(!a[k])continue;
   const X=x+i+.5,Y=y+j+.5;
   if(!item.has(X,Y)||!lower.has(X+ox,Y+oy))continue;
   const along=(X-ax)*dx+(Y-ay)*dy,side=Math.abs((Y-ay)*dx-(X-ax)*dy);
   first=Math.min(first,along);last=Math.max(last,along);r=Math.max(r,side);
   const score=(along-len)**2+side*side;
   if(score<best){best=score;u=X+ox;v=Y+oy}
  }
  if(!Number.isFinite(best))return null;
  // Pin one extra mesh cell around the contact. Even a partly visible
  // triangle must pass below the lip at a diagonal or subpixel edge.
  const border=1+1.5*Math.max(1,item.w/456,item.h/456,lower.w/456,lower.h/456);
  // When the pieces already overlapped a little, the newly restored paper
  // starts past the lip. Follow contiguous contact back toward the pivot.
  const across=[0,-.5,.5,-.95,.95];
  for(let d=first-1;d>border;d--){
   if(!across.some(f=>{
    const X=ax+dx*d-dy*f*r,Y=ay+dy*d+dx*f*r;
    return item.has(X,Y)&&lower.has(X+ox,Y+oy)
   }))break;
   first=d
  }
  const enter=Math.max(1,first-border),end=last+border,width=r+border;
  function weight(along,side,pad){
   const shoulder=Math.max(5,border*1.7,width*.55);
   const outside=Math.hypot(Math.max(0,Math.abs(side)-width),Math.max(0,along-end));
   return smooth(along/enter)*(1-smooth(outside/(shoulder*(1+pad))))
  }
  return {u,v,weight}
 }
 function deform(s,offset,target,corrections,insert=false){
  const m=s.m,f=m.field||EdgeField.build(m.tex);
  const {cols,rows,dx,dy}=f,top=f.top.slice(),curl=f.curl?.slice()||new Float32Array(top.length);
  const patch=corrections?.(s,f),tucked=insert?(f.tucked?.slice()||new Uint8Array(top.length)):null;
  let lo=0,hi=0,changed=false;
  for(let j=0,k=0;j<rows;j++)for(let i=0;i<cols;i++,k++){
   const z=offset(i*dx,j*dy,top[k],k,f,patch?.[k],tucked);
   if(z){curl[k]+=z;top[k]+=z;changed=true}
   if(top[k]<lo)lo=top[k];if(top[k]>hi)hi=top[k]
  }
  if(!changed&&!insert)return m;
  return {...m,field:{...f,top,curl,...(tucked?{tucked}:{}),uncompressed:f.uncompressed||f},range:[lo,hi],front:null,bleedView:null,
   ...(target?{tuckTarget:target.name,tuckTargetId:target.id}:{})}
 }
 // Paint the fraction of a crossing, never a fixed z offset. A new contact
 // solution can then replay the strokes at any paper thickness or tape gap.
 // Both grids evaluate the same strokes in the upper piece's coordinates.
 function paint(s,f,item,lower,strokes,weight){
  const {cols,rows,dx,dy}=f,n=cols*rows;
  const ox=s.x-item.x,oy=s.y-item.y,receiver=s===lower;
  const patch=new Float32Array(n).fill(-1),mask=new Float32Array(n),touched=new Int32Array(n);
  for(const stroke of strokes){
   const {points,under}=stroke;
   if(!points.length)continue;
   const r=Math.max(stroke.radius,Math.max(dx,dy)*1.25);
   // Give the receiving sheet room to lift before lowering the tip.
   const core=receiver?(under ? .52 : .32):.42;
   const outer=r*(core+.58),rr=outer*outer;
   let count=0,[ax,ay]=points[0];
   for(let j=points.length===1?0:1;j<points.length;j++){
    const [bx,by]=points[j],vx=bx-ax,vy=by-ay,len2=vx*vx+vy*vy;
    const y0=Math.max(0,Math.ceil((Math.min(ay,by)-oy-outer)/dy));
    const y1=Math.min(rows-1,Math.floor((Math.max(ay,by)-oy+outer)/dy));
    for(let row=y0;row<=y1;row++){
     // Clip to a narrow row span, even for a diagonal drawn in two samples.
     const v=row*dy+oy-ay;
     const a=vy?ax+vx*Math.max(0,Math.min(1,(v-outer)/vy)):ax;
     const b=vy?ax+vx*Math.max(0,Math.min(1,(v+outer)/vy)):bx;
     const x0=Math.max(0,Math.ceil((Math.min(a,b)-ox-outer)/dx));
     const x1=Math.min(cols-1,Math.floor((Math.max(a,b)-ox+outer)/dx));
     for(let col=x0,k=row*cols+col;col<=x1;col++,k++){
      if(mask[k]===1)continue;
      const u=col*dx+ox-ax,t=len2?Math.max(0,Math.min(1,(vx*u+vy*v)/len2)):0;
      const d2=(u-vx*t)**2+(v-vy*t)**2;
      if(d2>=rr)continue;
      const opacity=1-smooth((Math.sqrt(d2)/r-core)/.58);
      if(opacity<=mask[k])continue;
      if(!mask[k])touched[count++]=k;
      mask[k]=opacity
     }
    }
    ax=bx;ay=by
   }
   // Apply each sweep once, independent of pointer speed or sample density.
   for(let j=0;j<count;j++){
    const k=touched[j],alpha=mask[k],x=(k%cols)*dx+ox,y=Math.floor(k/cols)*dy+oy;
    mask[k]=0;
    if(!covers(item,x,y)||!covers(lower,x+item.x-lower.x,y+item.y-lower.y))continue;
    const prior=patch[k]<0?weight(x,y,receiver ? .26 : 0):patch[k];
    patch[k]=prior+alpha*((under?1:0)-prior)
   }
  }
  return patch
 }
 function apply(item,op,levels,candidates,update,visible){
  const [[ax,ay],[bx,by]]=op.points,len=Math.hypot(bx-ax,by-ay);
  if(len<1||!candidates.length)return;
  const dx=(bx-ax)/len,dy=(by-ay)/len,r=op.radius,slack=op.height;
  // Prefer material directly underneath the end grip. Search the trailing
  // half of the stroke for a contact if its very tip overhangs the edge.
  const chosen=op.targetId&&candidates.find(p=>p.l.id===op.targetId&&p.l.id!=='base');
  // A selected piece may move away or rise above the strand. Do not
  // silently substitute another sheet while the selected one still exists.
  if(op.targetId&&!chosen&&(op.mask||visible?.has(op.targetId)))return;
  const recipients=chosen?[chosen]:candidates;
  let lower=null,U,V;
  function find(x,y){
   if(!item.has(x,y))return;
   let highest=-Infinity;
   for(const p of recipients){
    if(p.l.id==='base')continue;
    const u=x+item.x-p.x,v=y+item.y-p.y;
    if(!p.has(u,v))continue;
    const top=levels[p.i]+p.rise(u,v);
    if(top>=highest){highest=top;lower=p;U=u;V=v}
   }
   return lower
  }
  const tab=op.mask&&chosen&&landing(item,chosen,op.mask,ax,ay,dx,dy,len);
  if(tab){lower=chosen;U=tab.u;V=tab.v}
  else for(const along of [1,.94,.85,.75,.65,.55]){
   for(const side of [0,-.18,.18,-.44,.44])
    if(find(ax+along*len*dx-side*r*dy,ay+along*len*dy+side*r*dx))break;
   if(lower)break
  }
  // A later cut can remove the original grip while retaining a painted
  // crossing. Probe along a surviving under-stroke in the fragment.
  if(!lower&&op.refine?.length&&!item.has(bx,by)){
   scan:for(const stroke of op.refine){
    if(!stroke.under)continue;
    let prev;
    for(const p of stroke.points){
     if(find(...p))break scan;
     if(prev){
      const u=p[0]-prev[0],v=p[1]-prev[1];
      const n=Math.min(512,Math.ceil(Math.hypot(u,v)/Math.max(1,stroke.radius*.5)));
      for(let i=1;i<n;i++)if(find(prev[0]+u*i/n,prev[1]+v*i/n))break scan
     }
     prev=p
    }
   }
  }
  if(!lower)return;
  const x0=item.x-lower.x,y0=item.y-lower.y;
  const underneath=candidates.filter(b=>b!==lower&&levels[b.i]<levels[lower.i]-.001);
  const z0=levels[item.i],z1=levels[lower.i];
  function floor(X,Y){
   let z=-Infinity;
   for(const b of underneath){
    const x=X-b.x,y=Y-b.y;
    if(b.has(x,y))z=Math.max(z,levels[b.i]+b.rise(x,y))
   }
   return z
  }
  // Flat shoulders and a rounded tip, with zero displacement behind the pivot.
  function weight(x,y,pad){
   const along=(x-ax)*dx+(y-ay)*dy;
   if(along<=0)return 0;
   const side=(y-ay)*dx-(x-ax)*dy;
   if(tab)return tab.weight(along,side,pad);
   const w=Math.hypot(side,Math.max(0,along-len)*1.35)/r;
   return (1-smooth((w-.47-pad)/.53))*smooth((along/len-.10)/(.78-pad))
  }
  const corrections=op.refine?.length?(s,f)=>paint(s,f,item,lower,op.refine,weight):null;
  // If the recipient sits directly on the board, locally lever it up by
  // just the missing clearance. Never push a tip through the backing card.
  let lifted=false,edge=z1-lower.drop(U,V);
  if(underneath.length){
   const lift=(x,y,z,k,f,patch)=>{
    const u=x-x0,v=y-y0,w=patch>=0?patch:weight(u,v,.26);
    if(!w)return 0;
    const support=floor(x+lower.x,y+lower.y);
    if(!Number.isFinite(support))return 0;
    const available=z1-lower.drop(x,y)-support;
    return w*Math.max(0,item.t+slack+.06-available)
   };
   // An overhang follows the original contact height. Edits inside
   // overlap should not pull the hanging part along with them.
   if(corrections)edge+=lift(U,V);
   const receiver=deform(lower,lift,null,corrections);
   lifted=receiver!==lower.m;
   update(lower,receiver);
   if(!corrections)edge=z1-lower.drop(U,V)
  }
  const result=deform(item,(x,y,z,k,f,patch,tucked)=>{
   const w=patch>=0?patch:weight(x,y,0);
   if(!w&&!(tab&&patch>=0))return 0;
   // Continue the local edge height into the approach instead of jumping
   // from the far tip's level to the near side of an embossed lip.
   const u=tab?Math.max(0,Math.min(lower.w-1e-5,x+x0)):x+x0;
   const v=tab?Math.max(0,Math.min(lower.h-1e-5,y+y0)):y+y0;
   const under=patch>=0||lower.has(u,v)?z1-lower.drop(u,v):edge;
   const material=item.t*(1-(f.instant?.999:.99)*(f.press?.[k]||0));
   // Use the full mesh tolerance on tabs so a fractional edge does
   // not pierce a curved support, even with the depth set to zero.
   const depth=Math.max(floor(x+item.x,y+item.y)+material,under-slack-(tab ? .06 : .03));
   if(tab){
    // An elevated recipient can also pull the tongue up. A refinement
    // painted back over the lip must clear the recipient on a shared plane.
    tucked[k]=w>0?1:0;
    const over=patch>=0?Math.max(0,z1+lower.rise(u,v)+material+.03-z0-z):0;
    return (1-w)*over+w*(depth-z0-z)
   }
   return w*Math.min(0,depth-z0-z)
  },lower.l,corrections,!!tab);
  // With coplanar sheets and no spare clearance, the entire displacement
  // can come from the receiver. Keep the crossing active in previews too.
  update(item,lifted&&result===item.m?{...result,tuckTarget:lower.l.name,tuckTargetId:lower.l.id}:result)
 }
 // Use the same depth mask in the front monitor and assembly thumbnails.
 // The caller has already applied its own framing and zoom.
 function preview(layers,sprites,levels,visible=()=>true){
  if(!sprites?.some(m=>m?.tuckTarget))return null;
  const surfaces=layers.map((l,i)=>({l,i,m:sprites[i],x:l.x,y:l.y,z:levels[i]}))
   .filter(s=>visible(s.l)).sort((a,b)=>a.z-b.z);
  const mask=Weave.resolve(surfaces,{stepX:0,stepY:0,back:false});
  if(!mask)return null;
  return (c,i,x=layers[i].x,y=layers[i].y)=>{
   c.translate(x,y);mask.clip(c,i);c.translate(-x,-y)
  }
 }
 return Object.freeze({apply,preview,slots})
})();
