'use strict';
// One pressure sweep represents one stylus pass, regardless of event frequency.
// Grid nodes include both ends of each axis. Heights use source-image pixels.
const EdgeField=(()=>{
  const masks=new WeakMap(),modes=new Set(['raise','dent','smooth','edge','compress','unpress']);
  const clamp=(v,a,b)=>v<a?a:v>b?b:v;
  let previous=null;
  // Each cell records whether its native pixels include air, paper, or both.
  // This preserves narrow cuts, even when an opening is thinner than a cell.
  function rimMap(tex,cols,rows,dx,dy){
    const cached=masks.get(tex);
    if(cached&&cached.cols===cols&&cached.rows===rows)return cached;
    const w=tex.width,h=tex.height,n=cols*rows;
    const alpha=tex.getContext('2d').getImageData(0,0,w,h).data;
    const cells=new Uint8Array(n),distance=new Float32Array(n),outside=new Uint8Array(n);
    const nearest=new Int32Array(n);
    const xb=new Int32Array(cols);
    for(let x=0;x<cols;x++)xb[x]=Math.round(dx*x);
    for(let y=0;y<rows-1;y++){
      const first=Math.round(y*dy),last=Math.round((y+1)*dy);
      for(let x=0;x<cols-1;x++){
        let bits=0;
        for(let yy=first;yy<last&&bits!==3;yy++){
          const end=(yy*w+xb[x+1])*4;
          for(let p=(yy*w+xb[x])*4+3;p<end;p+=4)bits|=alpha[p]>=8?2:1;
        }
        cells[y*cols+x]=bits;
      }
    }
    // A border of air outside the texture makes a flush rectangular cut a rim
    // too. Interior holes and exterior contours seed the same distance field.
    for(let y=0;y<rows;y++)for(let x=0,i=y*cols;x<cols;x++,i++){
      const bits=(y&&x?cells[i-cols-1]:1)|(y&&x<cols-1?cells[i-cols]:1)|
                 (y<rows-1&&x?cells[i-1]:1)|(y<rows-1&&x<cols-1?cells[i]:1);
      distance[i]=bits===3?0:1e6;outside[i]=bits===1?1:0;nearest[i]=i;
    }
    const diag=Math.hypot(dx,dy);
    // Eight-neighbor chamfer transform in physical texture units.
    for(let pass=0;pass<2;pass++){
      const step=pass?-1:1,v=step*cols;
      for(let j=0;j<rows;j++){
        const y=pass?rows-1-j:j;
        for(let k=0;k<cols;k++){
          const x=pass?cols-1-k:k,i=y*cols+x;
          if(!distance[i])continue;
          let best=distance[i],from=i;
          if(k&&distance[i-step]+dx<best){best=distance[i-step]+dx;from=i-step}
          if(j){
            if(distance[i-v]+dy<best){best=distance[i-v]+dy;from=i-v}
            if(k&&distance[i-v-step]+diag<best){best=distance[i-v-step]+diag;from=i-v-step}
            if(k<cols-1&&distance[i-v+step]+diag<best){best=distance[i-v+step]+diag;from=i-v+step}
          }
          distance[i]=best;nearest[i]=nearest[from];
        }
      }
    }
    const result={cols,rows,distance,outside,nearest};
    masks.set(tex,result);return result;
  }
  // A pressure profile uses the nearest segment, not a series of circular
  // dabs. Dragging slowly cannot over-compress a spot in a single pass.
  function sweep(grid,points,radius,weights){
    const {cols,rows,dx,dy}=grid;
    let x0=cols,y0=rows,x1=-1,y1=-1,ax=points[0][0],ay=points[0][1];
    const rr=radius*radius;
    for(let k=points.length===1?0:1;k<points.length;k++){
      const bx=points[k][0],by=points[k][1],vx=bx-ax,vy=by-ay,l2=vx*vx+vy*vy;
      if(k<points.length-1&&l2<Math.min(25,rr*.01))continue;
      const left=Math.max(0,Math.floor((Math.min(ax,bx)-radius)/dx));
      const right=Math.min(cols-1,Math.ceil((Math.max(ax,bx)+radius)/dx));
      const top=Math.max(0,Math.floor((Math.min(ay,by)-radius)/dy));
      const bottom=Math.min(rows-1,Math.ceil((Math.max(ay,by)+radius)/dy));
      const il=l2?1/l2:0;
      for(let y=top;y<=bottom;y++){
        const v=y*dy-ay;
        for(let x=left,i=y*cols+left;x<=right;x++,i++){
          const u=x*dx-ax,t=clamp((u*vx+v*vy)*il,0,1),a=u-t*vx,b=v-t*vy;
          const strength=1-(a*a+b*b)/rr;
          if(strength>weights[i])weights[i]=strength;
        }
      }
      x0=Math.min(x0,left);x1=Math.max(x1,right);y0=Math.min(y0,top);y1=Math.max(y1,bottom);
      ax=bx;ay=by;
    }
    return {x0,x1,y0,y1};
  }
  function blur(src,temp,cols,rows,rx,ry){
    for(let y=0;y<rows;y++){
      let sum=0,base=y*cols;
      for(let x=0;x<=rx;x++)sum+=src[base+x];
      for(let x=0;x<cols;x++){
        temp[base+x]=sum;
        if(x+rx+1<cols)sum+=src[base+x+rx+1];
        if(x>=rx)sum-=src[base+x-rx];
      }
    }
    for(let x=0;x<cols;x++){
      let sum=0;
      for(let y=0;y<=ry;y++)sum+=temp[y*cols+x];
      for(let y=0;y<rows;y++){
        src[y*cols+x]=sum;
        if(y+ry+1<rows)sum+=temp[(y+ry+1)*cols+x];
        if(y>=ry)sum-=temp[(y-ry)*cols+x];
      }
    }
  }
  // Subpixel rounding for stylus work. Smooth the signed distances on both
  // sides of the outline, so diagonal steps do not cast radial streaks in
  // the highlight. The hard alpha mask still controls the actual silhouette.
  function roundedDistance(map,dx,dy){
    if(map.rounded)return map.rounded;
    const {distance,outside,cols,rows}=map;
    const d=distance.slice(),temp=new Float32Array(d.length),norm=new Float32Array(d.length).fill(1);
    for(let i=0;i<d.length;i++)if(outside[i])d[i]=-d[i];
    const rx=Math.min(2,cols-1),ry=Math.min(2,rows-1);
    for(let j=0;j<2;j++){
      blur(d,temp,cols,rows,rx,ry);blur(norm,temp,cols,rows,rx,ry);
    }
    for(let y=0,i=0;y<rows;y++)for(let x=0;x<cols;x++,i++){
      const frame=Math.min(dx*Math.min(x,cols-1-x),dy*Math.min(y,rows-1-y));
      d[i]=clamp(d[i]/norm[i],0,frame);
    }
    return map.rounded=d;
  }
  function smoothSnapshot(grid,outside,radius){
    const {top,cols,rows,dx,dy}=grid;
    const rx=clamp(Math.round(radius*.26/dx),1,cols-1),ry=clamp(Math.round(radius*.26/dy),1,rows-1);
    const z=top.slice(),weight=new Float32Array(z.length),temp=new Float32Array(z.length);
    for(let i=0;i<z.length;i++)weight[i]=1-outside[i];
    for(let i=0;i<2;i++){
      blur(z,temp,cols,rows,rx,ry);blur(weight,temp,cols,rows,rx,ry);
    }
    for(let i=0;i<z.length;i++)if(weight[i])z[i]/=weight[i];
    return z;
  }
  // Interpolate saved heights and compression onto the child paper grid.
  function inherit(seed,grid,map){
    const {cols,rows,dx,dy,top,press}=grid;
    const {width:w,height:h}=seed;
    for(let y=0,i=0;y<rows;y++)for(let x=0;x<cols;x++,i++){
      if(map.outside[i])continue;
      const u=clamp((x*dx+seed.x)/seed.dx,0,w-1),v=clamp((y*dy+seed.y)/seed.dy,0,h-1);
      const a=Math.min(w-2,Math.floor(u)),b=Math.min(h-2,Math.floor(v)),p=a+b*w;
      const fx=u-a,fy=v-b,t=fx+fy>1;
      const b1=t?1-fy:fx,c1=t?1-fx:fy,a1=1-b1-c1,k=t?p+w+1:p;
      const z=seed.top[k]*a1+seed.top[p+1]*b1+seed.top[p+w]*c1;
      top[i]=64*Math.atanh(clamp(z/64,-.99999,.99999));
      press[i]=seed.press[k]*a1+seed.press[p+1]*b1+seed.press[p+w]*c1;
      if(seed.frontLoss)grid.frontLoss[i]=seed.frontLoss[k]*a1+seed.frontLoss[p+1]*b1+seed.frontLoss[p+w]*c1
    }
  }
  // Previous projects store a sum of strokes, then apply tanh at display time.
  // Sculpt in actual mesh heights, preserving the legacy accumulator between
  // operations so old pieces and recut fragments can also be reworked.
  const height=v=>64*Math.tanh(v/64);
  const encode=z=>64*Math.atanh(clamp(z,-63,63)/64);
  // A uniformly loaded membrane bows out while cut edges and holes stay
  // fixed. Solve Laplacian(h) = -4 on the paper, giving a paraboloid for a
  // disk. Reach across open interiors first, then refine at mesh spacing.
  function domeShape(grid,map){
    if(map.dome)return map.dome;
    const {cols,dx,dy}=grid,{distance,outside}=map,n=distance.length;
    const reach=new Uint16Array(n),step=Math.max(dx,dy);
    for(let i=0;i<n;i++)if(!outside[i]&&distance[i])
      reach[i]=Math.max(1,Math.floor(.95*distance[i]/step));
    const x2=dx*dx,y2=dy*dy,k=.5/(x2+y2),load=4*k*x2*y2;
    let h=new Float32Array(n),next=new Float32Array(n);
    for(let pass=0;pass<32;pass++){
      for(let i=0;i<n;i++){
        if(!reach[i])continue;
        const s=pass<26?reach[i]:1,t=s*cols;
        next[i]=k*(y2*(h[i-s]+h[i+s])+x2*(h[i-t]+h[i+t]))+load*s*s
      }
      const swap=h;h=next;next=swap
    }
    let peak=0;
    for(let i=0;i<n;i++)peak=Math.max(peak,h[i]);
    if(peak)for(let i=0;i<n;i++)h[i]/=peak;
    return map.dome={h,radius:Math.sqrt(peak)}
  }
  function inflate(grid,map,force){
    const {top}=grid,{h,radius}=domeShape(grid,map);
    if(!radius)return;
    // Measure only the broad bow already present. Add the missing amount
    // underneath local marks, keeping the stylus texture and rolled edges.
    let bow=0,weight=0;
    for(let i=0;i<h.length;i++)if(h[i]){
      bow+=height(top[i])*h[i];weight+=h[i]*h[i]
    }
    const rise=.59*radius,target=57*rise/Math.hypot(57,rise)*force**.86;
    const add=target-Math.max(0,bow/weight);
    if(add<=.001)return;
    for(let i=0;i<h.length;i++)if(h[i]){
      const z=height(top[i]),lift=h[i]*add,room=63-z;
      // Leave headroom on existing tall details with a smooth shoulder.
      if(room>0)top[i]=encode(z+(lift<=.75*room?lift:
        room*(1-.25*Math.exp(3-4*lift/room))))
    }
  }
  // Filter the interior distance at successively wider scales. Only blend
  // across a wide neighbourhood well inside the paper. This rounds off the
  // ridges where two edges meet while keeping thin extensions and holes.
  function cushion(grid,map){
    if(map.cushion)return map.cushion;
    const {cols,rows,dx,dy}=grid,{outside,distance}=map;
    const d=roundedDistance(map,dx,dy).slice(),step=Math.max(dx,dy);
    const tmp=new Float32Array(d.length),smooth=new Float32Array(d.length);
    let max=0;
    for(let i=0;i<d.length;i++){
      if(outside[i]||!distance[i])d[i]=0;
      if(d[i]>max)max=d[i]
    }
    for(let s=1;s*step<max;s*=2){
      const rx=Math.min(s,cols-1),ry=Math.min(s,rows-1);
      const scale=1/((2*rx+1)*(2*ry+1))**2;
      smooth.set(d);
      blur(smooth,tmp,cols,rows,rx,ry);blur(smooth,tmp,cols,rows,rx,ry);
      for(let i=0;i<d.length;i++)if(d[i]){
        const t=clamp((d[i]/(s*step)-.7)/1.7,0,1);
        d[i]+=(smooth[i]*scale-d[i])*t*t*(3-2*t)
      }
    }
    // Ease into the seam with a horizontal tangent. Bound the slope on
    // narrow tongues and the overall rise on large uninterrupted sheets.
    const lip=Math.max(2.4*step,Math.min(16,.24*max));
    for(let i=0;i<d.length;i++)if(d[i]){
      const h=.92*d[i]*d[i]/(d[i]+lip);
      d[i]=56*h/Math.hypot(56,h)
    }
    return map.cushion=d
  }
  // Reverse projections carry 8-bit coverage. Feather the swept footprint
  // before forming the actual relief, without spilling past a mask or onto
  // occluded paper. Work only in the bounding rectangle of this stroke.
  function softenSweep(grid,weights,{x0,y0,x1,y1},radius){
    const {cols,dx,dy}=grid,w=x1-x0+1,h=y1-y0+1;
    const rx=Math.min(w-1,Math.round(.115*radius/dx)),ry=Math.min(h-1,Math.round(.115*radius/dy));
    if(rx<1||ry<1)return;
    const patch=new Float32Array(w*h),tmp=new Float32Array(w*h);
    for(let y=0,k=y0*cols+x0;y<h;y++,k+=cols)patch.set(weights.subarray(k,k+w),y*w);
    blur(patch,tmp,w,h,rx,ry);blur(patch,tmp,w,h,rx,ry);
    // A 100px tip can cover a tiny piece. A texture boundary is missing
    // coverage data, not zero pressure. Normalize the clipped kernel.
    let norm=null;
    if(x0===0||y0===0||x1===cols-1||y1===grid.rows-1){
      norm=new Float32Array(w*h).fill(1);
      blur(norm,tmp,w,h,rx,ry);blur(norm,tmp,w,h,rx,ry)
    }
    const full=((2*rx+1)*(2*ry+1))**2;
    for(let y=y0,j=0;y<=y1;y++)for(let i=y*cols+x0;i<=y*cols+x1;i++,j++){
      const a=weights[i];
      if(!a)continue;
      const t=Math.min(1,a/.24);
      weights[i]=Math.min(1,patch[j]/(norm?norm[j]:full))*t*t*(3-2*t)
    }
  }
  function roundedLift(grid,map,op,weights,bounds,r,force){
    const {top,press,cols}=grid,{x0,x1,y0,y1}=bounds;
    const shape=cushion(grid,map),power=force**.86,tip=.57*r;
    if(!op.all)softenSweep(grid,weights,bounds,r);
    for(let y=y0;y<=y1;y++)for(let i=y*cols+x0;i<=y*cols+x1;i++){
      const a=op.all?1:weights[i];weights[i]=0;
      if(!a||!shape[i])continue;
      // Successive overlapping strokes share a soft height limit. Filling
      // the remaining space avoids a hard crease where two strokes meet.
      const h=shape[i],limit=op.all?h:h*tip/Math.sqrt(h*h+tip*tip);
      const target=power*limit,z=height(top[i]);
      const left=target-Math.max(0,z);
      const load=op.all?1:1-Math.exp(-2.7*a*a*a);
      if(left>0){
        const t=Math.min(1,left/(target*.22));
        top[i]=encode(z+left*load*t*(2-t))
      }
      if(op.face){
        // A raised stroke compacts the underside, never the cut boundary.
        const q=load*force*Math.min(1,h/(.32*r));
        press[i]+=Math.max(0,.45-press[i])*(1-Math.exp(-.5*q))
      }
    }
  }
  function relax(grid,map,weights,bounds,r,response){
    const {top,press,cols,rows,dx,dy}=grid,{outside,distance}=map;
    const {x0,y0,x1,y1}=bounds;
    const z=new Float32Array(top.length),delta=new Float32Array(top.length);
    for(let y=y0;y<=y1;y++)for(let x=x0,i=y*cols+x0;x<=x1;x++,i++){
      const a=weights[i];
      weights[i]=outside[i]?0:a*a*(3-2*a)*(1-press[i]);
      if(weights[i])z[i]=height(top[i])
    }
    // Exchange equal amounts between neighbours. This polishes ridges without
    // steadily losing volume. Only use long hops inside continuous paper.
    const step=Math.max(dx,dy),reach=Math.max(1,.2*r/step);
    for(let s=1;s<=reach;s*=2){
      const t=s*cols;
      for(let y=y0;y<=y1;y++)for(let x=x0,i=y*cols+x0;x<=x1;x++,i++){
        const w=weights[i];
        if(!w||s>1&&distance[i]<s*step)continue;
        if(x+s<=x1&&weights[i+s]){
          const q=.22*response*Math.min(w,weights[i+s])*(z[i+s]-z[i]);
          delta[i]+=q;delta[i+s]-=q
        }
        if(y+s<=y1&&weights[i+t]){
          const q=.22*response*Math.min(w,weights[i+t])*(z[i+t]-z[i]);
          delta[i]+=q;delta[i+t]-=q
        }
      }
      for(let y=y0;y<=y1;y++)for(let i=y*cols+x0;i<=y*cols+x1;i++){
        z[i]+=delta[i];delta[i]=0
      }
    }
    for(let y=y0;y<=y1;y++)for(let i=y*cols+x0;i<=y*cols+x1;i++){
      if(weights[i])top[i]=encode(z[i]);
      weights[i]=0
    }
  }
  function build(tex,ops=[],seed=null){
    const w=tex.width,h=tex.height,step=Math.max(1,Math.max(w,h)/456);
    const cols=Math.max(2,Math.ceil(w/step)+1),rows=Math.max(2,Math.ceil(h/step)+1);
    const dx=w/(cols-1),dy=h/(rows-1),n=cols*rows;
    const top=new Float32Array(n),press=new Float32Array(n),grid={cols,rows,dx,dy,top,press};
    const edits=(ops||[]).filter(op=>op&&modes.has(op.mode)&&
      (op.mode==='unpress'?(op.all||op.radius>0&&op.points?.length):
       op.force>0&&((op.sculpt&&op.all&&op.mode==='raise')||
       op.radius>0&&(op.points?.length||(op.all&&op.mode==='edge')))));
    if((!edits.length&&!seed)||!w||!h)return grid;
    const map=rimMap(tex,cols,rows,dx,dy),{distance,outside,nearest}=map;
    // Material loss is a fraction of the stock, independent of the relief
    // coordinates. Keep its split between the two faces through cuts and edits.
    const compact=!!seed?.frontLoss||edits.some(o=>o.face||o.mode==='compress');
    const frontLoss=compact?(grid.frontLoss=new Float32Array(n)):null;
    grid.instant=compact||edits.some(op=>op.instant===true);
    grid.fine=edits.some(op=>op.instant===true&&!(op.soft&&op.all)&&op.radius<=step*10);
    const weights=new Float32Array(n),key=JSON.stringify(edits.slice(0,-1));
    let start=0;
    // Cache the committed prefix while the current drag keeps changing.
    if(key!=='[]'&&previous?.map===map&&previous.seed===seed&&previous.key===key){
      top.set(previous.top);press.set(previous.press);
      if(frontLoss&&previous.frontLoss)frontLoss.set(previous.frontLoss);
      start=edits.length-1;
    }
    if(!start&&seed)inherit(seed,grid,map);
    for(let j=start;j<edits.length;j++){
      if(j===edits.length-1&&j!==start)previous={key,map,seed,top:top.slice(),press:press.slice(),frontLoss:frontLoss?.slice()};
      const op=edits[j],mode=op.mode,all=op.all&&(mode==='edge'||op.soft&&mode==='raise');
      if(mode==='unpress'&&op.all){top.fill(0);press.fill(0);frontLoss?.fill(0);continue}
      if(op.sculpt&&op.all&&mode==='raise'&&!op.soft){inflate(grid,map,clamp(op.force,0,1));continue}
      // Older projects retain the pressure curve they were created with.
      const instant=op.instant===true;
      const surface=instant?roundedDistance(map,dx,dy):distance;
      const r=instant?Math.max(step*1.9,+op.radius+.35*step):Math.max(step*1.45,+op.radius);
      const force=clamp(+op.force,.01,1);
      const response=instant?1-(1-force)**2:force;
      const bounds=all?{x0:0,x1:cols-1,y0:0,y1:rows-1}:op.mask?SurfaceBrush.pressure(grid,op.mask,weights):sweep(grid,op.points,r,weights);
      const {x0,x1,y0,y1}=bounds;
      if(op.soft&&mode==='raise'){
        roundedLift(grid,map,op,weights,bounds,r,force);continue
      }
      if(op.sculpt&&mode==='smooth'){
        relax(grid,map,weights,bounds,r,response);continue
      }
      const smoothed=mode==='smooth'?smoothSnapshot(grid,outside,r):null;
      // Bound the stroke's amplitude before applying the curved profile.
      // Repeated passes approach a round cap instead of clipping its peak.
      const rise=(.12+.89*force**.82)*r;
      const cap=63*rise/Math.hypot(63,rise);
      const lift=(mode==='dent'?-1:1)*(instant?.055+.42*force**.8:.06+.365*force)*r;
      const roll=instant?Math.max(step*3.2,Math.min(84,.56*r+step)):Math.max(step*3.5,Math.min(98,.68*r));
      const pinch=instant?Math.max(step*2.65,Math.min(24,.30*r+step)):Math.max(step*2.8,Math.min(28,.33*r));
      const depth=Math.min(16,.46*roll+.45,.66*r+.45);
      for(let y=y0;y<=y1;y++)for(let x=x0,i=y*cols+x0;x<=x1;x++,i++){
        const a=all?1:weights[i];weights[i]=0;
        if(!a||outside[i])continue;
        const d=surface[i],impact=response*a*a*(3-2*a);
        if(mode==='unpress'){
          // Reset both height and sidewall compression, including baked data.
          // The centre is exact, with a feathered outer boundary.
          const q=Math.min(1,a/.3),keep=1-q*q*(3-2*q);
          // Clear the complete footprint of a matching tap, including
          // its shallow shoulder. Feather when crossing a larger relief.
          const h=height(top[i]),remainder=Math.max(0,Math.abs(h)-r*1.24*a*a);
          top[i]=keep&&remainder?encode(Math.sign(h)*remainder*keep):0;
          // Erase the shoulder as well as the centre of a matching impression.
          const stay=frontLoss&&press[i]<=2.4*a*a*(3-2*a)?0:keep;
          press[i]*=stay;
          if(frontLoss)frontLoss[i]*=stay;
        }else if(mode==='compress'){
          // Backed stylus: the opposite skin stays fixed. Strokes accumulate
          // only on fresh passes, never on every pointermove in the same pass.
          const load=1-Math.exp(-1.65*force*a*a*(3-2*a));
          const delta=Math.max(0,.88-press[i])*load;
          press[i]+=delta;
          if(op.face!=='back')frontLoss[i]+=delta;
        }else if(op.face&&mode==='edge'){
          if(d>=roll)continue;
          const u=d/roll,profile=(1-u)**2*(1+.5*u),hit=Math.min(1,a*1.65);
          const delta=Math.max(0,.88-press[i])*(1-Math.exp(-2.7*force*hit*hit*profile));
          // Round the shoulder while keeping a finite lip at the cut edge.
          press[i]+=delta;
          frontLoss[i]+=.82*delta;
        }else if(op.sculpt&&mode==='edge'){
          // Roll from the existing surface. Compression records how much
          // of the bend has already been made, even after another cut.
          if(d>=roll)continue;
          const u=d/roll,profile=(1-u)*(1-u)*(1+.5*u);
          const contact=Math.min(1,a*1.65);
          const bend=(1-press[i])*profile*(1-Math.exp(-8*force*contact*contact));
          top[i]=encode(height(top[i])-depth*bend);
          press[i]+=bend;
        }else if(op.sculpt){
          // The rim supports a rounded shoulder, but even a tiny cutout or
          // an already pinched edge can still be pushed from either face.
          const sign=mode==='dent'?-1:1,z=sign*height(top[i]);
          const t=clamp((d+.7*step)/(.87*r),0,1);
          const support=.065+.935*t*(2-t);
          const goal=cap*a*a*(1.35-.35*a)*support;
          const change=.79*Math.max(0,goal-Math.max(z,0));
          if(change)top[i]=encode(sign*(z+change));
          if(op.face){
            // Even a broad raised or recessed mark compacts some fibres.
            // Most of this stroke still goes into forming the curved relief.
            const delta=Math.max(0,.55-press[i])*(1-Math.exp(-.68*force*a*a*(3-2*a)));
            press[i]+=delta;
            // Take up material on the concave side. A very small raised
            // detail on heavy stock must never reverse into a dent.
            if(mode==='dent')frontLoss[i]+=delta
          }
        }else if(instant&&mode==='edge'){
          if(d>=roll)continue;
          // The spherical tip has a firm contact patch and a feathered rim.
          // A single press sets the curvature, including on a fresh cut
          // through an older raised area. Extra passes approach the same
          // profile without continuing to drag down a finished edge.
          const spread=Math.min(1,a*1.65),contact=spread*spread*(3-2*spread);
          const u=d/roll,goal=-depth*(1-u)*(1-u)*(1+.5*u);
          if(top[i]>goal){
            const hold=all?1-press[i]**4:1;
            top[i]+=(goal-top[i])*response*contact*hold;
          }
          if(d<pinch){
            const q=d/pinch,f=(1-q*q)*(1-q*q);
            press[i]+=(1-press[i])*(1-Math.exp(-8.8*force*contact*f));
          }
        }else if(mode==='edge'){
          if(d>=roll)continue;
          // Roll the top surface over a broad shoulder. Pinch the exposed
          // white sidewall over a narrower band, independently of the roll.
          const u=d/roll,profile=(1-u)*(1-u)*(1+.55*u);
          if(top[i]>-12)top[i]-=(12+top[i])*impact*profile;
          if(d<pinch){
            const q=d/pinch,f=(1-q*q)*(1-q*q);
            press[i]+=(1-press[i])*(1-Math.exp(-4.9*impact*f));
          }
        }else if(smoothed){
          top[i]+=(smoothed[i]*.9-top[i])*impact*(1-press[i]);
        }else if(instant){
          // A narrow petal can consist entirely of boundary nodes. Avoid
          // pinning every vertex of such a detail to zero height.
          const t=clamp((d+.4*step)/(.31*r),0,1);
          top[i]+=lift*a*a*(.23+.77*t*t*(3-2*t))*(1-press[i]);
        }else{
          const t=clamp(d/(r*.46),0,1);
          top[i]+=lift*a*a*a*t*t*(3-2*t)*(1-press[i]);
        }
      }
    }
    // Saturate successively lifted regions without flattening their crest.
    for(let i=0;i<n;i++)if(top[i])top[i]=64*Math.tanh(top[i]/64);
    // Continue the nearest physical rim through transparent texels. Cutout
    // triangles that straddle an alpha boundary then inherit the lip shape.
    for(let i=0;i<n;i++)if(outside[i]&&distance[i]<step*4){
      const t=clamp(4-distance[i]/step,0,1),p=nearest[i];
      top[i]=top[p]*t;press[i]=press[p]*t;
      if(frontLoss)frontLoss[i]=frontLoss[p]*t;
    }
    return grid;
  }
  // Resolve the material fractions into physical coordinates only after
  // bending. A coat of resin contributes to total depth but cannot be crushed.
  function resolve(raw,total,coating=0){
    if(!raw.frontLoss)return raw;
    const stock=total-coating,n=raw.top.length,top=new Float32Array(n);
    const press=coating?new Float32Array(n):raw.press;
    for(let i=0;i<n;i++){
      top[i]=raw.top[i]-stock*.999*raw.frontLoss[i];
      if(coating)press[i]=raw.press[i]*(stock/total)
    }
    return {...raw,top,press,uncompressed:raw}
  }
  // Reuse the pressure mesh's actual cut contour, including interior holes.
  const rim=(tex,f)=>rimMap(tex,f.cols,f.rows,f.dx,f.dy);
  return Object.freeze({build,resolve,rim});
})();
