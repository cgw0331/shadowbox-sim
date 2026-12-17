'use strict';
// Evaluate tucks after contact fitting so the hinge stays in the selected
// piece's printed coordinates while the tip can follow a moving support.
const Tuck=(()=>{
 const smooth=v=>v<=0?0:v>=1?1:v*v*(3-2*v);
 // Mesh vertices lie on pixel boundaries. A vertex on the right or
 // lower edge must still move with the last opaque texel it bounds.
 const covers=(s,x,y)=>s.has(x,y)||s.has(x-1e-5,y)||s.has(x,y-1e-5)||s.has(x-1e-5,y-1e-5);
 function deform(s,offset,target,corrections){
  const m=s.m,f=m.field||EdgeField.build(m.tex);
  const {cols,rows,dx,dy}=f,top=f.top.slice(),curl=f.curl?.slice()||new Float32Array(top.length);
  const patch=corrections?.(s,f);
  let lo=0,hi=0,changed=false;
  for(let j=0,k=0;j<rows;j++)for(let i=0;i<cols;i++,k++){
   const z=offset(i*dx,j*dy,top[k],k,f,patch?.[k]);
   if(z){curl[k]+=z;top[k]+=z;changed=true}
   if(top[k]<lo)lo=top[k];if(top[k]>hi)hi=top[k]
  }
  if(!changed)return m;
  return {...m,field:{...f,top,curl,uncompressed:f.uncompressed||f},range:[lo,hi],front:null,bleedView:null,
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
  if(op.targetId&&!chosen&&visible?.has(op.targetId))return;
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
  for(const along of [1,.94,.85,.75,.65,.55]){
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
  const result=deform(item,(x,y,z,k,f,patch)=>{
   const w=patch>=0?patch:weight(x,y,0);
   if(!w)return 0;
   const u=x+x0,v=y+y0,under=patch>=0||lower.has(u,v)?z1-lower.drop(u,v):edge;
   const material=item.t*(1-(f.instant?.999:.99)*(f.press?.[k]||0));
   const depth=Math.max(floor(x+item.x,y+item.y)+material,under-slack-.03);
   return w*Math.min(0,depth-z0-z)
  },lower.l,corrections);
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
 return Object.freeze({apply,preview})
})();
