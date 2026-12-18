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
 // Area tucks use the actual paper stencil, not an oriented rectangle.
 // Contacts are constrained all the way through the receiving lip. Ease
 // back from them only through selected paper, and let an unsupported lip
 // settle on the free side without lifting a neighbouring strand.
 function areaLanding(item,lower,op){
  const m=op.region,a=pixels(m),ox=item.x-lower.x,oy=item.y-lower.y;
  const [bx,by]=op.points[1],fade=op.feather??12;
  const halo=Math.ceil(fade),x0=Math.max(Math.floor(m.x)-halo,Math.min(0,Math.floor(-ox)));
  const y0=Math.max(Math.floor(m.y)-halo,Math.min(0,Math.floor(-oy)));
  const w=Math.ceil(m.x+m.w)+halo-x0,h=Math.ceil(m.y+m.h)+halo-y0;
  if(w<=0||h<=0)return null;
  const kind=new Uint8Array(w*h),distance=new Float32Array(w*h);
  let best=Infinity,u,v;
  // Bit 1 follows the chosen sheet. Bit 2 follows the other sheet.
  // Only points at actual contact share both bits and seed both ramps.
  for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
   const x=x0+i+.5,y=y0+j+.5,p=Math.floor(x-m.x),q=Math.floor(y-m.y);
   const upper=item.has(x,y),below=lower.has(x+ox,y+oy);
   if(upper&&p>=0&&p<m.w&&q>=0&&q<m.h&&a[q*m.w+p]>=96){
    if(below){
     kind[k]=3;
     const d=(x-bx)**2+(y-by)**2;
     if(d<best){best=d;u=x+ox;v=y+oy}
     continue
    }
    kind[k]=1
   }else if(!upper&&below)kind[k]=2;
   distance[k]=fade+1
  }
  if(!Number.isFinite(best))return null;
  if(fade){
   // Shortest paths in print pixels. A cut or a hole interrupts a ramp;
   // neighbouring strands cannot communicate across transparent air.
   for(const step of [1,-1]){
    const row=step*w;
    for(let j=0,k=step>0?0:w*h-1;j<h;j++)for(let i=0;i<w;i++,k+=step){
     const bit=kind[k];
     if(!bit||bit===3)continue;
     let d=distance[k];
     if(i&&(kind[k-step]&bit))d=Math.min(d,distance[k-step]+1);
     if(j){
      if(kind[k-row]&bit)d=Math.min(d,distance[k-row]+1);
      if(i&&(kind[k-row-step]&bit))d=Math.min(d,distance[k-row-step]+Math.SQRT2);
      if(i+1<w&&(kind[k-row+step]&bit))d=Math.min(d,distance[k-row+step]+Math.SQRT2)
     }
     distance[k]=d
    }
   }
  }
  // Pin every vertex incident to a selected contact. Sampling just the
  // nearest texel would miss narrow tips between two mesh rows.
  function weight(x,y,pad,f){
   x-=x0+.5;y-=y0+.5;
   // An oblique ray can hit the outer half of a boundary texel.
   // Constrain all triangles touching it, not just its centre. The
   // stencil still determines which exact print pixels can tuck.
   const rim=(op.seam ? .5 : 0)-1e-5;
   const rx=(f?.dx||1)+rim,ry=(f?.dy||1)+rim,bit=pad?2:1;
   const left=Math.max(0,Math.ceil(x-rx)),right=Math.min(w-1,Math.floor(x+rx));
   const top=Math.max(0,Math.ceil(y-ry)),bottom=Math.min(h-1,Math.floor(y+ry));
   let d=fade+1;
   for(let j=top;j<=bottom;j++)for(let i=left,k=j*w+i;i<=right;i++,k++){
    if(kind[k]&bit){
     if(!distance[k])return 1;
     if(distance[k]<d)d=distance[k]
    }
   }
   return d<fade?1-smooth(d/fade):0
  }
  return {u,v,weight,...areaClips(m,a,ox,oy,item.has)}
 }
 // A mesh vertex belongs to adjacent texels on both sides of a cut.
 // Keep the exact print stencil, without retaining the distance field.
 function areaClips(m,a,ox,oy,has){
  const chosen=(x,y)=>{
   const i=Math.floor(x-m.x),j=Math.floor(y-m.y);
   return i>=0&&i<m.w&&j>=0&&j<m.h&&a[j*m.w+i]>=96
  };
  return {chosen,receiving:(x,y)=>!has(x-ox,y-oy)||chosen(x-ox,y-oy)}
 }
 // Measure the distance along each sheet to the *join*, not to every cut
 // in the artwork. The two grids need not have matching sizes or origins.
 // Zero is air, 1 is the free approach, 2 is paper under the lip.
 function seamBand(s,f,item,lower,op,weight,patch){
  const {cols,rows,dx,dy}=f,n=cols*rows,receiver=s===lower;
  // A transition narrower than a triangle cannot be represented on the
  // coarser side of a joint. Reserve a few samples for the falloff.
  const pitch=Math.max(dx,dy,item.w/456,item.h/456,lower.w/456,lower.h/456);
  const width=Math.max(4*pitch,op.seam);
  const ox=s.x-item.x,oy=s.y-item.y,other=receiver?item:lower;
  const kind=new Uint8Array(n),dist=new Float32Array(n).fill(Infinity);
  const near=new Int32Array(n),amount=new Float32Array(n);
  let hits=0;
  for(let j=0,k=0;j<rows;j++)for(let i=0;i<cols;i++,k++){
   const x=i*dx,y=j*dy;
   // Keep every mesh vertex incident to a masked contact, even if its
   // centre lands just outside an antialiased cut on either sheet.
   const w=patch?.[k]>=0?patch[k]:weight(x+ox,y+oy,receiver ? .26:0,f);
   if(op.region&&w===1){kind[k]=2;hits++;continue}
   if(!covers(s,x,y))continue;
   kind[k]=1;
   if(!op.region&&w>=.5&&covers(other,x+s.x-other.x,y+s.y-other.y)){kind[k]=2;hits++}
  }
  if(!hits)return null;
  // An open edge and the boundary between two overlapping pieces are both
  // lips. Starting from contact keeps a separate strand across a cut intact.
  for(let j=0,k=0;j<rows;j++)for(let i=0;i<cols;i++,k++){
   if(kind[k]!==2)continue;
   if(!i||!j||i===cols-1||j===rows-1||
     kind[k-1]!==2||kind[k+1]!==2||kind[k-cols]!==2||kind[k+cols]!==2){
    dist[k]=0;near[k]=k
   }
  }
  const diagonal=Math.hypot(dx,dy),guard=Math.max(dx,dy)*1.55;
  function spread(k,q,d){
   const v=dist[q]+d;
   if(v<dist[k]&&v<width+guard){dist[k]=v;near[k]=near[q]}
  }
  for(const step of [1,-1]){
   const row=step*cols;
   for(let j=0,k=step===1?0:n-1;j<rows;j++)for(let i=0;i<cols;i++,k+=step){
    if(!kind[k]||!dist[k])continue;
    if(i)spread(k,k-step,dx);
    if(!j)continue;
    spread(k,k-row,dy);
    if(i&&(kind[k-step]||kind[k-row]))spread(k,k-row-step,diagonal);
    if(i+1<cols&&(kind[k+step]||kind[k-row]))spread(k,k-row+step,diagonal)
   }
  }
  // Only compress the residual stock. Never replace an embossing stroke,
  // change the artwork or make a permanent edit to the receiving layer.
  const press=f.press?.slice()||new Float32Array(n);
  for(let k=0;k<n;k++)if(dist[k]<Infinity){
   const t=amount[k]=1-smooth((dist[k]-guard)/width);
   press[k]+=(1-press[k])*.9*t
  }
  return {kind,amount,near,press,pitch,width}
 }
 function deform(s,offset,target,corrections,insert=false,clip=null,blend=null){
  const m=s.m,f=m.field||EdgeField.build(m.tex);
  const {cols,rows,dx,dy}=f,top=f.top.slice(),curl=f.curl?.slice()||new Float32Array(top.length);
  const patch=corrections?.(s,f),tucked=insert?(f.tucked?.slice()||new Uint8Array(top.length)):null;
  const band=blend?.(s,f,patch);
  if(band)band.grid={...f,press:band.press,blended:true};
  // Preserve earlier bends outside the new mask. Unrestricted tucks
  // applied later still participate in ordinary 3D depth comparisons.
  let stencil=f.stencil;
  if(clip){
   stencil={test:[...(stencil?.test||[]),clip],base:stencil?.base||{curl:f.curl,tucked:f.tucked}}
  }else if(stencil){
   stencil={test:stencil.test,base:{curl:stencil.base.curl?.slice()||new Float32Array(top.length),
    tucked:stencil.base.tucked?.slice()||new Uint8Array(top.length)}}
  }
  let lo=0,hi=0,changed=false;
  for(let j=0,k=0;j<rows;j++)for(let i=0;i<cols;i++,k++){
   const z=offset(i*dx,j*dy,top[k],k,band?.grid||f,patch?.[k],tucked,band);
   if(z){curl[k]+=z;top[k]+=z;changed=true}
   if(stencil&&!clip&&(z||(tucked?.[k]&&!f.tucked?.[k]))){
    stencil.base.curl[k]=curl[k];stencil.base.tucked[k]=tucked?.[k]||0
   }
   if(top[k]<lo)lo=top[k];if(top[k]>hi)hi=top[k]
  }
  if(!changed&&!insert&&!band)return m;
  return {...m,field:{...(band?.grid||f),top,curl,stencil,...(tucked?{tucked}:{}),uncompressed:f.uncompressed||f},range:[lo,hi],front:null,bleedView:null,
   ...(target?{tuckTarget:target.name,tuckTargetId:target.id}:{})}
 }
 // Paint the fraction of a crossing, never a fixed z offset. A new contact
 // solution can then replay the strokes at any paper thickness or tape gap.
 // Both grids evaluate the same strokes in the upper piece's coordinates.
 function paint(s,f,item,lower,strokes,weight,region){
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
    const initial=weight(x,y,receiver ? .26 : 0,f);
    if(region&&!initial)continue;
    const prior=patch[k]<0?initial:patch[k];
    patch[k]=prior+alpha*((under?1:0)-prior)
   }
  }
  return patch
 }
 function apply(item,op,levels,candidates,update,visible){
  const [[ax,ay],[bx,by]]=op.points,len=Math.hypot(bx-ax,by-ay);
  if((len<1&&!op.region)||!candidates.length)return;
  const dx=(bx-ax)/(len||1),dy=(by-ay)/(len||1),r=op.radius,slack=op.height;
  // Prefer material directly underneath the end grip. Search the trailing
  // half of the stroke for a contact if its very tip overhangs the edge.
  const chosen=op.targetId&&candidates.find(p=>p.l.id===op.targetId&&p.l.id!=='base');
  // A selected piece may move away or rise above the strand. Do not
  // silently substitute another sheet while the selected one still exists.
  if(op.targetId&&!chosen&&(op.mask||op.region||visible?.has(op.targetId)))return;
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
  const tab=op.region?chosen&&areaLanding(item,chosen,op):
   op.mask&&chosen&&landing(item,chosen,op.mask,ax,ay,dx,dy,len);
  // An edited-away selection must not fall back to a rectangular tuck.
  if(op.region&&!tab)return;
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
  function weight(x,y,pad,f){
   if(op.region)return tab.weight(x,y,pad,f);
   const along=(x-ax)*dx+(y-ay)*dy;
   if(along<=0)return 0;
   const side=(y-ay)*dx-(x-ax)*dy;
   if(tab)return tab.weight(along,side,pad);
   const w=Math.hypot(side,Math.max(0,along-len)*1.35)/r;
   return (1-smooth((w-.47-pad)/.53))*smooth((along/len-.10)/(.78-pad))
  }
  const corrections=op.refine?.length?(s,f)=>paint(s,f,item,lower,op.refine,weight,op.region):null;
  const blend=op.seam>0?(s,f,patch)=>seamBand(s,f,item,lower,op,weight,patch):null;
  // If the recipient sits directly on the board, locally lever it up by
  // just the missing clearance. Never push a tip through the backing card.
  let lifted=false,edge=z1-lower.drop(U,V);
  if(underneath.length||blend){
   const lift=(x,y,z,k,f,patch,_,band)=>{
    const u=x-x0,v=y-y0,w=patch>=0?patch:weight(u,v,.26,f);
    if(!w)return 0;
    const support=floor(x+lower.x,y+lower.y);
    if(!Number.isFinite(support))return 0;
    let available=z1-lower.drop(x,y)-support;
    const compact=.9*(band?.amount[k]||0);
    if(compact)available+=lower.t*(f.instant?.999:.99)*compact*(1-(lower.m.field?.press?.[k]||0));
    // The two meshes sample a curved lip at different positions. Allow
    // for the steepest gauge change across one cell in the transition.
    // No added clearance at the seam itself or on uncompressed stock.
    const t=band?.amount[k]||0;
    const reserve=t>0&&t<1?Math.min(compact,2.4*band.pitch/band.width*4*t*(1-t)):0;
    return w*Math.max(0,item.t*(1-compact+reserve)+slack+.06-available)
   };
   // An overhang follows the original contact height. Edits inside
   // overlap should not pull the hanging part along with them.
   if(corrections&&!blend)edge+=lift(U,V);
   const receiver=deform(lower,lift,null,corrections,false,tab?.receiving,blend);
   lifted=receiver!==lower.m;
   update(lower,receiver);
   if(!corrections||blend)edge=z1-lower.drop(U,V)
  }
  const result=deform(item,(x,y,z,k,f,patch,tucked,band)=>{
   const w=patch>=0?patch:weight(x,y,0,f);
   const ease=band?.kind[k]===1&&op.region&&patch===undefined?band.amount[k]:0;
   // A lasso must reverse depth only inside its exact stencil. Outside,
   // ease the front down towards the nearest lip, leaving the original
   // emboss and bend unchanged at the far side of the transition.
   if(ease){
    const q=band.near[k],px=(q%f.cols)*f.dx+x0,py=Math.floor(q/f.cols)*f.dy+y0;
    const u=Math.max(0,Math.min(lower.w-1e-5,px)),v=Math.max(0,Math.min(lower.h-1e-5,py));
    const thick=item.t*(1-(f.instant?.999:.99)*f.press[k]);
    const lip=z1+lower.rise(u,v),support=floor(x+item.x,y+item.y);
    const front=lower.has(x+x0,y+y0);
    const dest=front?Math.max(lip,z1+lower.rise(x+x0,y+y0))+thick:lip;
    const zHere=z0+z;
    return Math.max(support+thick,zHere+(dest-zHere)*ease)-zHere
   }
   if(!w&&!(tab&&patch>=0))return 0;
   // Continue the local edge height into the approach instead of jumping
   // from the far tip's level to the near side of an embossed lip.
   const u=tab?Math.max(0,Math.min(lower.w-1e-5,x+x0)):x+x0;
   const v=tab?Math.max(0,Math.min(lower.h-1e-5,y+y0)):y+y0;
   const under=band?.kind[k]===2||patch>=0||lower.has(u,v)?z1-lower.drop(u,v):edge;
   const material=item.t*(1-(f.instant?.999:.99)*(f.press?.[k]||0));
   // Use the full mesh tolerance on tabs so a fractional edge does
   // not pierce a curved support, even with the depth set to zero.
   const a=band?.amount[k]||0;
   const tolerance=a>0&&a<1?Math.min(.12,1.1*band.pitch/band.width)*item.t*4*a*(1-a):0;
   const depth=Math.max(floor(x+item.x,y+item.y)+material,under-slack-(tab ? .06 : .03)-tolerance);
   if(tab){
    // An elevated recipient can also pull the tongue up. A refinement
    // painted back over the lip must clear the recipient on a shared plane.
    tucked[k]=w>0?1:0;
    const over=patch>=0?Math.max(0,z1+lower.rise(u,v)+material+.03-z0-z):0;
    return (1-w)*over+w*(depth-z0-z)
   }
   return w*Math.min(0,depth-z0-z)
  },lower.l,corrections,!!tab,tab?.chosen,blend);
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
