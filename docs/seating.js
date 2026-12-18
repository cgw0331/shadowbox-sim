'use strict';
// Static contact solver. All coordinates use artwork pixels (15 per mm).
// Cache the solution while orbiting. A move, trim, curl, resin layer or
// change to visibility invalidates the affected assembly.
const Seating=(()=>{
 const saved=new WeakMap(),samples=new WeakMap();
 // Reuse the expensive tape contours when a change elsewhere on the
 // card has no effect on this sheet or its local set of neighbours.
 const spriteIDs=new WeakMap(),padKeys=new WeakMap();
 let serial=0;
 function padKey(a,below,bent,levels,support){
  const describe=p=>{
   if(!spriteIDs.has(p.m))spriteIDs.set(p.m,++serial);
   return [spriteIDs.get(p.m),p.x,p.y,p.t,levels[p.i]]
  };
  const signature=JSON.stringify([describe(a),a.l.gap,a.l.tapedTo,a.l.tapeLift,a.parent&&describe(a.parent),
   a.sill,levels[support],below.map(describe),bent.map(describe)]);
  let prev=padKeys.get(a.m);
  if(!prev||prev.signature!==signature){
   prev={signature};padKeys.set(a.m,prev)
  }
  return prev
 }
 function read(f,a,x,y){
  if(!a)return 0;
  let u=x/f.dx,v=y/f.dy;
  const i=Math.max(0,Math.min(f.cols-2,u|0)),j=Math.max(0,Math.min(f.rows-2,v|0)),k=i+j*f.cols;
  u-=i;v-=j;
  return u+v<=1?a[k]*(1-u-v)+a[k+1]*u+a[k+f.cols]*v:
   a[k+f.cols+1]*(u+v-1)+a[k+1]*(1-v)+a[k+f.cols]*(1-u)
 }
 function points(tex,mask){
  let p=samples.get(tex);if(p)return p;
  p=[];
  const {w,h,a}=mask;
  let stride=Math.max(1,Math.floor(Math.sqrt(w*h/3400)));
  // Refine the spacing on strands, rings and irregular cutouts.
  for(;;){
   p.length=0;
   for(let y=Math.min(h-1,stride>>1);y<h;y+=stride)for(let x=Math.min(w-1,stride>>1);x<w;x+=stride){
    if(a[y*w+x]>=96)p.push(x+.5,y+.5)
   }
   if(p.length>460||stride===1)break;
   stride=Math.max(1,stride>>1)
  }
  samples.set(tex,p);return p
 }
 function sheet(l,m,i,bulk){
  const mask=Pieces.mapFor(m.tex),{w,h,a}=mask,f=m.field;
  const t=bulk(l),x=m.x+l.x,y=m.y+l.y;
  const has=(u,v)=>u>=0&&u<w&&v>=0&&v<h&&a[(u|0)+(v|0)*w]>=96;
  const rise=f?(u,v)=>read(f,f.top,u,v):()=>0;
  const drop=f?(u,v)=>t*(1-(f.instant?.999:.99)*read(f,f.press,u,v))-rise(u,v):()=>t;
  const frontLoss=f?.frontLoss?(u,v)=>.999*(t-(l.resin?3:0))*read(f,f.frontLoss,u,v):null;
  const curve=f?.curl?(u,v)=>read(f,f.curl,u,v):()=>0;
  return {l,i,t,x,y,w,h,has,rise,drop,frontLoss,curve,bent:!!f?.curl,m,mask}
 }
 const overlap=(a,b)=>a.x<b.x+b.w&&a.y<b.y+b.h&&a.x+a.w>b.x&&a.y+a.h>b.y;
 function layout(layers,studio,bulk,rim){
  const sprites=layers.map(l=>studio.sprite(l)),first=sprites[0];
  const pins=studio.holds&&new Map(studio.holds.filter(v=>v[1]===layers[0].id).map(v=>[v[0],v[2]]));
  const sig=(studio.paperMm??'legacy')+':'+JSON.stringify(studio.holds||null)+JSON.stringify(layers.map(l=>[l.id,l.x,l.y,l.gap,l.plane,l.fromBase,l.forceTop,rim(l),l.resin,l.bond,l.conform,l.tapedTo,l.tapeLift,l.attached?.map(p=>p.id)]));
  const cached=saved.get(first);
  if(cached&&cached.sig===sig&&sprites.every((m,i)=>m===cached.sprites[i]))return cached.result;
  const sheets=layers.map((l,i)=>sheet(l,sprites[i],i,bulk));
  const supports=[],levels=[],steps=[],contacts=[],planes=new Map(),groups=[],visible=new Map();
  let n=-1;
  for(const s of sheets){
   // A tape joint fixes the signed offset to an earlier visible sheet.
   // The board stays fixed, so each board joint starts an independent
   // island in the original order. A missing anchor falls back to gravity.
   const l=s.l,parent=l.tapedTo&&visible.get(l.tapedTo);
   visible.set(l.id,s);s.lift=0;
   if(parent){
    const delta=s.t+l.gap*15+(Number.isFinite(l.tapeLift)?l.tapeLift:0);
    s.parent=parent;
    if(parent.l.id!=='base'){
     s.lift=parent.lift+delta;s.group=parent.group;
     s.group.parts.push(s);steps[s.i]=++n;continue
    }
    s.boardLift=delta
   }
   let group=!parent&&l.plane&&planes.get(l.plane);
   if(!group){
    group={id:groups.length,step:++n,parts:[]};groups.push(group);
    if(!parent&&l.plane)planes.set(l.plane,group)
   }
   s.group=group;group.parts.push(s);steps[s.i]=group.step
  }
  const fitted=sprites.slice();
  const placed=[],root=sheets[0],front=layers.at(-1);
  const insert=rim(front)&&front.attached?.includes(layers[0]);
  let highest=0;
  for(const group of groups){
   const baseJoint=group.parts[0].boardLift;
   const rigid=group.parts.some(p=>p.parent);
   let level=baseJoint??0;
   for(const item of group.parts){
    const {l,i,t,x,y}=item;
    if(!group.id||baseJoint!==undefined){
     supports[i]=item.parent?.i??0;
     if(!group.id&&!item.parent&&insert)level=Math.max(level,t+l.gap*15);
     continue
    }
    const anchor=l.fromBase?layers.findIndex((r,j)=>j<i&&r.attached?.includes(l)):-1;
    const fixed=l.fromBase?Math.max(0,anchor):-1;
    const candidates=placed.filter(p=>overlap(p,item)&&(rigid||fixed<0||p.i===fixed));
    const probes=points(item.m.tex,item.mask),slot=Tuck.slots(l);
    let touch=-Infinity,baseFloor=0,tallest=0,found=false;
    const areas=new Map(),landings=[];
    // Resolve the neutral sheet before bending. Using only probes with a
    // near-zero bend lets one sample at the crossing flip the whole sheet
    // between supports while the user moves the tip by a tenth of a mm.
    for(let k=0;k<probes.length;k+=2){
     const u=probes[k],v=probes[k+1],X=u+x,Y=v+y,drop=item.drop(u,v);
     const restDrop=item.bent?drop+item.curve(u,v):drop;
     if(item.bent&&root.l.id==='base')baseFloor=Math.max(baseFloor,drop);
     let high=-Infinity,owner=0;
     for(const p of candidates){
      const a=X-p.x,b=Y-p.y;
      if(!p.has(a,b)||slot?.(p.l.id,u,v))continue;
      const z=levels[p.i]+p.rise(a,b);
      if(z>high){high=z;owner=p.i}
     }
     if(!Number.isFinite(high))continue;
     touch=Math.max(touch,high+restDrop);
     if(item.parent)continue;
     found=true;landings.push(high);
     const area=areas.get(owner)||{count:0,z:-Infinity};
     area.count++;area.z=Math.max(area.z,high);areas.set(owner,area)
    }
    // A broad piece's probes can straddle a thin strip. Check the other
    // side of the contact too, without counting a tiny edge as a pedestal.
    if(rigid)for(const p of candidates){
     if(p.l.id==='base'&&!p.m.field)continue;
     const flat=!p.m.field&&!item.m.field;
     if(flat&&levels[p.i]+t<=touch)continue;
     const sample=points(p.m.tex,p.mask);
     for(let k=0;k<sample.length;k+=2){
      const a=sample[k],b=sample[k+1],u=a+p.x-x,v=b+p.y-y;
      if(!item.has(u,v)||slot?.(p.l.id,u,v))continue;
      touch=Math.max(touch,levels[p.i]+p.rise(a,b)+item.drop(u,v)+item.curve(u,v));
      if(flat)break
     }
    }
    // A child can overhang its root and meet another stack. Raise the
    // entire assembly just enough to clear it, without adding the child's
    // adhesive gap twice or changing any of the internal tape offsets.
    if(item.parent){
     supports[i]=item.parent.i;
     level=Math.max(level,Math.max(baseFloor,touch)-item.lift);
     continue
    }
    // A tiny corner is a collision stop, not a pedestal that gets the
    // entire nominal tape height added to it.
    let best=-Infinity;
    for(const [j,a] of areas){
     if(a.count<Math.min(10,Math.max(1,probes.length*.003)))continue;
     if(levels[j]>=best){best=levels[j];tallest=j}
    }
    if(!Number.isFinite(best))for(const [j] of areas)if(levels[j]>best){best=levels[j];tallest=j}
    if(fixed>=0)tallest=fixed;
    if(l.forceTop)tallest=highest;
    const attachedFrame=rim(l)&&l.attached?.length;
    const foot=l.fromBase&&anchor<0?0:levels[tallest]||0;
    const desired=foot+t+l.gap*15;
    let height=Math.max(baseFloor,touch,found||fixed>=0||l.forceTop?desired:t);
    if(attachedFrame){
     const begin=layers.findIndex(p=>l.attached.includes(p));
     if(begin>=0&&begin<i){
      const floor=begin===0?0:Math.max(0,...levels.slice(0,begin).filter(Number.isFinite));
      height=Math.max(touch,baseFloor,levels[highest]+t,floor+t+l.gap*15)
     }
    }
    // Put pads on the ledges carrying the sheet. A narrow gap between
    // two shoulders should stay bridged, not fill with a tall black wall.
    if(landings.length){
     landings.sort((a,b)=>b-a);
     item.sill=Math.min(landings[Math.floor(landings.length*.18)]-14,height-t-l.gap*15-12)
    }
    supports[i]=tallest;level=Math.max(level,height)
   }
   // A disabled gravity switch pins the root of each plane to a stable
   // height. The manual adhesive and thickness controls are still live.
   if(group.id&&pins&&baseJoint===undefined){
    const pinned=group.parts.find(p=>!p.parent&&pins.has(p.l.id));
    if(pinned)level=Math.max(pinned.t,pins.get(pinned.l.id)+pinned.t+pinned.l.gap*15)
   }
   // Sharing a plane constrains only the flat root, not the local curl.
   for(const p of group.parts){
    levels[p.i]=level+p.lift;
    const fit=p.l.conform&&p.l.bond==='paste'&&p.l.gap===0;
    const tucks=p.l.ops?.filter(op=>op.mode==='tuck');
    if(fit||tucks?.length){
     const candidates=placed.filter(b=>overlap(p,b)&&
      (p.parent===b||p.group!==b.group||b.lift<p.lift)&&((fit&&p.parent)||levels[b.i]<levels[p.i]-.001));
     const update=(s,m)=>{
      if(s.m===m)return;
      fitted[s.i]=m;
      Object.assign(s,sheet(s.l,m,s.i,bulk))
     };
     if(fit){
      const support=Conform.pick(p,candidates,levels,supports[p.i]);
      if(support){
       supports[p.i]=support.i;
       update(p,Conform.fit(p,support,levels[p.i],levels,candidates))
      }
     }
     if(tucks?.length){
      const under=candidates.filter(b=>levels[b.i]<levels[p.i]-.001);
      // On a shared plane the earlier sheet is painted underneath its
      // sibling. Let a crossing locally reverse that order without changing
      // the plane's level or treating a peer as an ordinary support.
      for(const b of placed){
       if(b.group===p.group&&b.i<p.i&&Math.abs(levels[b.i]-levels[p.i])<=.001&&overlap(p,b))under.push(b)
      }
      for(const op of tucks){
       // An inserted tab may reach a higher or coplanar ledge without
       // raising its whole sheet. Still consider that named recipient.
       const target=(op.mask||op.region)&&visible.get(op.targetId);
       const list=target&&target.i<p.i&&placed.includes(target)&&overlap(p,target)&&!under.includes(target)
        ?[...under,target]:under;
       Tuck.apply(p,op,levels,list,update,visible)
      }
     }
    }
    placed.push(p);
    if(levels[p.i]>=(levels[highest]||0))highest=p.i
   }
  }
  for(const a of sheets){
   const {i,x,y,t,l}=a,level=levels[i];
   const below=sheets.filter(b=>levels[b.i]<level-.01&&overlap(a,b)).sort((a,b)=>levels[b.i]-levels[a.i]);
   const bent=sheets.filter(b=>b!==a&&b.bent&&overlap(a,b));
   function profile(u,v){
    // A named joint only has adhesive where its two pieces touch in XY.
    // Avoid filling overhangs or driving a pad through another sheet.
    const parent=a.parent;
    let target;
    if(parent){
     const U=u+x-parent.x,V=v+y-parent.y;
     if(!parent.has(U,V))return null;
     target=levels[parent.i]+parent.rise(U,V)
    }
    let high=-Infinity;
    for(let k=0;k<below.length;k++){
     const b=below[k],U=u+x-b.x,V=v+y-b.y;
     if(b.has(U,V)){
      const z=levels[b.i]+b.rise(U,V);
      if(z>high)high=z
     }
    }
    if(parent)return high>target+.01?null:target;
    return high===-Infinity||high<a.sill?null:high
   }
   function omit(u,v){
    // Edge glue has no spacer. Never fill the air under a raised centre.
    if(l.conform&&l.gap===0&&l.bond==='paste')return true;
    if(a.bent&&Math.abs(a.curve(u,v))>.7)return true;
    for(const b of bent){
     const U=u+x-b.x,V=v+y-b.y;
     if(!b.has(U,V)||b.curve(U,V)>-.45)continue;
     const z=levels[b.i]+b.rise(U,V);
     if(z>=levels[supports[i]]-t&&z<=level+1)return true
    }
    return false
   }
   const height=i?Math.max(0,level-t):0;
   contacts[i]={id:l.id,height,level,bulk:t,bond:l.bond,key:padKey(a,below,bent,levels,supports[i]),profile,omit,top:(u,v)=>level+a.rise(u,v),
    under:(u,v)=>level-a.drop(u,v),bent:a.bent||bent.length>0,gap:l.gap}
  }
  SeamInk.combine(layers,fitted);
  const result={levels,supports,steps,contacts,n,sprites:fitted,distance:levels[highest]};
  saved.set(first,{sig,sprites,result});return result
 }
 return {layout}
})();
