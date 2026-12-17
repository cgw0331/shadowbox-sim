'use strict';
// Connected bends and legacy radial controls share the artwork coordinates.
const PaperCurve=(()=>{
  function profile(op){
    const a=op?.points?.[0],b=op?.points?.[1],r=op?.radius;
    if(op?.mode==='bend'){
      if(!a||!(r>0)||![a[0],a[1],r,op.height].every(Number.isFinite)||!op.height)return null;
      const h=Math.max(-75,Math.min(75,op.height)),rr=r*r;
      // A rounded centre and a tangent join to the untouched sheet. No
      // thickness change: the back and compressed cut edges move with it.
      return (x,y)=>{
        const u=x-a[0],v=y-a[1],t=1-(u*u+v*v)/rr;
        return t>0?h*t*t:0
      }
    }
    if(!a||!b||!(r>0)||![a[0],a[1],b[0],b[1],r,op.rise,op.tip].every(Number.isFinite))return null;
    const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
    if(len<.001||!Number.isFinite(len))return null;
    const rise=Math.min(45,Math.max(0,op.rise)),tip=Math.min(75,Math.max(-75,op.tip));
    if(!rise&&!tip)return null;
    const ux=dx/len,uy=dy/len;
    // Hermite spans share the tangent at the midpoint. A tucked tip needs
    // a round crest. A lifted tip may keep climbing through the midpoint.
    const slope=tip>rise?2*rise*(tip-rise)/tip:0;
    return (x,y)=>{
      const px=x-a[0],py=y-a[1],along=px*ux+py*uy;
      if(!(along>0))return 0;
      const across=(py*ux-px*uy)/r,end=Math.max(0,along-len)/(.45*r);
      const d2=across*across+end*end;
      if(!(d2<1))return 0;
      // A broad centre keeps the full width of a narrow lock together.
      // The rounded cap extends just past the endpoint for edge vertices.
      const u=Math.max(0,(d2-.16)/.84),weight=1-u*u*(3-2*u);
      const t=along/len;
      if(t>=.94)return tip*weight;
      if(t<=.5){
        const s=t*2;
        return weight*s*s*((3-2*s)*rise+(s-1)*slope)
      }
      const s=(t-.5)/.44;
      return weight*(rise+(tip-rise)*s*s*(3-2*s)+.88*slope*s*(1-s)*(1-s))
    }
  }
  // A cell can only pull on its four neighbours through solid paper.
  // Use original alpha between mesh samples, so a slit narrower than
  // the preview mesh still interrupts propagation. Textures are immutable.
  const meshes=new WeakMap(),influences=new WeakMap();
  function mesh(field,tex){
    if(!field&&!tex)return null;
    const cached=tex&&meshes.get(tex);
    if(cached&&(!field||field.cols===cached.w+1&&field.rows===cached.h+1))return cached;
    if(!field)field=EdgeField.build(tex);
    const {cols,rows,dx,dy}=field,w=cols-1,h=rows-1,n=w*h;
    if(w<1||h<1||!(dx>0)||!(dy>0))return null;
    const links=new Uint8Array(n),grid={w,h,dx,dy,links};
    const W=tex?.width;
    let alpha=null;
    if(tex){
      if(typeof Pieces!=='undefined'&&Pieces.mapFor)alpha=Pieces.mapFor(tex).a;
      else{
        const rgba=tex.getContext('2d').getImageData(0,0,W,tex.height).data;
        alpha=new Uint8Array(W*tex.height);
        for(let i=0;i<alpha.length;i++)alpha[i]=rgba[i*4+3]
      }
    }
    // At coarse resolutions an edge cell may contain paper only in one
    // corner. Retain a real contact sample for it instead of losing the rim.
    const coarse=alpha&&(dx>1||dy>1),pixels=coarse?new Int32Array(n):null;
    function sample(x,y){
      const i=Math.floor((y+.5)*dy)*W+Math.floor((x+.5)*dx);
      if(alpha[i]>=8)return i;
      const right=Math.round((x+1)*dx),bottom=Math.round((y+1)*dy);
      for(let v=Math.round(y*dy);v<bottom;v++)
        for(let j=v*W+Math.round(x*dx);j<v*W+right;j++)if(alpha[j]>=8)return j;
      return -1
    }
    function bridge(a,b){
      const x=a%W,y=Math.floor(a/W),u=b%W-x,v=Math.floor(b/W)-y;
      const n=Math.max(Math.abs(u),Math.abs(v));
      for(let j=1;j<=n;j++){
        const i=Math.round(y+v*j/n)*W+Math.round(x+u*j/n);
        if(alpha[i]<8)return false;
        // Do not carry force across a diagonal corner with air on both sides.
        if(Math.abs(i-a)!==1&&Math.abs(i-a)!==W&&alpha[Math.floor(i/W)*W+a%W]<8&&alpha[Math.floor(a/W)*W+i%W]<8)return false;
        a=i
      }
      return true
    }
    for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
      if(coarse){pixels[k]=sample(x,y);if(pixels[k]<0)continue}
      else if(alpha&&alpha[k]<8)continue;
      links[k]=16;
      if(x&&links[k-1]&&(!coarse||bridge(pixels[k],pixels[k-1]))){links[k]|=1;links[k-1]|=2}
      if(y&&links[k-w]&&(!coarse||bridge(pixels[k],pixels[k-w]))){links[k]|=4;links[k-w]|=8}
    }
    if(tex)meshes.set(tex,grid);
    return grid
  }
  const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  // Height limits are expressed in the same units as the mesh and grips.
  function limit(op,field,tex){
    if(!op?.flex)return 75;
    const [a,b]=op.points;
    if(b)return Math.min(75,.47*Math.hypot(b[0]-a[0],b[1]-a[1]));
    return field||tex?flex(field,op,tex)?.maximum??0:75
  }
  // Push a force through material, never through the transparent part of
  // the image. For a directional bend, the stationary half acts as a clamp.
  function flex(field,op,tex){
    const a=op.points?.[0],b=op.points?.[1],pin=b||a,r=op.radius;
    if(!a||!(r>0)||![...a,...pin,r,op.height].every(Number.isFinite))return null;
    const grid=mesh(field,tex);
    if(!grid)return null;
    const {w,h,dx,dy,links}=grid,n=w*h;
    const [x,y]=pin,ux=x-a[0],uy=y-a[1],len=b?Math.hypot(ux,uy):1;
    if(len<.01)return null;
    const vx=ux/len,vy=uy/len;
    // Limit the steepness of the ramp. Stronger pulls spread the load over
    // more paper rather than stretching a tiny patch to the requested height.
    let maximum=limit(op);
    const height=Math.min(maximum,Math.abs(op.height));
    const radius=b?Math.max(r*1.8,height*2.65):Math.max(r*2.25,r*.5+height*2.95);
    const key=[...a,...pin,r,radius,!!b].join(',');
    const last=influences.get(op);
    const gain=cap=>Math.max(-cap,Math.min(cap,op.height));
    if(last&&last.grid===grid&&last.key===key){last.gain=gain(last.maximum);return last}
    const col=Math.min(w-1,Math.max(0,Math.floor(x/dx))),row=Math.min(h-1,Math.max(0,Math.floor(y/dy)));
    let start=row*w+col;
    if(!links[start]){
      // A grip on the antialiased edge may round to the transparent side.
      let best=2*Math.max(dx,dy);
      for(let j=Math.max(0,row-1);j<=Math.min(h-1,row+1);j++)
        for(let i=Math.max(0,col-1);i<=Math.min(w-1,col+1);i++){
          const dist=Math.hypot((i+.5)*dx-x,(j+.5)*dy-y);
          if(links[j*w+i]&&dist<best){best=dist;start=j*w+i}
        }
      if(!links[start])return null
    }
    const queue=new Int32Array(n),step=new Int32Array(n),value=new Float32Array(n);
    let end=1,xx=0,xy=0,yy=0;
    queue[0]=start;step[start]=1;
    for(let i=0;i<end;i++){
      const k=queue[i],u=k%w,v=(k-u)/w;
      const px=(u+.5)*dx-x,py=(v+.5)*dy-y;
      if(b){
        const along=len+px*vx+py*vy,across=Math.abs(py*vx-px*vy);
        if(along<=0)continue;
        // Perpendicular fibres ride the hinge as a strip. Material beyond
        // the grip continues along its tangent, without a circular end cap.
        const t=along/len;
        const arc=t<=1?t*t*(2-t):1+.18*(1-Math.exp(-(t-1)/.18));
        value[k]=arc*(1-ease((across-.6*r)/radius))
      }else{
        // Use straight distance in intact stock and charge for extra travel
        // around holes. Estimate the local long axis from reachable paper.
        const detour=step[k]-1-Math.abs(u-col)-Math.abs(v-row);
        const d=Math.sqrt(px*px+py*py),extra=Math.max(0,detour)*Math.min(dx,dy)*.78;
        if(d+extra>radius*2){value[k]=radius*3;continue}
        const weight=1-ease((d+extra)/radius);
        xx+=weight*px*px;xy+=weight*px*py;yy+=weight*py*py;
        value[k]=extra
      }
      const mask=links[k],s=step[k]+1;
      if(mask&1&&!step[k-1]){step[k-1]=s;queue[end++]=k-1}
      if(mask&2&&!step[k+1]){step[k+1]=s;queue[end++]=k+1}
      if(mask&4&&!step[k-w]){step[k-w]=s;queue[end++]=k-w}
      if(mask&8&&!step[k+w]){step[k+w]=s;queue[end++]=k+w}
    }
    if(!b){
      // On a narrow strand, carry the neighbouring fibres across its width
      // together. On a broad sheet let the response disperse in all directions.
      const angle=.5*Math.atan2(2*xy,xx-yy),cx=Math.cos(angle),cy=Math.sin(angle);
      const spread=1-.7*Math.hypot(xx-yy,2*xy)/Math.max(1,xx+yy);
      let far=0;
      for(let i=0;i<end;i++){
        const k=queue[i],u=k%w,v=(k-u)/w;
        const px=(u+.5)*dx-x,py=(v+.5)*dy-y,along=px*cx+py*cy,across=py*cx-px*cy;
        value[k]+=Math.sqrt(along*along+spread*across*across);
        if(value[k]>far)far=value[k]
      }
      // If the grip covers the whole piece, leave the far edge resting
      // against its support. A tiny offcut cannot accommodate a tall pull.
      const scale=ease(far/radius);
      if(far<radius)maximum=Math.min(75,far*.34);
      for(let i=0;i<end;i++){
        const k=queue[i];
        value[k]=scale?1-ease(value[k]/radius)/scale:0
      }
    }
    // Smooth the strain field on the same graph. Keep sharp cutouts and
    // disconnected islands independent even when they share a bounding box.
    const tmp=new Float32Array(n);
    for(let pass=0;pass<4;pass++){
      const src=pass%2?tmp:value,dst=pass%2?value:tmp;
      for(let i=0;i<end;i++){
        const k=queue[i],mask=links[k],z=src[k];
        const l=mask&1?src[k-1]:z,r=mask&2?src[k+1]:z;
        const t=mask&4?src[k-w]:z,d=mask&8?src[k+w]:z;
        dst[k]=z*.4+(l+r+t+d)*.15
      }
    }
    // Convert cells to the same nodes used for paper relief, sides, hit
    // testing and export. Average only actual paper at an exposed edge.
    const lift=new Float32Array((w+1)*(h+1));
    for(let j=0,p=0;j<=h;j++)for(let i=0;i<=w;i++,p++){
      const k=j*w+i;
      let z=0,count=0;
      if(i&&j&&links[k-w-1]){z+=value[k-w-1];count++}
      if(i<w&&j&&links[k-w]){z+=value[k-w];count++}
      if(i&&j<h&&links[k-1]){z+=value[k-1];count++}
      if(i<w&&j<h&&links[k]){z+=value[k];count++}
      if(count){
        if(b&&((i*dx-a[0])*vx+(j*dy-a[1])*vy)<=0)continue;
        lift[p]=z/count
      }
    }
    // Continue the rim through transparent texels so normals and coarse
    // previews never drop a raised edge abruptly to the original height.
    if(tex&&typeof EdgeField!=='undefined'&&EdgeField.rim){
      const rim=EdgeField.rim(tex,{cols:w+1,rows:h+1,dx,dy});
      for(let i=0;i<lift.length;i++)if(rim.outside[i]&&rim.distance[i]<=Math.max(dx,dy)*4)
        lift[i]=lift[rim.nearest[i]]
    }
    const response={grid,key,lift,gain:gain(maximum),maximum};
    influences.set(op,response);
    return response
  }
  // Trace the area carrying at least a tenth of the pull. Separate loops
  // retain the sheet's notches and holes and are cached across camera motion.
  function footprint(field,op,tex){
    if(!op?.flex)return [];
    const response=flex(field,op,tex);
    if(!response)return [];
    if(response.lines)return response.lines;
    const {grid:{w,h,dx,dy,links},lift}=response,stride=w+1;
    const region=new Uint8Array(w*h),edges=new Map();
    function edge(i,j){
      if(!edges.has(i))edges.set(i,[]);
      edges.get(i).push(j)
    }
    for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
      const p=k+j;
      if(links[k]&&lift[p]+lift[p+1]+lift[p+stride]+lift[p+stride+1]>.4)region[k]=1
    }
    for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++)if(region[k]){
      const p=k+j;
      if(!j||!region[k-w])edge(p,p+1);
      if(i===w-1||!region[k+1])edge(p+1,p+stride+1);
      if(j===h-1||!region[k+w])edge(p+stride+1,p+stride);
      if(!i||!region[k-1])edge(p+stride,p)
    }
    const lines=[];
    for(const start of edges.keys()){
      let p=start;
      while(edges.get(start).length){
        const loop=[];
        do{
          loop.push([p%stride*dx,Math.floor(p/stride)*dy]);
          p=edges.get(p).pop()
        }while(p!==start);
        const n=loop.length,points=[];
        for(let i=0;i<n;i+=2){
          const a=loop[(i+n-1)%n],b=loop[i],c=loop[(i+1)%n];
          points.push([(a[0]+2*b[0]+c[0])/4,(a[1]+2*b[1]+c[1])/4])
        }
        if(points.length>2){points.push(points[0]);lines.push(points)}
      }
    }
    return response.lines=lines
  }
  function sample(op,x,y,field,tex){
    if(op?.flex){
      const f=flex(field,op,tex);
      if(!f)return 0;
      const {grid:{w,h,dx,dy},lift,gain}=f;
      const u=x/dx,v=y/dy;
      if(u<0||v<0||u>w||v>h)return 0;
      const i=Math.min(w-1,Math.floor(u)),j=Math.min(h-1,Math.floor(v)),k=j*(w+1)+i;
      const a=u-i,b=v-j;
      return gain*((1-b)*((1-a)*lift[k]+a*lift[k+1])+b*((1-a)*lift[k+w+1]+a*lift[k+w+2]))
    }
    const z=profile(op);
    return z?z(x,y):0
  }
  function apply(field,op,tex){
    if(op?.flex){
      if(!op.height)return;
      const f=flex(field,op,tex);
      if(!f)return;
      const {lift,gain}=f,top=field.top;
      for(let i=0;i<lift.length;i++)if(lift[i])top[i]=Math.max(-95,Math.min(95,top[i]+gain*lift[i]));
      return
    }
    const z=profile(op);
    if(!z)return;
    const {cols,rows,dx,dy,top}=field,{points:[a,b=a],radius:r}=op;
    const x0=Math.max(0,Math.ceil((Math.min(a[0],b[0])-r)/dx));
    const x1=Math.min(cols-1,Math.floor((Math.max(a[0],b[0])+r)/dx));
    const y0=Math.max(0,Math.ceil((Math.min(a[1],b[1])-r)/dy));
    const y1=Math.min(rows-1,Math.floor((Math.max(a[1],b[1])+r)/dy));
    for(let y=y0;y<=y1;y++)for(let x=x0,i=y*cols+x0;x<=x1;x++,i++){
      const delta=z(x*dx,y*dy);
      if(delta)top[i]=Math.max(-95,Math.min(95,top[i]+delta))
    }
  }
  return Object.freeze({apply,sample,footprint,limit})
})();
