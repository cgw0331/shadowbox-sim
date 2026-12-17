'use strict';
// glTF 2.0, binary, self-contained. The file is constructed entirely in the
// browser. Material and height coordinates use the original unrotated print.
const GLB=(()=>{
 const unit=1/15000; // 15 artwork pixels per millimetre, glTF distances in metres
 const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
 const positions=34962,elements=34963;
 const linear=c=>{c/=255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4};
 const colour=hex=>[1,3,5].map(i=>linear(parseInt(hex.slice(i,i+2),16))).concat(1);
 function png(canvas){
  if(canvas.toBlob)return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
   if(blob)resolve(blob);else reject(Error('종이 표면을 이미지로 만들 수 없어요.'))
  },'image/png'));
  const data=atob(canvas.toDataURL('image/png').split(',')[1]);
  return Uint8Array.from(data,c=>c.charCodeAt(0))
 }
 function writer(){
  const scene={name:'ShadowBox Sim',nodes:[]};
  const doc={asset:{version:'2.0',generator:'ShadowBox Sim'},scene:0,scenes:[scene],
   nodes:[],meshes:[],materials:[],textures:[],images:[],samplers:[{wrapS:33071,wrapT:33071}],
   accessors:[],bufferViews:[],buffers:[]};
  const parts=[];let size=0;
  function view(data,target){
   const length=data.byteLength??data.size,pad=(-length)&3;
   const index=doc.bufferViews.push({buffer:0,byteOffset:size,byteLength:length,target})-1;
   parts.push(data);if(pad)parts.push(new Uint8Array(pad));size+=length+pad;return index
  }
  function attribute(data,type,bounds=false){
   const n=type==='VEC3'?3:2;
   let min,max;
   if(bounds){
    min=[Infinity,Infinity,Infinity];max=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<data.length;i++){
     const j=i%3;min[j]=Math.min(min[j],data[i]);max[j]=Math.max(max[j],data[i])
    }
   }
   return doc.accessors.push({bufferView:view(data,positions),componentType:5126,count:data.length/n,type,min,max})-1
  }
  function primitive(pos,indices,material,uv,normals){
   const attributes={POSITION:attribute(pos,'VEC3',true),NORMAL:attribute(normals||smooth(pos,indices),'VEC3')};
   if(uv!==undefined)attributes.TEXCOORD_0=uv;
   const big=pos.length/3>=65535,ints=big?new Uint32Array(indices):new Uint16Array(indices);
   const ref=doc.accessors.push({bufferView:view(ints,elements),componentType:big?5125:5123,count:ints.length,type:'SCALAR'})-1;
   return {attributes,indices:ref,material}
  }
  async function texture(canvas,name){
   const bytes=await png(canvas);
   const source=doc.images.push({name,bufferView:view(bytes),mimeType:'image/png'})-1;
   const index=doc.textures.push({sampler:0,source})-1;return {index}
  }
  function material(name,baseColorFactor,roughnessFactor,baseColorTexture,metallicRoughnessTexture){
   return doc.materials.push({name,pbrMetallicRoughness:{baseColorFactor,roughnessFactor,metallicFactor:0,
    baseColorTexture,metallicRoughnessTexture}})-1
  }
  function finish(name,primitives){
   if(!primitives.length)throw Error('카드에 표시된 종이가 없어요.');
   // Export one object. Primitives separate materials within this mesh only.
   scene.nodes.push(0);
   doc.nodes.push({name,mesh:0});
   doc.meshes.push({name,primitives});
   doc.buffers.push({byteLength:size});
   const json=new TextEncoder().encode(JSON.stringify(doc)),pad=(-json.byteLength)&3;
   const header=new ArrayBuffer(20),h=new DataView(header);
   h.setUint32(0,0x46546c67,true);h.setUint32(4,2,true);
   h.setUint32(8,28+json.byteLength+pad+size,true);
   h.setUint32(12,json.byteLength+pad,true);h.setUint32(16,0x4e4f534a,true);
   return new Blob([header,json,new Uint8Array(pad).fill(32),new Uint32Array([size,0x004e4942]),...parts],
    {type:'model/gltf-binary'})
  }
  return {attribute,primitive,material,texture,finish}
 }
 // Average adjacent normals, except across the cut where vertices are split.
 function smooth(p,t){
  const n=new Float32Array(p.length);
  for(let i=0;i<t.length;i+=3){
   const a=t[i]*3,b=t[i+1]*3,c=t[i+2]*3;
   const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
   const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
   const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
   for(let k=i;k<i+3;k++){
    const f=3*t[k];n[f]+=nx;n[f+1]+=ny;n[f+2]+=nz
   }
  }
  for(let i=0;i<n.length;i+=3){
   const d=Math.hypot(n[i],n[i+1],n[i+2]);
   if(!d){n[i+2]=1;continue}
   n[i]/=d;n[i+1]/=d;n[i+2]/=d
  }
  return n
 }
 // Integral images let interior triangles remain large on unworked paper and
 // refine in just the places with a cut, an imprint, or a raised surface.
 function integral(w,h,value){
  const stride=w+1,prefix=new Uint32Array(stride*(h+1));
  for(let y=0,i=0;y<h;y++){
   let n=0;
   for(let j=(y+1)*stride+1,end=j+w;j<end;j++,i++){
    n+=value(i);prefix[j]=prefix[j-stride]+n
   }
  }
  return (x,y,r,b)=>prefix[b*stride+r]-prefix[b*stride+x]-prefix[y*stride+r]+prefix[y*stride+x]
 }
 function relief(field){
  if(!field)return ()=>false;
  const {cols,rows,dx,dy,top,press}=field;
  const count=integral(cols,rows,i=>Math.abs(top[i])>.002||press?.[i]>.001?1:0);
  return (x,y,r,b)=>count(clamp(Math.floor(x/dx)-1,0,cols),clamp(Math.floor(y/dy)-1,0,rows),
   Math.min(cols,Math.ceil(r/dx)+2),Math.min(rows,Math.ceil(b/dy)+2))>0
 }
 function mask(canvas){
  // A one-sample transparent border closes contours flush with a canvas edge.
  // Extremely noisy imported masks get a coarser outline, never a solid quad.
  let src=canvas;
  for(;;){
   const w=src.width,h=src.height,pitch=w+2;
   const pixels=src.getContext('2d').getImageData(0,0,w,h).data;
   const a=new Uint8Array((h+2)*pitch);
   let edges=0;
   for(let y=1,j=3;y<=h;y++){
    for(let i=y*pitch+1,end=i+w;i<end;i++,j+=4){
     a[i]=pixels[j];
     if((a[i]>=96)!==(a[i-1]>=96))edges++;
     if((a[i]>=96)!==(a[i-pitch]>=96))edges++
    }
   }
   if(edges<=42000||w*h<35000)return {a,w,h,pitch};
   src=surface(Math.ceil(w/2),Math.ceil(h/2));
   src.getContext('2d').drawImage(canvas,0,0,src.width,src.height)
  }
 }
 function triangulate(tex,field,spacing=2,conform=false){
  const {a,w,h,pitch}=mask(tex),sx=tex.width/w,sy=tex.height/h;
  const sum=integral(pitch,h+2,i=>a[i]>=96?1:0),changed=conform?()=>true:relief(field);
  const points=[],tri=[],rim=[],cells=[],corners=new Uint32Array(a.length),crossing=new Map();
  const limit=Math.max(spacing,Math.ceil(Math.sqrt(w*h/50000)));
  function add(x,y){
   const id=points.length/2;
   points.push((x-.5)*sx,(y-.5)*sy);return id
  }
  function vertex(i){
   if(!corners[i])corners[i]=1+add(i%pitch,Math.floor(i/pitch));
   return corners[i]-1
  }
  function edge(i,j){
   const lo=Math.min(i,j),hi=Math.max(i,j),horizontal=hi-lo===1;
   const key=lo*2+(horizontal?0:1);
   if(crossing.has(key))return crossing.get(key);
   const x=lo%pitch,y=Math.floor(lo/pitch);
   const border=horizontal?x===0||x===w:y===0||y===h;
   const t=border?.5:clamp((95.5-a[lo])/(a[hi]-a[lo]),.03,.97);
   const id=add(x+(horizontal?t:0),y+(horizontal?0:t));
   crossing.set(key,id);return id
  }
  function boundary(i){
   const q=[i,i+1,i+pitch+1,i+pitch];
   const bits=q.map(j=>a[j]>=96);
   // Two diagonal filled samples belong to separate solid islands.
   if(bits[0]===bits[2]&&bits[1]===bits[3]){
    for(let k=0;k<4;k++)if(bits[k]){
     const j=vertex(q[k]),a=edge(q[k],q[(k+1)&3]),b=edge(q[k],q[(k+3)&3]);
     tri.push(j,a,b);rim.push(a,b)
    }
    return
   }
   let from,to;const ring=[];
   for(let k=0;k<4;k++){
    const j=(k+1)&3;
    if(bits[k])ring.push(vertex(q[k]));
    if(bits[k]!==bits[j]){
     const id=edge(q[k],q[j]);ring.push(id);
     if(bits[k])from=id;else to=id
    }
   }
   rim.push(from,to);
   for(let k=2;k<ring.length;k++)tri.push(ring[0],ring[k-1],ring[k])
  }
  function divide(x,y,r,b){
   const n=sum(x,y,r+1,b+1);if(!n)return;
   const dx=r-x,dy=b-y,i=x+y*pitch,j=r+b*pitch;
   if(n===(dx+1)*(dy+1)&&(Math.max(dx,dy)<=limit||!changed((x-.5)*sx,(y-.5)*sy,(r-.5)*sx,(b-.5)*sy))){
    vertex(i);vertex(i+dx);vertex(j);vertex(j-dx);cells.push(x,y,r,b);return
   }
   if(dx===1&&dy===1){boundary(i);return}
   const mx=x+Math.ceil(dx*.5),my=y+Math.ceil(dy*.5);
   divide(x,y,mx,my);
   if(r>mx)divide(mx,y,r,my);
   if(b>my){divide(x,my,mx,b);if(r>mx)divide(mx,my,r,b)}
  }
  divide(0,0,w+1,h+1);
  // Incorporate all neighbouring corners, including finer neighbours, to
  // prevent T-junctions on both the front and the corresponding back.
  for(let k=0;k<cells.length;k+=4){
   const x=cells[k],y=cells[k+1],r=cells[k+2],b=cells[k+3];
   const ids=[],i=x+y*pitch,j=r+b*pitch;
   for(let p=i;p<i+r-x;p++)if(corners[p])ids.push(corners[p]-1);
   for(let p=i+r-x;p<j;p+=pitch)if(corners[p])ids.push(corners[p]-1);
   for(let p=j;p>j-r+x;p--)if(corners[p])ids.push(corners[p]-1);
   for(let p=j-r+x;p>i;p-=pitch)if(corners[p])ids.push(corners[p]-1);
   if(ids.length===4)tri.push(ids[0],ids[1],ids[3],ids[1],ids[2],ids[3]);
   else{
    const c=add((x+r)/2,(y+b)/2);
    for(let p=0;p<ids.length;p++)tri.push(c,ids[p],ids[(p+1)%ids.length])
   }
  }
  return {points,tri,rim}
 }
 // Unlit texture data stays separate from the relief, so normals and gloss
 // respond to a new light in Blender instead of freezing the workbench view.
 function gloss(l,m){
  const c=surface(m.w,m.h),g=c.getContext('2d');
  const tint=kind=>['#ffce00','#ff2400','#ff3800'][kind];
  g.fillStyle=tint(l.resin||0);g.fillRect(0,0,m.w,m.h);
  g.lineCap=g.lineJoin='round';
  for(const {kind,radius,points} of l.glaze){
   if(!points.length)continue;
   g.strokeStyle=g.fillStyle=tint(kind);
   g.beginPath();
   if(points.length===1){g.arc(...points[0],radius,0,Math.PI*2);g.fill()}
   else{
    g.lineWidth=radius*2;g.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)g.lineTo(...points[i]);g.stroke()
   }
  }
  return c
 }
 // Cutouts are geometry, not transparent planes. Bleed a little colour under
 // the contour so that bilinear filtering cannot introduce a black seam.
 function bleed(tex){
  const {width:w,height:h}=tex;
  const data=tex.getContext('2d').getImageData(0,0,w,h),p=data.data;
  for(let pass=0;pass<2;pass++){
   const dst=[];
   for(let i=0;i<p.length;i+=4){
    if(p[i+3])continue;
    let j=-1;
    if(i%(4*w)&&p[i-1])j=i-4;
    else if((i+4)%(4*w)&&p[i+7])j=i+4;
    else if(p[i+3-w*4])j=i-w*4;
    else if(p[i+3+w*4])j=i+w*4;
    if(j!==-1){p[i]=p[j];p[i+1]=p[j+1];p[i+2]=p[j+2];dst.push(i+3)}
   }
   if(!dst.length)break;
   for(const i of dst)p[i]=255
  }
  const c=surface(w,h);c.getContext('2d').putImageData(data,0,0);return c
 }
 const bonds={
  black:['검은 양면테이프','#1f2021'],foam:['폼 보드','#f2eedf'],
  tape:['양면테이프','#e8d6ad'],paste:['종이풀','#d6e5dd'],spacer:['받침','#373535']
 };
 // Only fill space directly under paper. A folded tip or an overhang past
 // the backing has no adhesive. Split pads at ledges so a triangle never
 // runs diagonally through an intervening cutout to reach a lower sheet.
 function pad(st,l,m,rear,t,level,contact){
  const shape=BlackTape.footprint(m.tex);if(!shape)return null;
  const {w,h}=m,inset=surface(w,h),ctx=inset.getContext('2d');
  ctx.fill(shape.cap,'evenodd');
  const drop=contact?.height??l.gap*15;
  if(!contact?.profile)return drop>0?{inset,floor:()=>-t-drop}:null;
  const mask=ctx.getImageData(0,0,w,h),a=mask.data;
  const z=new Float32Array(w*h).fill(NaN);
  let min=Infinity,max=-Infinity;
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
   const j=4*k+3;if(a[j]<96)continue;
   const u=x+.5,v=y+.5;
   const base=contact.omit?.(u,v)?null:contact.profile(u,v);
   if(!Number.isFinite(base)||(!l.gap&&level-t-base<=1)){a[j]=0;continue}
   const under=contact.under?contact.under(u,v):level-t-(rear.field?st.heightAt(rear,m.x+u,m.y+v):0);
   if(under-base<.05){a[j]=0;continue}
   const f=z[k]=base-level;
   // Tuck the upper cap just inside its landing; the 95.5 alpha contour
   // would otherwise project a fraction of a pixel over a sharp drop.
   if(x&&Math.abs(f-z[k-1])>2.5)ledge(j,j-4,f>z[k-1]);
   if(y&&Math.abs(f-z[k-w])>2.5)ledge(j,j-w*4,f>z[k-w]);
   if(f<min)min=f;if(f>max)max=f
  }
  function ledge(a0,a1,higher){
   const high=higher?a0:a1;
   a[high]=Math.min(144,a[high]);a[higher?a1:a0]=0
  }
  if(min>max)return null;
  ctx.putImageData(mask,0,0);
  if(max-min<.01)return {inset,floor:()=>max};
  // Contour vertices straddle the alpha threshold. Take the floor on the
  // solid side, even when the adjacent, lower pad is closer to the vertex.
  function floor(u,v){
   const r=Math.floor(u),b=Math.floor(v);
   if(r>=0&&r<w&&b>=0&&b<h&&a[4*(r+b*w)+3]>=96)return z[r+b*w];
   let nearest=Infinity,value=max;
   for(let y=Math.max(0,b-1);y<=Math.min(h-1,b+1);y++)
    for(let x=Math.max(0,r-1);x<=Math.min(w-1,r+1);x++){
     const i=x+y*w,d=(u-x-.5)**2+(v-y-.5)**2;
     if(a[4*i+3]>=96&&d<nearest){nearest=d;value=z[i]}
    }
   return value
  }
  return {inset,floor,conform:true}
 }
 function solid(file,plan,st,m,rear,bulk,[ox,oy,oz],materials,floor=null){
  const {tri,points,rim}=plan,n=points.length/2;
  const front=new Float32Array(n*3),back=new Float32Array(n*3),uv=new Float32Array(n*2);
  for(let i=0;i<n;i++){
   const x=points[2*i],y=points[2*i+1],j=3*i;
   const z=!floor&&m.field?st.heightAt(m,x+m.x,y+m.y):0;
   const under=-bulk-(rear.field?st.heightAt(rear,x+m.x,y+m.y):0);
   // Bake the print offset and depth into both skins and all side walls.
   front[j]=back[j]=(ox+x)*unit;
   front[j+1]=back[j+1]=(oy-y)*unit;
   front[j+2]=(oz+(floor?under:z))*unit;
   back[j+2]=(oz+(floor?Math.min(floor(x,y),under-.04):under))*unit;
   uv[2*i]=x/m.w;uv[2*i+1]=y/m.h
  }
  // Clockwise in image coordinates becomes clockwise from +Z after Y flips.
  const forward=tri.slice();
  for(let i=0;i<tri.length;i+=3){forward[i]=tri[i+1];forward[i+1]=tri[i]}
  const walls=[],wallIds=[],loop=new Map();
  const ink=floor?m.supportInk:m.edgePaint,colours=ink?.rgb?[]:null;
  function side(i){
   if(loop.has(i))return loop.get(i);
   const next=walls.length/3,j=i*3;
   walls.push(front[j],front[j+1],front[j+2],back[j],back[j+1],back[j+2]);
   if(colours){
    // glTF vertex colours are linear, unlike the sRGB paint swatches.
    // Pair the outer and inner vertices so the ink spans the full depth.
    const rgb=EdgeInk.sample(ink,points[i*2],points[i*2+1]);
    const r=linear(rgb>>16),g=linear(rgb>>8&255),b=linear(rgb&255);
    colours.push(r,g,b,r,g,b)
   }
   loop.set(i,next);return next
  }
  for(let i=0;i<rim.length;i+=2){
   const a=side(rim[i]),b=side(rim[i+1]);
   wallIds.push(a,b,a+1,b,b+1,a+1)
  }
  // The back texture has already been mirrored into the front print's space.
  const coord=floor?undefined:file.attribute(uv,'VEC2');
  const sides=file.primitive(new Float32Array(walls),wallIds,materials[2]);
  if(colours)sides.attributes.COLOR_0=file.attribute(new Float32Array(colours),'VEC3');
  return [file.primitive(front,forward,materials[0],coord),file.primitive(back,tri,materials[1],coord),sides]
 }
 async function build(st,progress=()=>{}){
  const layers=Depth.order(Assembly.flatten(st.layers.filter(l=>!l.hidden)).filter(l=>!l.hidden));
  const {levels,distance,contacts,sprites}=Depth.layout(layers,st);
  const extend=layers.some(l=>st.thinFrame(l.frame));
  const file=writer(),edges=new Map(),primitives=[];
  const adhesives=new Map();
  function sideMaterial(ink,roughness=.93){
   const tint=ink?.rgb?'#ffffff':ink||'#ffefc6';
   const key=tint+'/'+roughness;
   if(!edges.has(key))edges.set(key,file.material('종이 옆면 '+tint,colour(tint),roughness));
   return edges.get(key)
  }
  const parts=layers.map((l,i)=>{
   let m=sprites?.[i]||st.sprite(l);
   if(extend&&l.id==='base')m=st.framedBase(l,m);
   const t=Depth.bulk(l,st);
   const pos=[m.x+l.x-st.w/2,st.h/2-m.y-l.y,levels[i]-distance*.5];
   return {l,m,t,pos}
  });
  for(const [i,{l,m,t,pos}] of parts.entries()){
   const name=l.name||'종이 '+(i+1);
   progress(i/parts.length,name);
   await new Promise(done=>setTimeout(done,0));
   // The template's broad gentle relief needs fewer interior triangles than
   // freehand detail. Keep the cut contour and hand-edited geometry at full resolution.
   const coarse=l.stock&&!l.fragment&&!l.rev;
   const plan=triangulate(m.tex,m.field,coarse?(Math.min(m.w,m.h)<115?3:5):2);
   if(!plan.tri.length)continue;
   const rear=Reverse.rear(st,m,t,false);
   const art=l.resin===2||l.glaze?.some(op=>op.kind===2)?Varnish.texture(l,m,null,0,0):m.tex;
   const paint=await file.texture(bleed(art),name+' · 그림');
   const reverse=await file.texture(bleed(rear.tex),name+' · 뒷면 무늬');
   const coating=l.glaze?.length?await file.texture(gloss(l,m),name+' · 광택'):undefined;
   const front=file.material(name+' · 앞면',undefined,coating?1:l.resin?.17:.81,paint,coating);
   const back=file.material(name+' · 뒷면',undefined,.87,reverse);
   primitives.push(...solid(file,plan,st,m,rear,t,pos,[front,back,sideMaterial(m.edgePaint)]));
   if(i&&(l.bond||l.gap>0)){
    const support=pad(st,l,m,rear,t,levels[i],contacts?.[i]);
    if(!support)continue;
    const foam=triangulate(support.inset,m.field,coarse?7:2,support.conform);
    if(!foam.tri.length)continue;
    const [label,tint]=bonds[l.bond]||bonds.spacer;
    if(!adhesives.has(label))adhesives.set(label,file.material(label,colour(tint),.92));
    const mat=adhesives.get(label),wall=m.supportInk?sideMaterial(m.supportInk,.92):mat;
    primitives.push(...solid(file,foam,st,m,rear,t,pos,[mat,mat,wall],support.floor))
   }
  }
  const blob=file.finish(st.def?.title||'ShadowBox Sim',primitives);progress(1,'');return blob
 }
 return Object.freeze({build})
})();
