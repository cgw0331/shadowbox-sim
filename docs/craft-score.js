'use strict';
// Score the finished paper, not the command log. Runs on demand only.
// Sheet positions and heights are taken from the same solver as exports.
const CraftScore=(()=>{
 const {min,max,abs,sqrt,round,ceil,floor}=Math;
 const unit=v=>min(1,max(0,v)),sum=a=>a.reduce((v,n)=>v+n,0);
 const empty=()=>({score:0,difficulty:0,stars:0,count:0,levels:0,cutCm:0,totalHeightMm:0,
  quality:[0,0,0,0],challenge:[0,0,0,0,0],holes:0,shaped:0,finished:0,supported:0,overlaps:0,duplicates:0});

 // Remove flecks below the sampling resolution and close isolated pinholes.
 // Keep intentional jagged cuts and interior windows intact.
 function clean(a,w){
  const queue=new Int32Array(a.length);
  let holes=0;
  for(let i=0;i<a.length;i++){
   const bit=a[i];if(bit>1)continue;
   const seen=bit+2;
   let n=1;queue[0]=i;a[i]=seen;
   for(let j=0;j<n;j++){
    const k=queue[j];
    if(a[k-1]===bit){a[k-1]=seen;queue[n++]=k-1}
    if(a[k+1]===bit){a[k+1]=seen;queue[n++]=k+1}
    if(a[k-w]===bit){a[k-w]=seen;queue[n++]=k-w}
    if(a[k+w]===bit){a[k+w]=seen;queue[n++]=k+w}
   }
   if(n<4&&i!==0)for(let j=0;j<n;j++)a[queue[j]]=seen^1;
   else if(!bit&&i!==0)holes++
  }
  // A one-cell transparent border is always part of the outside air.
  for(let i=0;i<a.length;i++)a[i]&=1;
  return holes
 }

 // A four-direction perimeter estimate avoids measuring staircase pixels
 // as separate little cuts. Narrow paper and negative spaces both count.
 function describe(a,w,h,mm){
  const holes=clean(a,w);
  let xy=0,diag=0,area=0,narrow=0,left=w,right=0,top=h,bottom=0;
  const limit=1.6/mm;
  function spans(start,step,n){
   let prev=-1;
   for(let k=0,i=start;k<n;k++,i+=step)if(a[i]!==a[i-step]){
    if(prev>=0&&k-prev<=limit)narrow++;
    prev=k;xy++
   }
  }
  for(let y=1;y<h-1;y++)spans(y*w+1,1,w-1);
  for(let x=1;x<w-1;x++)spans(w+x,w,h-1);
  for(let y=1;y<h-1;y++)for(let x=1,i=y*w+1;x<w-1;x++,i++){
   if(!a[i])continue;
   area++;left=min(left,x);top=min(top,y);right=max(right,x);bottom=max(bottom,y);
   diag+=4-a[i-w-1]-a[i-w+1]-a[i+w-1]-a[i+w+1]
  }
  if(!area)return null;
  const length=(xy+diag*Math.SQRT1_2)/(1+Math.SQRT2);
  const width=right-left+1,height=bottom-top+1;
  // Excess contour over its bounding rectangle rewards changes of
  // direction, without classifying a simple, long strip as fur.
  const excess=max(0,xy/(2*(width+height))-1);
  const outline=.85+13*Math.log2(1+excess);
  const fine=min(7,15*narrow/xy+unit(1-sqrt(area)*mm/6)*2.4);
  return {area,holes,outline,fine,length:length*mm}
 }

 function inkCoverage(l,m){
  if(l.edgeInk||l.edgeMatch)return 1;
  // Manual brush marks cover just the actual coloured contour segments.
  const rgb=m.edgePaint?.rgb;
  if(!rgb?.length)return 0;
  const tint=parseInt(m.edgeTint.slice(1),16);
  let changed=0;
  for(let i=0;i<rgb.length;i+=3)
   if(((rgb[i]<<16)|(rgb[i+1]<<8)|rgb[i+2])!==tint)changed++;
  return changed*3/rgb.length
 }

 function measure(studio=S){
  const out=empty();
  const layers=Depth.order(Assembly.flatten(studio.layers.filter(l=>!l.hidden)).filter(l=>!l.hidden));
  if(layers.length<2)return out;
  const {levels,contacts}=Depth.layout(layers,studio);
  const {w,h,b=0}=studio;
  // Keep the probe grid bounded even for very large personal artwork.
  // Cut measurements follow the default print scale used in Cutting plan.
  const step=max(1,min(w,h)/336,max(w,h)/680);
  const margin=ceil((b+min(w,h)*.2)/step)+1;
  const cols=ceil(w/step)+2*margin,rows=ceil(h/step)+2*margin;
  const mm=step*min(63/min(w,h),180/w,228/h);
  const owner=new Int16Array(cols*rows).fill(-1);
  const tops=new Float32Array(cols*rows);
  const records=[],order=layers.map((_,i)=>i).sort((i,j)=>levels[i]-levels[j]||i-j);
  const seen=new Map();
  for(const i of order){
   const l=layers[i],m=studio.sprite(l),contact=contacts[i],z=levels[i],base=l.id==='base';
   const t=Pieces.mapFor(m.tex),ox=m.x+l.x,oy=m.y+l.y;
   const W=ceil(t.w/step)+2,H=ceil(t.h/step)+2;
   const a=new Uint8Array(W*H);
   const thinMat=l.frame&&MatFrame.inset(w,h,b,l.frame)<2*step;
   // Sample in local print coordinates, so dragging a piece cannot change
   // its cutting difficulty or manufacture more teeth along the outline.
   for(let y=1;y<H-1;y++){
    const off=min(t.h-1,floor((y-.5)*step))*t.w;
    for(let x=1;x<W-1;x++){
     let keep=t.a[off+min(t.w-1,floor((x-.5)*step))]>=96;
     // A narrow window mat can be thinner than a probe. Sample the
     // corners too, so the window remains closed around all four sides.
     if(!keep&&thinMat){
      const x1=floor((x-1)*step),x2=min(t.w,ceil(x*step))-1;
      const y1=floor((y-1)*step)*t.w,y2=(min(t.h,ceil(y*step))-1)*t.w;
      keep=max(t.a[x1+y1],t.a[x2+y1],t.a[x1+y2],t.a[x2+y2])>=96
     }
     a[y*W+x]=keep?1:0
    }
   }
   const shape=base?null:describe(a,W,H,mm);
   if(!base&&!shape)continue;
   const x0=round(ox/step)+margin-1,y0=round(oy/step)+margin-1;
   let contactArea=0,crossing=0,edges=0,rolled=0,hash=2166136261;
   const stride=max(1,floor((shape?.area||0)/1800));
   let probe=0;
   const below=new Set(),f=m.field;
   const r=records[i]={i,l,z,shape,below,ox,oy,grounded:base,visible:0,high:-Infinity};
   for(let y=1;y<H-1;y++){
    const gy=y+y0;if(gy<0||gy>=rows)continue;
    const v=min(t.h-.5,(y-.5)*step);
    for(let x=1,k=y*W+1;x<W-1;x++,k++){
     if(!a[k])continue;
     const gx=x+x0;if(gx<0||gx>=cols)continue;
     const j=gy*cols+gx,u=min(t.w-.5,(x-.5)*step);
     const top=f?contact.top(u,v):z;
     if(!base){
      hash=Math.imul(hash^k,16777619);
      const support=owner[j];
      // Overhang is allowed, but loose scraps completely outside the
      // card must connect through another layer to count as part of it.
      if(!r.grounded&&support>=0&&records[support].grounded)r.grounded=true;
      if(support>0&&z-levels[support]>.05)below.add(support);
      if(support>=0&&probe++%stride===0){
       const gap=contact.under(u,v)-tops[j];
       if(gap< -1.5&&levels[support]<z-.01)crossing++;
       // A small touch or a real seated spacer can carry a bent sheet.
       // A high pinned plane without a pad is not magically supported.
       if(gap>=-1.5&&(gap<=1.5||((l.bond||l.gap>0)&&!contact.omit(u,v)&&contact.profile(u,v)!=null)))contactArea++;
      }
      if(!a[k-1]||!a[k+1]||!a[k-W]||!a[k+W]){
       edges++;
       if(f?.press)rolled+=unit((f.press[min(f.rows-1,round(v/f.dy))*f.cols+min(f.cols-1,round(u/f.dx))]||0)/.48)
      }
     }
     if(owner[j]<0||tops[j]<=top){tops[j]=top;owner[j]=i}
    }
   }
   if(base)continue;
   r.key=W+':'+shape.area+':'+hash;
   r.seat=unit(contactArea*stride/(shape.area*.12))*(1-unit(crossing*stride/(shape.area*.3)));
   r.finish=max(inkCoverage(l,m),rolled/max(1,edges));
   r.mean=0;r.variance=0
  }
  // Visibility and relief use only the final frontmost surfaces. An
  // underlying support still carries the sheet, without earning fake cuts.
  for(let j=0;j<owner.length;j++){
   const i=owner[j];if(i<=0)continue;
   const r=records[i],top=tops[j],dz=top-r.z-r.mean;
   r.high=max(r.high,top);r.mean+=dz/++r.visible;
   r.variance+=dz*(top-r.z-r.mean)
  }
  const useful=[];
  for(const i of order.reverse()){
   const r=records[i];if(!r?.shape)continue;
   // Count coincident duplicates once, including sub-millimetre nudges.
   const copies=seen.get(r.key)||[];
   if(copies.some(p=>max(abs(p.ox-r.ox),abs(p.oy-r.oy))<.55*step/mm)){out.duplicates++;continue}
   if(!r.grounded||r.visible<max(2,r.shape.area*.005))continue;
   copies.push(r);seen.set(r.key,copies);
   useful.push(r)
  }
  if(!useful.length)return out;
  const included=new Set(useful.map(r=>r.i));
  let separation=Infinity,assembly=0,relief=0,finish=0,outline=0,fine=0,joints=0,peak=0,delicate=0;
  for(const r of useful){
   const {z,shape,l,seat}=r;
   if(separation-z>=1.25){separation=z;out.levels++}
   if([...r.below].some(i=>included.has(i)))out.overlaps++;
   if(seat>=.5)out.supported++;
   if(r.finish>=.9)out.finished++;
   if(l.tapedTo||l.bond)joints++;
   out.holes+=shape.holes;out.cutCm+=shape.length/10;
   out.totalHeightMm=max(out.totalHeightMm,r.high/15);
   // The standard deviation measures actual volume, not a flat Z offset.
   // A local curve can be effective without covering the entire artwork.
   const sculpture=unit((sqrt(max(0,r.variance/r.visible))-.15)/2.3);
   if(sculpture>=.3)out.shaped++;
   relief+=sculpture;finish+=r.finish;assembly+=seat*(l.bond||l.tapedTo?1:.8);
   outline+=shape.outline;fine+=shape.fine;
   peak=max(peak,shape.outline);delicate=max(delicate,shape.fine)
  }
  const count=out.count=useful.length;
  out.cutCm=round(out.cutCm*10)/10;out.totalHeightMm=round(out.totalHeightMm*100)/100;
  out.quality=[
   round(18*unit(out.levels/5)+12*unit(out.overlaps/6)),
   round(30*assembly/count),
   round(16*unit(relief/(count*.55))+9*unit(relief/8)),
   round(15*finish/count)
  ];
  out.challenge=[
   round(min(30,outline*.38+peak*.62)),round(min(25,fine*.45+delicate*.55)),min(15,out.holes*5),
   round(min(20,.65*(count-1)+out.overlaps*.8+joints*.3)),round(10*unit(relief/9))
  ];
  out.score=sum(out.quality);out.difficulty=sum(out.challenge);
  out.stars=min(5,1+floor(out.difficulty/20));
  return out
 }
 return Object.freeze({measure})
})();
