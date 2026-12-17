'use strict';
// Evaluate tucks after contact fitting so the hinge stays in the selected
// piece's printed coordinates while the tip can follow a moving support.
const Tuck=(()=>{
 const smooth=v=>v<=0?0:v>=1?1:v*v*(3-2*v);
 function deform(s,offset,tag){
  const m=s.m,f=m.field||EdgeField.build(m.tex);
  const {cols,rows,dx,dy}=f,top=f.top.slice(),curl=f.curl?.slice()||new Float32Array(top.length);
  let lo=0,hi=0,changed=false;
  for(let j=0,k=0;j<rows;j++)for(let i=0;i<cols;i++,k++){
   const z=offset(i*dx,j*dy,top[k],k,f);
   if(z){curl[k]+=z;top[k]+=z;changed=true}
   if(top[k]<lo)lo=top[k];if(top[k]>hi)hi=top[k]
  }
  if(!changed)return m;
  return {...m,field:{...f,top,curl,uncompressed:f.uncompressed||f},range:[lo,hi],front:null,bleedView:null,
   ...(tag?{tuckTarget:tag}:{})}
 }
 function apply(item,op,levels,candidates,update){
  const [[ax,ay],[bx,by]]=op.points,len=Math.hypot(bx-ax,by-ay);
  if(len<1||!candidates.length)return;
  const dx=(bx-ax)/len,dy=(by-ay)/len,r=op.radius,slack=op.height;
  // Prefer material directly underneath the end grip. Search the trailing
  // half of the stroke for a contact if its very tip overhangs the edge.
  let lower=null,U,V;
  for(const along of [1,.94,.85,.75,.65,.55]){
   for(const side of [0,-.18,.18,-.44,.44]){
    const x=ax+along*len*dx-side*r*dy,y=ay+along*len*dy+side*r*dx;
    if(!item.has(x,y))continue;
    let highest=-Infinity;
    for(const p of candidates){
     if(p.l.id==='base')continue;
     const u=x+item.x-p.x,v=y+item.y-p.y;
     if(!p.has(u,v))continue;
     const top=levels[p.i]+p.rise(u,v);
     if(top>=highest){highest=top;lower=p;U=u;V=v}
    }
    if(lower)break
   }
   if(lower)break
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
  // If the recipient sits directly on the board, locally lever it up by
  // just the missing clearance. Never push a tip through the backing card.
  if(underneath.length){
   update(lower,deform(lower,(x,y)=>{
    const u=x-x0,v=y-y0,w=weight(u,v,.26);
    if(!w)return 0;
    const support=floor(x+lower.x,y+lower.y);
    if(!Number.isFinite(support))return 0;
    const available=z1-lower.drop(x,y)-support;
    return w*Math.max(0,item.t+slack+.06-available)
   }))
  }
  const edge=z1-lower.drop(U,V);
  const result=deform(item,(x,y,z,k,f)=>{
   const w=weight(x,y,0);
   if(!w)return 0;
   const u=x+x0,v=y+y0,under=lower.has(u,v)?z1-lower.drop(u,v):edge;
   const material=item.t*(1-(f.instant?.999:.99)*(f.press?.[k]||0));
   const depth=Math.max(floor(x+item.x,y+item.y)+material,under-slack-.03);
   return w*Math.min(0,depth-z0-z)
  },lower.l.name);
  update(item,result)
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
