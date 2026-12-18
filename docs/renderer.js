'use strict';
const byId=id=>document.getElementById(id), clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function surface(w,h){let c=document.createElement('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);return c}
const TAU=Math.PI*2;
function roundRect(ctx,x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r)}
function glint(c,x,y,r){
 c.beginPath();c.moveTo(x,y-r);
 for(let i=0;i<4;i++){let a=i*Math.PI/2;c.quadraticCurveTo(x+Math.cos(a-Math.PI/4)*r*.21,y+Math.sin(a-Math.PI/4)*r*.21,x+Math.cos(a)*r*.78,y+Math.sin(a)*r)}
 c.closePath();c.fill()
}
function resinSheen(g,w,h,kind,phase){
  const grad=g.createLinearGradient((-0.3+phase)*w,0,(1.3+phase)*w,h*.65);
  if(kind===2){
   for(let [v,col] of [[0,'#fb9ee477'],[.17,'#f9df5c55'],[.34,'#75ffd776'],[.45,'#b7c3ff65'],[.56,'#fffde6ba'],[.6,'#fbbffa88'],[.74,'#7decff55'],[1,'#fffd7f88']])grad.addColorStop(v,col)
  }else{
   for(let [v,a] of [[0,.18],[.23,.04],[.375,.06],[.39,.56],[.46,.12],[.47,.04],[.5,.03],[.51,.32],[.525,.03],[.74,.02],[.91,.29],[1,.17]])grad.addColorStop(v,'rgba(224,249,255,'+a+')')
  }
  g.fillStyle=grad;g.fillRect(0,0,w,h);g.globalCompositeOperation='source-atop';g.fillStyle='#fffef5f0';
  for(let i=0;i<(kind===2?115:16);i++){
    let u=(i*73.65+19)%100/100,v=(i*35.8+21)%101/101;
    glint(g,w*u,h*v,(i%4===0?14:7)*(.86+Math.sin(i*18+phase*20)*.3)*clamp(w/570,.45,1.2))
  }
}
// The base has the exact extent and silhouette of the supplied print.
function backing(art,w,h){
 const tex=surface(w,h);
 tex.getContext('2d').drawImage(art,0,0,w,h);
 return tex
}
function colorCopy(tex,color){
 const C=surface(tex.width,tex.height),c=C.getContext('2d');
 c.drawImage(tex,0,0);c.globalCompositeOperation='source-in';c.fillStyle=color;c.fillRect(0,0,C.width,C.height);return C
}
function softShadow(tex){
 const p=30,s=surface(tex.width/2+2*p,tex.height/2+2*p),c=s.getContext('2d');
 c.shadowBlur=8;c.shadowOffsetX=s.width;c.shadowColor='#0d0b09ee';c.drawImage(tex,p-s.width,p,tex.width/2,tex.height/2);
 return s
}
// A tucked tip cannot cast a shadow through its receiver. Clip the original
// ink before blurring so the new seam has the same softness as a cut edge.
// The light is fixed to the tabletop, so the mask survives camera changes.
const foldedShadows=new WeakMap();
function shadowInk(seating,layers,i,m){
 if(!m.tuckTarget||!seating.sprites)return m.shadow;
 let cached=foldedShadows.get(seating);
 if(!cached){
  cached={clip:Tuck.preview(layers,seating.sprites,seating.levels),images:new Map()};
  foldedShadows.set(seating,cached)
 }
 if(!cached.clip)return m.shadow;
 if(!cached.images.has(i)){
  const ink=surface(m.tex.width,m.tex.height),ctx=ink.getContext('2d');
  ctx.translate(-m.x,-m.y);cached.clip(ctx,i,0,0);
  ctx.drawImage(m.tex,m.x,m.y);
  const image=softShadow(ink);
  if(m.rubShade){
   const c=image.getContext('2d');c.globalCompositeOperation='destination-out';
   c.drawImage(m.rubShade,30,30,m.tex.width/2,m.tex.height/2)
  }
  cached.images.set(i,image)
 }
 return cached.images.get(i)
}
const reliefMode=op=>['raise','smooth','dent','edge','compress','unpress','curl','bend','tuck'].includes(op.mode);
class Studio {
 constructor(){
  this.canvas=byId('scene'); this.ctx=this.canvas.getContext('2d');
  this.hit=surface(1,1).getContext('2d');
  this.w=1024;this.h=1536;this.b=48;this.zoom=1;this.pan=[0,0];this.solo=null;this.tray=[];this.ports=new Map();this.orbit=false;
  this.pitch=0;this.yaw=0;this.roll=0;this.explode=0;this.targetSpread=0;this.auto=false;this.compare=false;
  this.hover=null;this.pointer=[0,0];this.stroke=[];this.sprites=new Map();this.focusUntil=0;
  this.dirty=false;this.layers=[];this.ready=false;this.anim=null;this.pour=null;
  this.raf=null;this.last=performance.now();this.frame=this.frame.bind(this);this.orbitTime=0;
  new ResizeObserver(()=>this.resize()).observe(this.canvas);
 }
 load(art,def){
  this.paperMm=null;this.roll=0;this.externals=new Map();
  this.turning=null;this.flipping=null;this.rearTogether=false;this.back=false;this.backStyle="default";this.customBack=null;this.flipArt=null;this.rearTarget=null;this.rearSprites=new Map();
  this.solo=null;this.single=null;this.joint=null;this.soloBox=null;this.brush=null;this.glazing=null;this.preview=null;this.art=art;this.def=def;
  this.w=def.w||1024;this.h=def.h||1536;this.b=Math.round(Math.min(this.w,this.h)*.047);
  this.viewSprites=new Map();this.sprites.clear();this.masks=def.cuts.map(d=>({...d,path:new Path2D(d.d)}));
  // b is a legacy mat measurement, never an automatic border.
  const base=backing(art,this.w,this.h);
  this.base={tex:base,x:0,y:0,w:this.w,h:this.h,edge:colorCopy(base,'#eadfcb')};
  this.layers=[];this.tray=[];this.home();this.hover=null;this.stroke=[];this.anim=null;this.pour=null;this.ready=true;
 }
 home(){this.trimView=null;this.soloBox=null;this.zoom=1;this.pan=[0,0];this.resize()}
 resize(){
  const r=this.canvas.getBoundingClientRect();
  this.cw=r.width;this.ch=r.height;this.dpr=Math.max(1,Math.min(devicePixelRatio||1,2,3000/r.width));
  const width=Math.round(r.width*this.dpr),height=Math.round(r.height*this.dpr);
  if(this.canvas.width!==width||this.canvas.height!==height){this.canvas.width=width;this.canvas.height=height}
  const style=getComputedStyle(byId('desk')),small=matchMedia('(max-width:650px)').matches,read=k=>parseFloat(style.getPropertyValue(k));
  let mid=read('--center')*this.cw/100,top=read('--top'),btm=read('--btm');
  let avail=Math.min(mid,this.cw-mid)-24;
  const toolbox=byId('tools').getBoundingClientRect(),panel=byId('inspector').getBoundingClientRect();
  if(small){
   btm=this.ch+r.top-byId('hint').getBoundingClientRect().top+16;top=Math.max(54,top)
  }else{
   avail=Math.min(avail,mid-toolbox.right-28);
   if(panel.width&&!byId('togglePanel').offsetWidth)avail=Math.min(avail,panel.left-mid-28)
  }
  if((this.solo||byId('desk').classList.contains('finding'))&&!small)btm+=46;
  this.mx=mid;this.my=(this.ch-btm+top)*.5;
  this.viewport=[Math.max(150,2*avail),Math.max(120,this.ch-btm-top)];
  this.fit=Math.min(this.viewport[1]/this.h,this.viewport[0]/this.w);
  this.constrainPan();this.request()
 }
 constrainPan(){
  this.pan=this.pan.map((p,i)=>{let lim=(this.zoom-1)*this.viewport[i]*.53;return clamp(p,-lim,lim)})
 }
 zoomAt(value,x=this.mx,y=this.my){
  const next=clamp(value,1,5);
  this.pan[0]=(this.pan[0]+this.mx-x)*next/this.zoom+x-this.mx;
  this.pan[1]=(this.pan[1]+this.my-y)*next/this.zoom+y-this.my;this.zoom=next;this.constrainPan();this.request()
 }
 original(l){
  if(l.id==='base')return this.base;
  if(l.fragment){
   if(l.external){
    const src=this.externals.get(l.external);
    return Recut.original(l.fragment,ExternalArt.image(src),src.w,src.h,0,src.x,src.y)
   }
   return Recut.original(l.fragment,this.art,this.w,this.h,this.b)
  }
  if(l.frame){
   const args=[this.w,this.h,this.b,l.frame],tex=MatFrame.make(this.art,...args),path=new Path2D();
   const d=MatFrame.pad(...args),origin=d?-d:0;
   path.addPath(MatFrame.path(...args),new DOMMatrix().translate(origin,origin));
   return {x:origin,y:origin,w:tex.width,h:tex.height,path,tex}
  }
  const m=this.masks.find(p=>p.id===l.part)||{...l.custom,path:new Path2D(l.custom.d)};
  const tex=surface(m.w,m.h),c=tex.getContext('2d');
  c.translate(-m.x,-m.y);c.clip(m.path);c.drawImage(this.art,0,0,this.w,this.h);
  return {...m,tex}
 }
 sprite(l){
  const cached=this.sprites.get(l.id),ops=l.ops||[],token=l.rev||'';
  const sameSource=cached&&cached.stock===l.stock&&cached.fragment===l.fragment&&cached.spec===l.frame;
  const sameGauge=sameSource&&cached.paperMm===this.paperMm&&cached.hasCoat===!!l.resin;
  if(sameGauge&&cached.token===token&&(!l.edgeStrokes?.length||cached.edgeBond===l.bond))return cached;
  const source=sameSource&&cached.source?cached.source:this.original(l);
  const inkOps=ops.filter(op=>!reliefMode(op));
  const shaped=!!l.fragment||ops.some(op=>['erasePart','inside','outside','restore','trim'].includes(op.mode));
  // Only alpha-changing edits require new paper edges and shadows.
  const shapeKey=JSON.stringify(ops.filter(op=>['erasePart','inside','outside','restore','trim'].includes(op.mode)));
  const rasterKey=JSON.stringify(inkOps);
  const reuse=cached&&source===cached.source&&cached.shapeKey===shapeKey;
  const tex=!inkOps.length?source.tex:reuse&&cached.rasterKey===rasterKey?cached.tex:Pieces.raster(source.tex,ops);
  const m={...source,tex,source,token,paperMm:this.paperMm,hasCoat:!!l.resin,stock:l.stock,backOps:l.backOps,spec:l.frame,fragment:l.fragment,shaped,shapeKey,rasterKey};
  m.edgeTint=l.edgeInk||(l.id==='base'?'#eadfcb':(l.frame||l.fragment?.frame)?.kind==='frame'?'#ead5a0':'#ffefc6');
  m.edge=reuse&&cached.edgeTint===m.edgeTint?cached.edge:l.id==='base'&&!shaped&&!l.edgeInk?this.base.edge:colorCopy(tex,m.edgeTint);
  m.edgeBond=l.bond;EdgeInk.bind(m,l,cached);
  if(l.id!=='base')m.shadow=reuse?cached.shadow:softShadow(tex);
  const reliefOps=ops.filter(op=>reliefMode(op)&&op.mode!=='tuck');
  if(reliefOps.length||m.seed){
   const isCurve=op=>op.mode==='curl'||op.mode==='bend';
   const emboss=reliefOps.filter(op=>!isCurve(op)),curves=reliefOps.filter(isCurve);
   // Keep the unbent pressure grid immutable. Dragging a point reuses the
   // emboss, paint, texture and edge mask instead of replaying every stroke.
   m.reliefKey=JSON.stringify(emboss);m.curveKey=JSON.stringify(curves);
   const sameEmboss=reuse&&cached.embossField&&cached.reliefKey===m.reliefKey;
   m.embossField=sameEmboss?cached.embossField:EdgeField.build(tex,emboss,m.seed);
   m.rolled=emboss.some(op=>op.mode==='edge'&&op.all);
   if(sameGauge&&sameEmboss&&cached.curveKey===m.curveKey){
    m.field=cached.field;m.range=cached.range
   }else{
    m.field=m.embossField;
    if(curves.length||m.seed?.flex){
     const {top}=m.embossField;
     const f=m.field={...m.embossField,top:top.slice(),curl:new Float32Array(top.length)};
     if(m.seed?.flex)Recut.applyFlex(f,m.seed);
     for(const op of curves)PaperCurve.apply(f,op,tex);
     for(let j=0;j<top.length;j++)f.curl[j]=f.top[j]-top[j];
     if(f.instant===undefined||curves.some(op=>op.mode==='curl'))f.instant=true;
     if(curves.some(op=>op.mode==='bend'&&op.radius<=Math.max(f.dx,f.dy)*10))f.fine=true
    }
    if(m.field.frontLoss)m.field=EdgeField.resolve(m.field,Depth.bulk(l,this),l.resin?3:0);
    let zmin=0,zmax=0;
    for(const z of m.field.top){if(z<zmin)zmin=z;if(z>zmax)zmax=z}
    m.range=[zmin,zmax]
   }
  }
  // Recolouring a wall cannot move a contact. During a stroke preserve
  // the identity used by the seating, pressure and tape contour caches.
  if(reuse&&typeof gesture!=='undefined'&&gesture?.type==='wall'&&gesture.l===l&&
     m.field===cached.field&&m.tex===cached.tex&&m.edgeTint===cached.edgeTint){
   Object.assign(cached,{edgePaint:m.edgePaint,supportInk:m.supportInk,wallKey:m.wallKey,token});
   if(cached.bleedView){cached.bleedView=null}
   return cached
  }
  this.sprites.set(l.id,m);return m
 }
 // A thin frame may expose the old printed margin. Extend just the backing,
 // leaving the artwork, cut coordinates and saved layer operations unchanged.
 thinFrame(spec){
  return !spec?.kind&&spec?.tight!=null&&MatFrame.inset(this.w,this.h,this.b,spec)<this.b+3
 }
 framedBase(l,m){
  if(m.bleedView)return m.bleedView;
  // Some legacy mats have an opening larger than the unpadded card.
  // Extend the backing only for those mats. Never resize a relief grid.
  if(m.shaped||m.field||l.glaze?.length||l.backOps?.length||l.edgeStrokes?.length)return m;
  const d=this.b,tex=surface(this.w+2*d,this.h+2*d),c=tex.getContext('2d');
  c.save();roundRect(c,0,0,tex.width,tex.height,46);c.clip();
  MatFrame.bleed(c,m.tex,this.w,this.h,d);c.restore();
  const layer=m.bleedView={...m,x:-d,y:-d,w:tex.width,h:tex.height,tex,edge:colorCopy(tex,m.edgeTint),front:null,coated:null,shine:null};
  if(l.edgeMatch)EdgeInk.bind(layer,l);
  return layer
 }
 // Keep the camera centred on the original image as trim is added or hidden.
 cardExtent(layers){
  let d=0;
  for(const l of layers){
   const spec=l.frame||l.fragment?.frame;
   if(spec)d=Math.max(d,MatFrame.pad(this.w,this.h,this.b,spec))
  }
  return d?{x:-d,y:-d,w:this.w+2*d,h:this.h+2*d}:this.base
 }
 // Thumbnails reuse the front of the same mesh rendered on the table.
 shaded(m,layer){
  // Keep the finish in register in the rack, dry fit and live reverse view.
  // This is a read-only view. The cut mask and original pigment stay separate.
  if(m.front)return m.front;
  const tex=layer&&(layer.resin||layer.glaze?.length)?Varnish.texture(layer,m,null,0,0):m.tex;
  if(!m.field)return tex;
  if(!m.front){
   const view=PaperMesh.render(m.field,tex,0,0,0);
   m.front=surface(m.w,m.h);m.front.getContext('2d').drawImage(view.canvas,view.x,view.y)
  }
  return m.front
 }
 // Interpolate the two triangles of a paper cell along their shared diagonal.
 heightAt(m,x,y){
  const {cols,rows,dx,dy,top}=m.field;
  x=clamp((x-m.x)/dx,0,cols-1);y=clamp((y-m.y)/dy,0,rows-1);
  const a=Math.min(cols-2,Math.floor(x)),b=Math.min(rows-2,Math.floor(y)),i=a+b*cols;
  const u=x-a,v=y-b;
  return u+v<=1?top[i]*(1-u-v)+top[i+1]*u+top[i+cols]*v:
   top[i+cols+1]*(u+v-1)+top[i+1]*(1-v)+top[i+cols]*(1-u)
 }
 project(m,x,y){
  if(!m?.field||!(this.yaw||this.pitch))return [x,y];
  const z=this.heightAt(m,x,y);
  return [x+(this.back?-1:1)*Math.tan(this.yaw)/Math.cos(this.pitch)*z,y-(this.back?-1:1)*Math.tan(this.pitch)*z]
 }
 // Keep both blades in paper coordinates. Between distant anchors a
 // straight cut can cross a raised region, so project along the segment too.
 cutPath(m,points,ox=0,oy=0){
  const path=new Path2D(),f=(this.yaw||this.pitch)&&m?.field;
  const vertex=(x,y,first)=>{
   const [u,v]=this.project(m,ox+x,oy+y);
   if(first)path.moveTo(u-ox,v-oy);else path.lineTo(u-ox,v-oy)
  };
  for(let i=0;i<points.length;i++){
   const [x,y]=points[i];
   if(i&&f){
    const [a,b]=points[i-1];
    const steps=Math.min(f.cols+f.rows,Math.ceil(Math.max(Math.abs(x-a)/f.dx,Math.abs(y-b)/f.dy)));
    for(let j=1;j<steps;j++)vertex(a+(x-a)*j/steps,b+(y-b)*j/steps,false)
   }
   vertex(x,y,!i)
  }
  return path
 }
 // Project selection masks through the same surface as the visible paper.
 // Separate cache keys keep a mask render from evicting the printed face.
 cutMask(c,m,ink){
  if(!m?.field||!(this.yaw||this.pitch)){c.drawImage(ink,0,0);return}
  const cache=this.cutFields??=new WeakMap();
  let f=cache.get(ink);
  if(!f||f.top!==m.field.top||f.version!==m.field.version){
   f={...m.field};cache.set(ink,f)
  }
  const direct=Math.cos(this.yaw)*Math.cos(this.pitch)<Math.cos(1.18)||!!this.turning&&PaperMesh.software();
  const empty=this.cutEdges??={rgb:new Uint8Array(0),contour:new Int16Array(0)};
  const view=direct?SoftPaper.render(f,ink,this.yaw,this.pitch,0,empty,true,null,!!this.turning):
   PaperMesh.render(f,ink,this.yaw,this.pitch,0,empty);
  c.save();
  if(direct)c.transform(1/Math.cos(this.yaw),0,-Math.tan(this.yaw)*Math.tan(this.pitch),1/Math.cos(this.pitch),0,0);
  c.drawImage(view.canvas,view.x,view.y);c.restore()
 }
 // Intersect an orthographic pointer ray with the nearest visible face.
 onPaper(m,x,y){
  if(!m?.field||!(this.yaw||this.pitch))return [x,y];
  const sx=(this.back?-1:1)*Math.tan(this.yaw)/Math.cos(this.pitch),sy=-(this.back?-1:1)*Math.tan(this.pitch);
  const [lo,hi]=m.range,step=Math.min(m.field.dx,m.field.dy)*.65/Math.max(.01,Math.abs(sx),Math.abs(sy));
  const gap=z=>z-this.heightAt(m,x-sx*z,y-sy*z);
  // Near either edge a ray can travel millions of pixels outside the
  // sprite. Only sample the part that can actually intersect the print.
  let a=hi+.05,stop=lo-.05;
  if(sx){
   const p=(x-m.x)/sx,q=(x-m.x-m.w)/sx;
   a=Math.min(a,Math.max(p,q)+step);stop=Math.max(stop,Math.min(p,q)-step)
  }
  if(sy){
   const p=(y-m.y)/sy,q=(y-m.y-m.h)/sy;
   a=Math.min(a,Math.max(p,q)+step);stop=Math.max(stop,Math.min(p,q)-step)
  }
  if(a<stop)return [x,y];
  let g=gap(a);
  for(let b=a-step;b>stop-step;b-=step){
   const f=gap(b);
   if(f<=0&&g>=0){
    let l=b,h=a;
    for(let i=0;i<12;i++){const z=(l+h)/2;if(gap(z)<0)l=z;else h=z}
    const u=x-sx*(l+h)/2,v=y-sy*(l+h)/2;
    if(Pieces.pick(m.tex,u-m.x,v-m.y))return [u,v]
   }
   a=b;g=f
  }
  return [x,y]
 }
 thumbnail(l,el,individual=false){
  if(!individual&&Assembly.grouped(l))return Assembly.thumbnail(l,el,this);
  const m=this.sprite(l),t=el.getContext('2d');let target=m;
  t.clearRect(0,0,el.width,el.height);
  if(m.shaped){
   const bbox=m.bbox||(m.bbox=Pieces.bounds(m.tex));
   if(bbox)target={...bbox,x:bbox.x+m.x,y:bbox.y+m.y}
  }else if(this.def.id==='fox'&&l.part==='star')target={x:207,y:275,w:103,h:111};
  else if(this.def.id==='fox'&&l.part==='fox')target={x:154,y:226,w:635,h:719};
  const s=(el.width-8)/Math.max(target.w,target.h);
  t.drawImage(this.shaded(m,l),(el.width-target.w*s)/2+(m.x-target.x)*s,(el.height-target.h*s)/2+(m.y-target.y)*s,m.w*s,m.h*s)
 }
 atBase([x,y]){return x>=0&&y>=0&&x<=this.w&&y<=this.h}
 findMask([x,y]){return this.masks.slice().reverse().find(m=>this.hit.isPointInPath(m.path,x,y))}
 // Ports, paper coordinates, ray casting and the depth buffer stay in
 // camera space. Only the final projection rotates around the workspace.
 spinDelta(x,y,inverse=false){
  if(!this.roll)return [x,y];
  const c=Math.cos(this.roll),s=Math.sin(this.roll)*(inverse?-1:1);
  return [c*x-s*y,s*x+c*y]
 }
 spin(x,y,inverse=false){
  if(!this.roll)return [x,y];
  const [u,v]=this.spinDelta(x-this.mx,y-this.my,inverse);
  return [this.mx+u,this.my+v]
 }
 poseCtx(c,dpr,angle=this.roll,mx=this.mx,my=this.my){
  if(!angle){c.setTransform(dpr,0,0,dpr,0,0);return}
  const a=Math.cos(angle),b=Math.sin(angle);
  c.setTransform(dpr*a,dpr*b,-dpr*b,dpr*a,dpr*(mx-a*mx+b*my),dpr*(my-b*mx-a*my))
 }
 // Inverse of each individual paper plane. Input stays aligned after rotation or separation.
 pos(x,y,l=this.layers[0],planeOnly=false){
  const p=this.ports.get(l?.id);if(!p)return [-1e4,-1e4];
  const v=(y-p.f)/p.d,u=(x-p.e-p.c*v)/p.a;return planeOnly||this.compare?[u,v]:this.onPaper((this.back?this.rearSprites:this.viewSprites||this.sprites).get(l.id),u,v)
 }
 pixel(x,y,l){
  const p=this.pos(x,y,l),m=this.sprite(l);return [p[0]-m.x,p[1]-m.y]
 }
 atLayer(x,y){
  const list=this.single?[this.single]:this.solo?Assembly.members(this.solo):Assembly.flatten(this.layers.filter(l=>!l.hidden));
  const order=new Map([...this.ports.keys()].map((id,i)=>[id,i]));list.sort((a,b)=>(order.get(a.id)??-1)-(order.get(b.id)??-1));
  for(let i=list.length-1;i>=0;i--){
   const l=list[i];if(!this.ports.has(l.id)||(l.hidden&&l!==this.solo&&l!==this.single))continue;
   if(this.weave&&this.weave.hidden(this.ports.get(l.id).index,...this.pos(x,y,l,true)))continue;
   const m=this.sprite(l),[u,v]=this.pixel(x,y,l);
   if(u<0||v<0||u>=m.w||v>=m.h)continue;
   if(l.id==='base'||m.shaped||l.frame?Pieces.pick(m.tex,u,v):this.hit.isPointInPath(m.path,u+m.x,v+m.y))return l
  }
  return null
 }
 request(){this.dirty=true;if(this.raf===null)this.raf=requestAnimationFrame(this.frame)}
 frame(now){
  this.raf=null;if(!this.ready)return;
  if(this.flipping)Reverse.tick(now);
  let dt=clamp((now-this.last)/1000,0,.04);this.last=now;
  if(this.auto){this.orbitTime+=dt;this.yaw=Math.sin(this.orbitTime*.73)*.88;this.pitch=-.19+Math.cos(this.orbitTime*.92)*.19}
  this.explode+=(this.targetSpread-this.explode)*Math.min(1,dt*9);
  if(Math.abs(this.targetSpread-this.explode)<.003)this.explode=this.targetSpread;
  this.ctx.resetTransform();this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);
  this.paint(this.ctx,this.cw,this.ch,this.dpr,now,false);
  this.dirty=false;
  if(this.anim&&now-this.anim.start>480)this.anim=null;
  if(this.pour&&now-this.pour.start>965)this.pour=null;
  if(this.fall||this.flipping||this.anim||this.pour||this.focusUntil>now||(this.auto||this.explode!==this.targetSpread))this.request()
 }
 coat(c,l,m,now,renderStatic){
  if(!l.resin)return;
  let {x,y,w,h}=m,shine=m.shine||(m.shine=surface(w,h)),g=shine.getContext('2d');
  const phase=(this.yaw||this.pitch)?this.yaw*.72+this.pitch*.44:this.pointer[0]*.24-this.pointer[1]*.13;
  g.globalCompositeOperation='source-over';g.clearRect(0,0,w,h);g.drawImage(m.tex,0,0);g.globalCompositeOperation='source-in';
  resinSheen(g,w,h,l.resin,phase);
  c.save();
  if(this.pour&&this.pour.id===l.id&&!renderStatic){
   const f=clamp((now-this.pour.start)/830,0,1),r=Math.hypot(w,h)*(1-Math.pow(1-f,2.1));
   c.beginPath();c.arc(this.pour.x,this.pour.y,r,0,TAU);c.clip()
  }
  c.drawImage(shine,x,y);
  if(m.path&&!m.shaped&&!m.field){c.clip(m.path);c.lineWidth=10;c.strokeStyle='#eee4ff9c';c.stroke(m.path);c.translate(2,3);c.strokeStyle='#fff9';c.lineWidth=3;c.stroke(m.path)}
  c.restore()
 }
 paint(c,vw,vh,dpr,now,output,finish=false,roll=output?0:this.roll||0){
  // Both faces share one camera and one stack. Project the same physical
  // sheet in reverse order when the eye passes its edge.
  const back=!finish&&this.back,dir=back?-1:1;
  const focused=finish?null:this.turning?.focus||(back&&this.rearTarget&&!this.rearTogether?Reverse.target():null);
  const one=finish?null:focused||this.single||this.solo;
  const joined=!!one&&!focused&&!this.single&&Assembly.grouped(one);
  const yaw=finish?-.28:this.yaw,pitch=finish?-.14:this.pitch;
  const spread=((one&&!joined)||finish)?0:this.explode;
  const pure=this.compare&&!finish&&!one;
  const layers=Depth.order(one?(joined?Assembly.members(one).filter(l=>l===one||!l.hidden):[one]):
   Assembly.flatten(this.layers.filter(l=>!l.hidden&&(!pure||l.id==='base'))).filter(l=>!l.hidden));
  if(!layers.length)return;
  const bleed=!one&&!pure&&layers.some(l=>this.thinFrame(l.frame));
  const side=Math.sin(yaw),a=dir*Math.cos(yaw),d=Math.cos(pitch),sn=Math.sin(pitch),skew=dir*side*sn;
  const projX=side*d,projY=-dir*sn;
  const incidence=Math.abs(a*d),grazing=incidence<Math.cos(1.18);
  // Keep the assembly camera stable while the pointer moves a child.
  const extent=joined?(this.soloBox??=Assembly.bounds(Assembly.members(one),this)):one?(this.trimView?.id===one.id?this.trimView:this.sprite(one)):this.cardExtent(layers);
  const midX=extent.x+extent.w/2,midY=extent.y+extent.h/2;
  // Black foam rests on the closest overlapping sheet, so two decorations
  // on opposite corners of the same card can both touch its surface.
  const bulk=l=>Depth.bulk(l,this);
  // Keep the supports still while pulling a point. On a large assembly,
  // rebuilding every adhesive pad at each pixel would stall the pointer.
  // Release, camera changes and exports always solve the actual contacts.
  const adjusting=!output&&typeof BendTool!=='undefined'&&BendTool.adjusting();
  const last=this.bendFrame;
  const held=adjusting&&last&&layers.length>=5&&!layers.some(l=>l.conform||l.ops?.some(op=>op.mode==='tuck'))&&last.yaw===yaw&&last.pitch===pitch&&last.back===back&&
   last.spread===spread&&layers.length===last.layers.length&&layers.every((l,i)=>l===last.layers[i]);
  const seating=held?last.seating:Depth.layout(layers,this);
  const {supports,levels,steps,contacts,distance:top,n}=seating;
  const groupSpread=null;
  const distance=top+spread*(groupSpread?Math.max(...groupSpread):144*n);
  const wide=Math.abs(a)*extent.w+Math.abs(skew)*extent.h+Math.abs(projX)*distance,high=extent.h*d+Math.abs(projY)*distance;
  const [avW,avH]=this.viewport;
  const co=Math.abs(Math.cos(roll)),si=Math.abs(Math.sin(roll));
  const fw=Math.max(extent.w,wide),fh=Math.max(extent.h,high);
  let scale=output?Math.min(vw/(co*wide+si*high+110),vh/(si*wide+co*high+118)):
   Math.min(avW/(co*fw+si*fh),avH/(si*fw+co*fh))*this.zoom;
  // Keep the entire turn in frame at a constant camera distance.
  if(output&&this.stableTurn)scale=Math.min(scale,vw/(Math.hypot(extent.w,Math.abs(sn)*extent.h+d*distance)+110));
  if(one&&!output)scale=Math.min(scale*.89,5*this.zoom);
  // Mounted exports share one orthographic camera with the surrounding case.
  const lens=output&&this.displayLens;
  if(lens)scale=lens.scale;
  const cx=output?(lens?.cx??vw/2):this.mx+this.pan[0],cy=output?(lens?.cy??vh/2):this.my+this.pan[1];
  if(!output){this.ports.clear();this.rearSprites.clear();(this.viewSprites??=new Map()).clear();this.unit=scale}
  const plane=(depth,x=0,y=0,id=null)=>{
   const p={a:scale*a,c:scale*skew,d:scale*d,e:cx+scale*(projX*depth+a*(x-midX)+skew*(y-midY)),f:cy+scale*(projY*depth+d*(y-midY))};
   if(roll){
    this.poseCtx(c,dpr,roll,output?cx:this.mx,output?cy:this.my);
    c.transform(p.a,0,p.c,p.d,p.e,p.f)
   }else c.setTransform(p.a*dpr,0,p.c*dpr,p.d*dpr,p.e*dpr,p.f*dpr);
   if(!output&&id)this.ports.set(id,p)
  };
  const offset=output?layers.map(()=>0):Gravity.offsets(this,layers,levels,now,!back&&!pure&&!spread&&(!one||joined));
  const zAt=i=>dir*(levels[i]+offset[i]+spread*(groupSpread?groupSpread[i]:144*steps[i])-(distance-bulk(layers[0]))/2)+(back?bulk(layers[i]):0);
  const stepX=(projX-skew*projY/d)/a,stepY=projY/d;
  const drawOrder=layers.map((_,i)=>i).sort((a,b)=>zAt(a)-zAt(b)||dir*(a-b));
  const surfaces=drawOrder.map(i=>{
   const l=layers[i],base=l.id==='base',paper=pure?this.base:held&&adjusting===l?this.sprite(l):seating.sprites?.[i]||this.sprite(l);
   let m=base&&bleed&&!back?this.framedBase(l,paper):paper;
   if(!output&&!back&&!pure&&m.field?.locks)m=LockMotion.move(this,l,m,now);
   if(!output)this.viewSprites.set(l.id,m);
   const raw=!output&&this.rawPaper===l.id;
   const x=one&&!joined?0:l.x,y=one&&!joined?0:l.y;
   return {l,i,base,m,raw,x,y,z:zAt(i)}
  });
  // Only explicit tucks need crossing masks while orbiting. Other curls
  // recover their full detail on pointerup, flip completion or pause.
  // An export (including a GIF frame) always uses the exact path.
  const inMotion=output?!!this.turning?.preview&&!this.turning.exporting:
   !!this.turning||!!this.auto&&!(typeof gesture!=='undefined'&&gesture);
  const quick=inMotion||!!this.turning?.exporting;
  const dense=quick&&surfaces.filter(s=>s.m.field&&!s.raw).length>=8;
  const weave=inMotion&&!surfaces.some(s=>s.m.tuckTarget)?null:held?last.weave:Weave.resolve(surfaces,{stepX,stepY,back,spread});
  if(!output){
   if(!back&&typeof gesture!=='undefined'&&gesture?.rub)SeamInk.preview(surfaces,gesture);
   this.weave=weave;
   if(!held)this.bendFrame=!inMotion&&layers.length>=5?{seating,layers,yaw,pitch,back,spread,weave}:null
  }
  // First cast each plane's shadows onto its backing, then draw the sheets.
  function shadow(sheet){
   const {l,i,base,m,raw,x,y,z}=sheet;
   if(back)return;
   if(base){
    plane(z);c.save();c.shadowColor='rgba(5,30,27,'+(.48*incidence)+')';c.shadowOffsetX=scale*dpr*14;c.shadowOffsetY=scale*dpr*30;c.shadowBlur=Math.max(1,scale*dpr*44);
    // Cast from actual ink, including transparent PNG corners and cutouts.
    const off=c.canvas.width*2;
    c.shadowOffsetX+=off;
    const transform=c.getTransform();transform.e-=off;
    c.setTransform(transform);c.drawImage(m.tex,m.x,m.y);c.restore()
   }else{
    plane(zAt(supports[i]),x,y);
    // A compressed lip meets the backing. A flat, offset copy of the print
    // would read as another wall at the rim, especially on dark artwork.
    const drift=one&&!i?Math.min(16,12/scale):(m.rolled&&!raw ? .35 : 1.6)+l.gap*3+offset[i]*.26;
    c.save();c.globalAlpha=Math.min(1,incidence*4)*(one?.55:l.gap<.04?.27:.47+Math.min(l.gap,2)*.08)*(1-spread*.8)*(m.rolled&&!one&&!raw ? .57 : 1);
    c.drawImage(!spread&&!raw?shadowInk(seating,layers,i,m):m.shadow,m.x-60+drift*.55,m.y-60+drift*1.24,m.shadow.width*2,m.shadow.height*2);
    c.restore()
   }
   if(i>0&&(l.bond||l.gap>0)&&contacts[i].height>.05){
    const thickness=bulk(l);
    plane(z,x,y);
    c.save();weave?.clip(c,i);
    sheet.edgePads=BlackTape.draw(c,m,stepX,stepY,contacts[i].height,thickness,contacts[i],false);
    // Tight contact shadow in front view. The side walls take over on tilt.
    const contact=1-Math.min(1,Math.hypot(stepX,stepY)*3);
    if(contact>0&&l.bond==='black'&&l.gap>0&&!m.field){
     const edge=m.darkEdge||(m.darkEdge=colorCopy(m.tex,'#181614'));
     c.save();c.globalAlpha=.78*contact*Math.min(1,l.gap*4);
     c.drawImage(edge,m.x+1.5,m.y+Math.min(6,2.3+l.gap*2.4));c.restore()
    }
    c.restore()
   }
  }
  // In local GPU mode send geometry to the same framebuffer and transfer
  // just one final image. Keep editable hit rasters on the settled path.
  if(inMotion&&typeof LocalGPU!=='undefined'&&LocalGPU.enabled()&&!surfaces.some(s=>s.raw)){
   const width=c.canvas.width,height=c.canvas.height;
   const [screenX,screenY]=roll&&!output?this.spin(cx,cy):[cx,cy];
   const view={width,height,cx:screenX*dpr,cy:screenY*dpr,roll,scale:scale*dpr,dir,yaw:dir*yaw,pitch:dir*pitch};
   const items=surfaces.map(sheet=>{
    const {m,l,i,base,z}=sheet,thickness=bulk(l);
    const x=sheet.x+m.x-midX,y=sheet.y+m.y-midY;
    const guide=back&&!output&&this.rearLight&&Reverse.target()===l;
    const rear=back||grazing?Reverse.rear(this,m,thickness,!!guide):null;
    if(back&&!output)this.rearSprites.set(l.id,rear);
    const tex=!back&&!pure&&(l.resin||l.glaze?.length)?Varnish.preview(l,m,yaw,pitch):m.tex;
    const pad=i>0&&(l.bond||l.gap>0)?BlackTape.mesh(m,contacts[i]):null;
    let cast=null;
    if(!back&&!base){
     const drift=one&&!i?Math.min(16,12/scale):(m.rolled?.35:1.6)+l.gap*3+offset[i]*.26;
     const alpha=Math.min(1,incidence*4)*(one?.55:l.gap<.04?.27:.47+Math.min(l.gap,2)*.08)*(1-spread*.8)*(m.rolled&&!one?.57:1);
     cast={tex:spread?m.shadow:shadowInk(seating,layers,i,m),x:x-60+drift*.55,y:y-60+drift*1.24,z:zAt(supports[i]),alpha}
    }
    return {x,y,z,field:m.field,tex,edge:m.edgePaint||m.edgeTint||'#c4aa7c',cut:m.tex,
     thickness,opposite:rear?.tex,pad,shadow:cast}
   });
   const image=LocalGPU.scene(view,items);
   if(image){
    for(const sheet of surfaces){
     if(sheet.base&&!back)shadow(sheet);
     if(!output){
      plane(sheet.z,sheet.x,sheet.y,sheet.l.id);
      this.ports.get(sheet.l.id).index=sheet.i
     }
    }
    c.resetTransform();c.drawImage(image,0,0,width,height,0,0,width,height);
    if(!output&&!pure&&!this.flipping)this.overlay(c,now,dpr,scale);
    c.resetTransform();return
   }
  }
  // A pull only changes one sheet. Composite the other sheets once, on
  // either side of the active one, until the pull ends. Keep this bounded
  // on high-DPI screens. No editing overlays enter the cached images.
  const dest=c,w=dest.canvas?.width||0,h=dest.canvas?.height||0;
  const isolate=held&&!back&&!this.fall&&!spread&&layers.includes(adjusting)&&w*h>0&&w*h<=4200000;
  const cache=isolate&&last.buffers;
  const reuse=cache&&cache.l===adjusting&&cache.w===w&&cache.h===h&&cache.cx===cx&&cache.cy===cy&&cache.scale===scale&&cache.roll===roll;
  const blit=img=>{dest.resetTransform();dest.drawImage(img,0,0)};
  if(isolate){
   if(reuse){
    this.ports=new Map(cache.ports);
    blit(cache.below)
   }else{
    last.buffers={l:adjusting,w,h,cx,cy,scale,roll,below:surface(w,h),above:surface(w,h)};
    c=last.buffers.below.getContext('2d')
   }
  }
  let next=reuse?surfaces.length:0;
  for(const sheet of surfaces){
   const {l,i,base,m,raw,x,y,z}=sheet;
   if(reuse&&l!==adjusting)continue;
   while(next<surfaces.length&&surfaces[next].z===z)shadow(surfaces[next++]);
   if(isolate&&!reuse&&l===adjusting){c=dest;blit(last.buffers.below)}
   plane(z,x,y,l.id);
   if(!output)this.ports.get(l.id).index=i;
   c.save();weave?.clip(c,i);
   const thickness=bulk(l),shift=base?1:.55;
   const active=back?Reverse.target():null;
   const stock=back?Reverse.rear(this,m,thickness,!!this.rearLight&&!output&&active===l):m;
   if(back&&!output)this.rearSprites.set(l.id,stock);
   const live=!output&&this.glazing?.id===l.id?this.glazing.op:null;
   const local=!back&&!pure&&(l.glaze?.length||live);
   const tex=local?Varnish.texture(l,m,live,yaw,pitch):stock.tex;
   // Varying pigment needs a real contour even on unembossed paper.
   const field=(stock.field||m.edgePaint?.rgb)&&!raw;
   const preview=quick||adjusting===l;
   // Near profile, the flat blits below separate into stripes once the
   // projected print is narrower than a step plus its antialiased edges.
   const profile=!field&&!raw&&grazing&&scale*dpr*thickness>=1&&Math.min(incidence*m.w,d*m.h)<thickness/16+2;
   if(profile||field&&(grazing||preview&&PaperMesh.software())){
    // A planar CPU mesh only needs the visible face and its contour.
    const skipReverse=profile&&!(typeof LocalGPU!=='undefined'&&LocalGPU.enabled());
    const opposite=skipReverse?null:back?m.tex:Reverse.rear(this,m,thickness,false).tex;
    const view=Grazing.render(stock,tex,dir*yaw,dir*pitch,thickness,m.edgePaint||m.edgeTint||'#c4aa7c',opposite,dense?'stack':preview);
    if(!output)this.ports.get(l.id).raster={view,direct:true};
    c.save();c.translate(m.x,m.y);
    // Remove in-plane foreshortening: the direct renderer already includes it.
    c.transform(dir/a,0,-skew/(a*d),1/d,0,0);
    c.drawImage(view.canvas,view.x,view.y);
    if(!back&&l.resin&&!pure&&!local)this.coat(c,l,{x:view.x,y:view.y,w:view.canvas.width,h:view.canvas.height,tex:view.canvas},now,output);
    c.restore()
   }else if(field){
    const view=PaperMesh.render(stock.field,tex,dir*yaw,dir*pitch,thickness,m.edgePaint,stock.tex);
    if(!output)this.ports.get(l.id).raster={view,direct:false};
    const px=m.x+view.x,py=m.y+view.y;
    c.drawImage(view.canvas,px,py);
    if(!back&&l.resin&&!pure&&!local){
     if(!m.coated||m.coated.tex!==view.canvas)m.coated={x:px,y:py,w:view.canvas.width,h:view.canvas.height,tex:view.canvas};
     m.coated.x=px;m.coated.y=py;this.coat(c,l,m.coated,now,output)
    }
   }else{
    const repeats=base&&!yaw&&!pitch?0:clamp(Math.ceil(scale*thickness*1.8),1,16);
    const drop=base?0:shift*Math.max(0,1-1.2*Math.hypot(stepX,stepY));
    for(let f=repeats;f>0;f--){
     const amount=thickness*f/repeats;
     c.drawImage(m.edge,m.x-stepX*amount,m.y+(drop-stepY)*amount)
    }
    if(!base&&!yaw&&!pitch)c.drawImage(m.edge,m.x-.5,m.y-.4);
    c.drawImage(tex,m.x,m.y);
    if(!back&&!pure&&!local)this.coat(c,l,m,now,output)
   }
   if(back&&i>0&&(l.bond||l.gap>0)&&contacts[i].height>.05)sheet.edgePads=BlackTape.draw(c,m,-stepX,-stepY,contacts[i].height,0,contacts[i],true);
   if(!output&&sheet.edgePads)this.ports.get(l.id).edgePads=sheet.edgePads;
   c.restore();
   if(isolate&&!reuse&&l===adjusting)c=last.buffers.above.getContext('2d')
  }
  if(isolate){
   c=dest;
   if(!reuse)last.buffers.ports=new Map(this.ports);
   blit(last.buffers.above)
  }
  if(!output&&!pure&&!this.flipping){
   this.overlay(c,now,dpr,scale);
   if(back&&!this.turning)FrontPanel.preview(this,Reverse.target())
  }
  c.resetTransform()
 }
 overlay(c,now,dpr,scale){
  const apply=id=>{
   const p=this.ports.get(id);
   if(!p)return false;
   this.poseCtx(c,dpr);c.transform(p.a,0,p.c,p.d,p.e,p.f);return true
  };
  const outline=(path,alpha=1,open=false)=>{
   if(!path)return;
   c.save();c.globalAlpha=alpha;c.strokeStyle='#17473b';c.fillStyle='#fffdb731';if(!open)c.fill(path);
   c.lineWidth=3.4/scale;c.lineJoin='round';c.stroke(path);c.strokeStyle='#fff4b6';c.lineWidth=2.1/scale;
   c.setLineDash([6/scale,4/scale]);c.stroke(path);c.restore()
  };
  // The unbent cutting path is only correct for flat paper. Use the
  // rendered face itself as the highlight so a rolled rim stays thin.
  const lightFace=(id,amount)=>{
   const raster=this.ports.get(id)?.raster;
   const m=(this.back?this.rearSprites:this.viewSprites||this.sprites).get(id);
   if(!raster||!m)return false;
   const {view,direct}=raster;
   c.save();c.translate(m.x,m.y);
   if(direct){
    const cy=Math.cos(this.yaw),cp=Math.cos(this.pitch);
    c.transform(1/cy,0,-Math.tan(this.yaw)*Math.tan(this.pitch),1/cp,0,0)
   }
   c.globalAlpha=amount;c.globalCompositeOperation='screen';
   c.drawImage(view.canvas,view.x,view.y);c.restore();return true
  };
  if(this.stroke.length&&apply(this.strokeId||'base')){
   const m=(this.back?this.rearSprites:this.viewSprites||this.sprites).get(this.strokeId);
   const p=this.cutPath(m,this.stroke);
   outline(p,1,openCut());c.beginPath();c.arc(...this.project(m,...this.stroke[0]),4.5/scale,0,TAU);c.fillStyle='#ff9f57';c.fill();c.strokeStyle='#fff';c.lineWidth=1.4/scale;c.stroke()
  }else if(this.hover&&apply(this.hover.id||'base')){
   if(tool==='cut'||!lightFace(this.hover.id,this.hover.bondTarget ? .26 : .14)){
    if(this.hover.bondTarget&&!this.hover.path){
     const m=this.sprite(this.hover.bondTarget);
     c.save();c.globalAlpha=.35;c.drawImage(m.edge,m.x,m.y);c.restore()
    }else outline(this.hover.path)
   }
  }
  else if(this.focusUntil>now&&this.focus&&apply(this.focus.id)){
   const f=this.sprite(this.focus),opacity=clamp((this.focusUntil-now)/240,0,1);
   if(!lightFace(this.focus.id,opacity*.25)){
    if(!f.shaped)outline(f.path,opacity);
    else{
     c.save();c.globalAlpha=opacity*.37;c.drawImage(f.edge,f.x,f.y);c.restore()
    }
   }
  }
  if(!ShelfTrim.pending())Finder.overlay(c,apply,scale,outline);
  ShelfTrim.overlay(c,apply,scale);
  if(typeof BendTool!=='undefined'&&BendTool.active())BendTool.overlay(c);
  if(typeof RepairBrush!=='undefined'&&tool==='restore')RepairBrush.overlay(c,apply);
  if(typeof Practice!=='undefined'&&Practice.active())Practice.overlay(c);
  const marker=this.brush;
  if(marker&&apply(marker.id)){
   c.save();
   let bx=marker.x,by=marker.y;
   if(marker.screen){
    this.poseCtx(c,dpr);c.scale(scale,scale);
    bx=marker.screen[0]/scale;by=marker.screen[1]/scale
   }
   c.beginPath();c.arc(bx,by,marker.r,0,TAU);c.lineWidth=3/scale;c.strokeStyle='#112b2aab';c.stroke();
   c.strokeStyle='#fffbed';c.lineWidth=1.45/scale;c.stroke();c.fillStyle=marker.color||'#fff9ed';
   c.beginPath();c.arc(bx,by,2/scale,0,TAU);c.fill();c.restore()
  }
 }
 snap(finish=false){
  const large=this.w>this.h;
  const C=surface(large?2048:1536,large?1536:2048);
  this.paint(C.getContext('2d'),C.width,C.height,1,performance.now(),true,finish,finish?0:this.roll||0);
  return C
 }
}
