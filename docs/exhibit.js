'use strict';
// A presentation frame belongs to the finished print, never to the editable layers.
const Exhibit=(()=>{
 const finishes=[['plain','기본'],['ivory','아이보리 액자'],['walnut','월넛 액자'],['magnetic','자석식 카드 홀더']];
 function random(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 }
 // Generate a separate sawn board for each rail. Long bowed growth lines,
 // grain pores and the broad bands beneath them share a single displacement.
 function board(w,h,walnut,seed){
  const C=surface(w,h),c=C.getContext('2d'),im=c.createImageData(w,h),p=im.data;
  const rand=random(seed),n=h*4+160,streak=Float32Array.from({length:n},()=>rand()-.5);
  const bend=rand()*6,phase=rand()*6,rate=rand()*2+2.5;
  const base=walnut?[129,80,51]:[247,243,232],tint=walnut?[1,.79,.56]:[1,1.13,1.2];
  const pores=new Float32Array(h),offsets=[],waves=[];
  for(let y=0;y<h;y++){
   offsets[y]=Math.sin(y*.24+phase)*.45+Math.sin(y*.1+bend)*.3;
   waves[y]=Math.cos(y*.08+phase)
  }
  for(let x=0;x<w;x++){
   const u=x/w,warp=5*Math.sin(u*rate+bend)+1.3*Math.sin(u*13+phase)+.24*Math.sin(u*55+phase);
   const band=4*Math.sin(u*4+phase),drift=2*Math.sin(u*7+bend);
   for(let y=0;y<h;y++){
    const z=(y+16+warp+offsets[y]+waves[y]*drift)*3,q=z|0;
    const fine=streak[q]+(z-q)*(streak[q+1]-streak[q]);
    const k=z*.13,r=k|0,wide=streak[r]+(k-r)*(streak[r+1]-streak[r]);
    pores[y]=pores[y]*.91+(rand()>.96?-rand()*14:0);
    const grain=fine*21+wide*37+band+pores[y]+(rand()-.5)*11;
    const tone=grain*(walnut?1:.16),i=4*(w*y+x);
    p[i]=base[0]+tone*tint[0];p[i+1]=base[1]+tone*tint[1];p[i+2]=base[2]+tone*tint[2];p[i+3]=255
   }
  }
  c.putImageData(im,0,0);return C
 }
 function gradient(c,x,y,u,v,stops){
  const g=c.createLinearGradient(x,y,u,v);
  for(const [at,color] of stops)g.addColorStop(at,color);
  return g
 }
 function polygon(c,points,fill){
  c.beginPath();c.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
  c.closePath();if(fill){c.fillStyle=fill;c.fill()}
 }
 function rails(c,W,H,R,walnut){
  // Start at the top-left corner of each rail, with local +y always inward.
  for(const [i,[x,y,L]] of [[0,0,W],[W,0,H],[W,H,W],[0,H,H]].entries()){
   c.save();c.translate(x,y);c.rotate(i*Math.PI/2);
   polygon(c,[[0,0],[L,0],[L-R,R],[R,R]]);c.clip();
   c.drawImage(board(L,R,walnut,101+457*i),0,0);
   // Each miter catches a narrow highlight, then falls away at the inner lip.
   const sun=i===0||i===3;
   c.fillStyle=gradient(c,0,0,0,R,[
    [0,'#23120750'],[.018,sun?'#fffcebcb':'#42281965'],[.055,sun?'#fff9ea29':'#542c171f'],
    [.1,'#ffffff00'],[.9,'#53251009'],[.942,sun?'#3c21151c':'#fffce524'],
    [.98,sun?'#31180b68':'#fffbe5a0'],[1,'#321c1290']
   ]);
   c.fillRect(0,0,L,R);
   c.lineWidth=1.3;c.strokeStyle=walnut?'#2b130a94':'#59493a5c';c.beginPath();c.moveTo(0,0);c.lineTo(R,R);c.stroke();
   c.lineWidth=1;c.strokeStyle='#fff9ed65';c.beginPath();c.moveTo(L,0);c.lineTo(L-R,R);c.stroke();
   c.restore()
  }
 }
 function mount(c,w,h,r,walnut){
  // The narrow reveal is paper matting. Repeating the art here would
  // expose a second copy of its edges whenever the frame tilts.
  c.fillStyle=gradient(c,0,0,w,h,walnut?[[0,'#eadabd'],[1,'#b79978']]:[[0,'#fffdf4'],[1,'#d5c8b4']]);
  c.fillRect(0,0,w,h);
  const tile=surface(135,135),g=tile.getContext('2d'),im=g.createImageData(135,135),rand=random(420);
  for(let i=0;i<im.data.length;i+=4){
   const value=rand()+rand()-1;
   im.data[i]=im.data[i+1]=im.data[i+2]=value<0?0:255;im.data[i+3]=Math.abs(value)*17
  }
  g.putImageData(im,0,0);c.fillStyle=c.createPattern(tile,'repeat');c.fillRect(0,0,w,h);
  // Soft recessed shadows are longest on the two sides facing the light.
  for(const [i,[x,y,length]] of [[0,0,w],[w,0,h],[w,h,w],[0,h,h]].entries()){
   const lit=i===1||i===2,depth=r*[1.46,.47,.55,1.16][i];
   c.save();c.translate(x,y);c.rotate(i*Math.PI/2);
   c.fillStyle=gradient(c,0,0,0,depth,[[0,lit?'#33231553':'#231b15a6'],[.24,lit?'#4e2f1d1f':'#36251b62'],[.65,lit?'#32190e07':'#40281a18'],[1,'#311b1100']]);
   c.fillRect(0,0,length,depth);c.restore()
  }
 }
 // Coordinates are the paper renderer's native units. Measure once per finish,
 // including moved pieces, attached groups, adhesive gaps and sculpted relief.
 function bounds(studio){
  const b=studio.base,layers=Depth.order(Assembly.flatten(studio.layers.filter(l=>!l.hidden)).filter(l=>!l.hidden));
  const {levels,distance,sprites}=Depth.layout(layers,studio);
  let left=b.x,right=b.x+b.w,top=b.y,bottom=b.y+b.h,low=-Depth.bulk(layers[0],studio),high=distance;
  for(const [i,l] of layers.entries()){
   const m=sprites?.[i]||studio.sprite(l),x=m.x+l.x,y=m.y+l.y,t=Depth.bulk(l,studio);
   left=Math.min(left,x);right=Math.max(right,x+m.w);
   top=Math.min(top,y);bottom=Math.max(bottom,y+m.h);
   if(m.field)for(const relief of m.field.top){
    high=Math.max(high,levels[i]+relief);
    low=Math.min(low,levels[i]+relief-t)
   }
  }
  return {w:right-left,h:bottom-top,depth:high-low,x:(left+right-b.w)/2-b.x,
   y:(top+bottom-b.h)/2-b.y,z:(low+high-distance+Depth.bulk(layers[0],studio))/2}
 }
 function outline(w,h,r){
  if(!r)return [[0,0],[w,0],[w,h],[0,h]];
  const path=[];
  for(const [j,[x,y]] of [[w-r,r],[w-r,h-r],[r,h-r],[r,r]].entries()){
   for(let i=0;i<=8;i++){
    const angle=(j-1+i/8)*Math.PI/2;
    path.push([x+r*Math.cos(angle),y+r*Math.sin(angle)])
   }
  }
  return path
 }
 function magnet(c,x,y,r){
  const ring=(size,fill)=>{
   c.beginPath();c.arc(x,y,size*r,0,Math.PI*2);c.fillStyle=fill;c.fill()
  };
  const metal=gradient(c,x-r,y-r,x+r,y+r,[[0,'#495a63'],[.24,'#c4d1d6'],[.38,'white'],[.6,'#95a6ad'],[.85,'#e2ebed'],[1,'#4c6268']]);
  ring(1.23,'#f7ffff9c');ring(1.14,'#30505fb5');ring(1.01,'#fbffff');ring(.94,'#596971');ring(.85,metal);
  c.lineWidth=r*.034;c.strokeStyle='#60798477';
  for(let i=1;i<6;i++){c.beginPath();c.arc(x,y,i*r*.132,0,Math.PI*2);c.stroke()}
 }
 function acrylic(c,housing,near,shine){
  const {w,h,unit:u,r,margin,head}=housing;
  function rect(x,y,width,height,rad,stroke,line,fill){
   c.beginPath();c.roundRect(x,y,width,height,rad);
   if(fill){c.fillStyle=fill;c.fill()}
   if(stroke){c.lineWidth=line;c.strokeStyle=stroke;c.stroke()}
  }
  const rim=(i,line,color,fill)=>rect(i,i,w-2*i,h-2*i,r-i,color,line,fill);
  const glass=gradient(c,0,0,w,h,[[0,'#f5ffff'],[.27,'#b7d7e7'],[.46,'#ffffff'],[.79,'#82b4cf'],[1,'#e3ffff']]);
  const inset=(d,stroke,width)=>rect(margin-d,margin+head-d,w-2*margin+2*d,h-2*margin-head+2*d,u*.028+d,stroke,width);
  if(!near){
   rim(u*.004,u*.007,'#b6ddeaed','#bfeaff29');
   inset(0,'#254657aa',.009*u);
   inset(.006*u,'#faffffbd',.005*u);
   return
  }
  rim(.003*u,.006*u,glass,'#dafaff08');
  rim(.01*u,.006*u,'#344e5f85');
  rim(.014*u,.003*u,'#ffffffda');
  rim(.021*u,.004*u,'#d6f7ff88');
  inset(.006*u,'#15324787',.005*u);inset(.01*u,'#efffffbb',.004*u);
  c.save();c.beginPath();c.roundRect(0,0,w,h,r);c.clip();
  // Two broad reflections drift across the cover with the camera.
  const start=-w*.25+shine*w*.48;
  c.fillStyle=gradient(c,start,0,start+w*1.2,h*.35,[
   [0,'#ffffff00'],[.36,'#ffffff00'],[.37,'#ffffff14'],[.49,'#ffffff04'],
   [.53,'#ffffff20'],[.535,'#ffffff00'],[.85,'#a7e2ff00'],[1,'#acf1ff12']
  ]);
  c.fillRect(0,0,w,h);c.restore();
  const cy=(head+margin)/2;
  magnet(c,w/2,cy,.038*u);
  for(const x of [w*.21,w*.79]){
   rect(x-.06*u,h-.046*u,.12*u,.021*u,.006*u,'#d6faffdf',.0035*u,'#61899b77');
   rect(x-.044*u,h-.041*u,.088*u,.008*u,.002*u,null,0,'#dbf6ffbd')
  }
 }
 function housing(studio,kind){
  const box=bounds(studio),unit=Math.min(box.w,box.h),clear=kind==='magnetic',dark=kind==='walnut';
  const rail=unit*.066,margin=clear?unit*.063:rail+unit*.037,head=clear?unit*.085:0;
  const w=box.w+2*margin,h=box.h+2*margin+head,r=clear?unit*.041:0;
  const depth=box.depth+unit*(clear ? .067 : .084);
  const face={w,h,unit,r,margin,head};
  const hull=outline(w,h,r);
  const norm=2048/Math.max(w,h);
  const width=Math.round(w*norm),height=Math.round(h*norm);
  let trim,mat;
  if(!clear){
   // Rasterize the grain once, at export resolution. The two textures ride
   // on different physical planes, with a real side wall between them.
   trim=surface(width,height);mat=surface(width,height);
   const t=trim.getContext('2d'),m=mat.getContext('2d');
   const R=Math.max(2,Math.round(rail*norm));
   rails(t,width,height,R,dark);
   mount(m,width,height,R,dark)
  }
  function project(c,camera,pixelRatio){
   const dir=camera.back?-1:1,s=Math.sin(camera.pitch),d=Math.cos(camera.pitch);
   const a=Math.cos(camera.yaw),side=Math.sin(camera.yaw),k=dir*side*s;
   const dx=side*d,dy=-dir*s;
   const scale=.944*Math.min(width/Math.hypot(w,Math.abs(s)*h+d*depth),height/(h*d+Math.abs(s)*depth));
   const x=dir*box.x,y=box.y-head/2,z=dir*box.z;
   camera.displayLens={scale,cx:width/2-scale*(a*x+k*y+dx*z),cy:height/2-scale*(d*y+dy*z)};
   const factor=scale*pixelRatio;
   const point=([u,v],z)=>[a*(u-w/2)+k*(v-h/2)+dx*z,d*(v-h/2)+dy*z];
   const D=depth/2;
   function world(){
    c.setTransform(factor,0,0,factor,pixelRatio*width/2,pixelRatio*height/2)
   }
   function plane(z,paint){
    const [x,y]=point([0,0],z);c.save();c.transform(a,0,k,d,x,y);paint();c.restore()
   }
   function wall(path,far,near,inside){
    for(let i=0;i<path.length;i++){
     const p=path[i],q=path[(i+1)%path.length],A=point(p,near),B=point(q,near);
     const cross=(B[0]-A[0])*dy-(B[1]-A[1])*dx;
     if(inside?cross>=0:cross<=0)continue;
     const C=point(q,far),E=point(p,far),along=Math.abs(q[1]-p[1])>Math.abs(q[0]-p[0]);
     const tone=dark?(along?'#57301d':'#865134'):(along?'#a69e8f':'#d2c9b9');
     const paint=clear?gradient(c,...E,...A,[[0,'#c5f4ffb8'],[.12,'#5c97af68'],[.48,'#e6ffff75'],[.83,'#71a8c5a0'],[1,'#f4ffffd9']]):tone;
     polygon(c,[A,B,C,E],paint);
     if(clear){
      c.beginPath();c.moveTo(...A);c.lineTo(...B);
      c.strokeStyle='#e3faff9c';c.lineWidth=unit*.002;c.stroke()
     }else{
      c.fillStyle=gradient(c,...E,...A,[[0,'#1b0c0647'],[.88,inside?'#12080380':'#ffefcf11'],[1,inside?'#301b135e':'#ffefcf57']]);c.fill()
     }
    }
   }
   // Paint the rear plate, sides and sill before drawing the paper stack.
   c.save();world();
   if(clear){
    plane(-D,()=>acrylic(c,face,false,side));
    wall(hull,-D,D-unit*.028,false);wall(hull,D-unit*.028,D,false)
   }else{
    wall(hull,-D,D,false);
    const aperture=[[rail,rail],[w-rail,rail],[w-rail,h-rail],[rail,h-rail]];
    polygon(c,aperture.map(p=>point(p,D)));c.clip();
    plane(-D,()=>c.drawImage(mat,0,0,w,h));
    wall(aperture,-D,D,true)
   }
   if(clear){
    // Contain the renderer's soft paper shadows within the acrylic silhouette.
    const rear=hull.map(p=>point(p,-D)),front=hull.map(p=>point(p,D));
    const points=rear.concat(front).sort((p,q)=>p[0]-q[0]||p[1]-q[1]);
    function chain(points){
     const line=[];
     for(const p of points){
      while(line.length>1){
       const a=line.at(-2),b=line.at(-1);
       if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break;
       line.pop()
      }
      line.push(p)
     }
     return line.slice(0,-1)
    }
    polygon(c,chain(points).concat(chain(points.reverse())));c.clip()
   }
   c.resetTransform();
   return ()=>{
    c.restore();c.save();world();
    plane(D,()=>{
     if(clear)acrylic(c,face,true,side);
     else c.drawImage(trim,0,0,w,h)
    });
    c.restore()
   }
  }
  return {width,height,project}
 }
 English.add({
  '자석식 카드 홀더':'Magnetic Card Holder',
  '자석식 카드 홀더에 담은 완성 작품':'Finished artwork in a magnetic card holder',
  '액자와 홀더':'Frames & holders',
  '그림 크기와 쌓인 높이에 맞춰 자동 조절돼요.':'Fits the artwork and stack depth automatically.',
  '완성 작품 미리보기':'Artwork preview',
  '방향키로 회전하고 +와 −로 확대하거나 축소하세요.':'Use the arrow keys to rotate and + or − to zoom.',
  '드래그로 회전 · 휠로 확대 · 휠을 누르고 이동':'Drag to rotate · Scroll to zoom · Middle-drag to pan',
  '한 손가락으로 회전 · 두 손가락으로 확대 및 이동':'Drag to rotate · Pinch to zoom and pan',
  '미리보기 조절':'Preview controls',
  '시점 초기화':'Reset view',
  '확대 초기화':'Reset zoom',
  '정면':'Front',
  '카드 뒤집기':'Flip card',
  '뒤집기':'Flip',
  '현재 시점으로 PNG 저장':'Save PNG from this view',
  'PNG는 지금 보이는 그대로, GIF는 이 각도에서 한 바퀴 돌아요.':'PNG saves this view. GIF makes one full turn from this angle.'
 });
 let dispose;
 function setup(){
  dispose?.();
  const pane=document.querySelector('.finishPreview'),content=pane.parentElement;
  const title=byId('workTitle'),note=content.querySelector('.modalnote'),actions=content.querySelector('.dialogActions');
  const viewer=document.createElement('section'),options=document.createElement('section');
  viewer.className='finishViewer';options.className='finishSettings';
  content.append(viewer,options);
  viewer.appendChild(pane);
  const image=surface(1,1),out=image.getContext('2d');
  pane.replaceChildren(image);pane.tabIndex=0;
  pane.setAttribute('role','group');pane.setAttribute('aria-label','완성 작품 미리보기');
  pane.setAttribute('aria-description','방향키로 회전하고 +와 −로 확대하거나 축소하세요.');
  image.setAttribute('role','img');image.setAttribute('aria-label','완성 작품');
  viewer.insertAdjacentHTML('beforeend',
   '<div class="exhibitControls" role="group" aria-label="미리보기 조절">'+
    btn('printLess','minus','축소')+'<button id="printPercent" title="확대 초기화" aria-label="확대 초기화">100%</button>'+btn('printMore','plus','확대')+
    '<i class="vr"></i><button id="printFront">'+icon('front')+'정면</button>'+
    '<button id="printFlip" title="카드 뒤집기">'+icon('turn')+'뒤집기</button>'+btn('printReset','refresh','시점 초기화')+'</div>'+
   '<p class="exhibitHint"><span>드래그로 회전 · 휠로 확대 · 휠을 누르고 이동</span><span>한 손가락으로 회전 · 두 손가락으로 확대 및 이동</span></p>');
  const bar=document.createElement('div');
  bar.className='exhibitOptions';bar.setAttribute('role','group');bar.setAttribute('aria-label','액자와 홀더');
  options.innerHTML='<label class="finishCaption" for="workTitle">작품 이름</label>';
  options.appendChild(title);
  title.insertAdjacentHTML('afterend','<div class="finishCaption">액자와 홀더</div>');
  const fitNote=document.createElement('p');
  fitNote.className='fitNote';fitNote.textContent='그림 크기와 쌓인 높이에 맞춰 자동 조절돼요.';
  options.append(bar,fitNote,actions);
  actions.insertAdjacentHTML('afterend','<p class="exhibitSaveHint">PNG는 지금 보이는 그대로, GIF는 이 각도에서 한 바퀴 돌아요.</p>');
  options.appendChild(byId('collect'));
  if(note)options.appendChild(note);
  byId('savePic').title='현재 시점으로 PNG 저장';
  byId('savePic').className='cta';byId('collect').className='secondary';

  // Use the studio's actual paper meshes and view-dependent varnish, but
  // isolate the camera. A solo edit or a layer spread never leaks into a print.
  const camera=Object.assign(Object.create(S),{
   single:null,solo:null,compare:false,explode:0,turning:null,rearTogether:true,
   rearTarget:null,rearLight:false,pointer:[0,0],fall:null,stableTurn:true
  });
  const plain={width:S.w>S.h?2048:1536,height:S.w>S.h?1536:2048};
  const initial=Reverse.unfold(S);
  let {turn:angle,pitch,roll}=initial;
  let zoom=1,panX=0,panY=0;
  let mat=null,print=null,printRoll=0,dirty=true,draft=false,raf=null,closed=false;
  const fingers=new Map();
  const live=()=>!closed&&pane.isConnected&&modal.open;
  const control=id=>viewer.querySelector('#'+id);
  const less=control('printLess'),more=control('printMore'),pct=control('printPercent');
  function pose(turn,quick){
   Object.assign(camera,Reverse.fold(turn,pitch,roll));
   camera.turning=quick?{preview:true}:null;
  }
  function renderModel(canvas,dpr){
   const ctx=canvas.getContext('2d'),{width,height}=size();
   ctx.resetTransform();ctx.clearRect(0,0,canvas.width,canvas.height);
   const front=mat?.project(ctx,camera,dpr);
   try{camera.paint(ctx,width,height,dpr,performance.now(),true)}
   finally{front?.();camera.displayLens=null}
  }
  function project(quick){
   pose(angle,quick);
   printRoll=camera.roll;
   const dpr=quick ? .375 : 1;
   const {width,height}=size(),w=Math.round(width*dpr),h=Math.round(height*dpr);
   if(!print||print.width!==w||print.height!==h)print=surface(w,h);
   renderModel(print,dpr);
   draft=quick;dirty=false
  }
  function size(){
   return {width:mat?.width||plain.width,height:mat?.height||plain.height}
  }
  function composite(ctx,model,spin){
   const {width:W,height:H}=size(),{width,height}=ctx.canvas;
   ctx.resetTransform();ctx.clearRect(0,0,width,height);
   ctx.setTransform(width/W*zoom,0,0,height/H*zoom,width*((1-zoom)/2+panX),height*((1-zoom)/2+panY));
   // Roll the paper and both sides of its housing as a single unit. A
   // vertical half-turn reverses both axes without changing the crop.
   if(spin){
    const co=Math.abs(Math.cos(spin)),si=Math.abs(Math.sin(spin));
    const fit=Math.min(W/(W*co+H*si),H/(W*si+H*co));
    ctx.translate(W/2,H/2);ctx.rotate(spin);ctx.scale(fit,fit);ctx.translate(-W/2,-H/2)
   }
   ctx.drawImage(model,0,0,W,H);
   ctx.resetTransform()
  }
  function animateFrame(progress,width,height){
   if(!live())throw new DOMException('Closed','AbortError');
   // Render a separate, bounded buffer. Do not overwrite the still preview
   // or capture editor controls. GIF and PNG use the same lens and crop.
   const {width:W,height:H}=size();
   const dpr=Math.min(1,Math.ceil(Math.max(width/W,height/H)*zoom*16)/16);
   const raw=surface(Math.round(W*dpr),Math.round(H*dpr)),result=surface(width,height);
   pose(angle+progress*TAU,true);
   camera.turning.exporting=true;
   renderModel(raw,dpr);
   composite(result.getContext('2d'),raw,camera.roll);
   raw.width=raw.height=1;
   return result
  }
  function draw(quick){
   if(!live())return;
   if(dirty||draft&&!quick)project(quick);
   const {width:W,height:H}=size();
   const dpr=draft ? .375 : 1;
   const width=Math.round(W*dpr),height=Math.round(H*dpr);
   if(image.width!==width||image.height!==height){
    image.width=width;image.height=height;
    pane.style.setProperty('--photoRatio',String(W/H))
   }
   composite(out,print,printRoll);
   less.disabled=zoom<=1;more.disabled=zoom>=4;
   const value=Math.round(zoom*100)+'%';
   if(value!==pct.textContent)pct.textContent=value;
  }
  function request(){
   if(raf===null)raf=requestAnimationFrame(()=>{raf=null;draw(fingers.size>0)})
  }
  // The PNG and gallery always sample the same full-size canvas used for
  // display, even if Save was pressed between pointerup and the next frame.
  function full(){
   if(raf!==null){cancelAnimationFrame(raf);raf=null}
   draw(false);return image
  }
  function turn(dx,dy){
   angle+=dx;pitch+=dy;dirty=true;request()
  }
  function orbit(dx,dy,sx,sy){
   const c=Math.cos(roll),s=Math.sin(roll);
   turn((dx*c+dy*s)*sx,(dx*s-dy*c)*sy)
  }
  function translate(dx,dy){
   const limit=(zoom-1)/2;
   panX=clamp(panX+dx,-limit,limit);panY=clamp(panY+dy,-limit,limit);
   request()
  }
  function zoomTo(value,x=0,y=0){
   const next=clamp(value,1,4),ratio=next/zoom;zoom=next;
   translate((1-ratio)*(x-panX),(1-ratio)*(y-panY))
  }
  function reset(front=false){
   angle=front?0:initial.turn;pitch=front?0:initial.pitch;roll=front?0:initial.roll;
   dirty=true;zoomTo(1)
  }
  less.onclick=()=>zoomTo(zoom/1.2);more.onclick=()=>zoomTo(zoom*1.2);
  pct.onclick=()=>zoomTo(1);
  control('printFront').onclick=()=>reset(true);
  control('printFlip').onclick=()=>turn(Math.PI,0);
  control('printReset').onclick=()=>reset();
  pane.ondblclick=()=>reset();
  pane.oncontextmenu=pane.onauxclick=e=>e.preventDefault();
  pane.onkeydown=e=>{
   const step=Math.PI/36;
   if(e.key==='+'||e.key==='=')more.click();
   else if(e.key==='-')less.click();
   else if(e.key==='0')reset();
   else if(e.key.toLowerCase()==='f')turn(Math.PI,0);
   else{
    const pair={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(!pair)return;
    if(e.shiftKey)translate(pair[0]*.05,pair[1]*.05);else orbit(...pair,step,step)
   }
   e.preventDefault()
  };
  pane.addEventListener('wheel',e=>{
   if(!e.deltaY)return;
   e.preventDefault();
   const box=image.getBoundingClientRect();
   const z=e.deltaY*(e.deltaMode?26:e.ctrlKey?5:1);
   zoomTo(zoom*Math.exp(-clamp(z,-180,180)*.0017),(e.clientX-box.left)/box.width-.5,(e.clientY-box.top)/box.height-.5)
  },{passive:false});
  pane.onpointerdown=e=>{
   if(e.button>2||fingers.size>=2)return;
   e.preventDefault();pane.focus({preventScroll:true});
   pane.setPointerCapture(e.pointerId);
   fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,pan:e.button===1||e.shiftKey});
   pane.classList.add('dragging')
  };
  pane.onpointermove=e=>{
   const prev=fingers.get(e.pointerId);if(!prev)return;
   const dx=e.clientX-prev.x,dy=e.clientY-prev.y;
   if(!(dx||dy))return;
   const r=image.getBoundingClientRect();
   if(fingers.size===2){
    const other=[...fingers.values()].find(p=>p!==prev);
    const ratio=Math.hypot(e.clientX-other.x,e.clientY-other.y)/Math.max(1,Math.hypot(prev.x-other.x,prev.y-other.y));
    zoomTo(zoom*ratio,((prev.x+other.x)/2-r.left)/r.width-.5,((prev.y+other.y)/2-r.top)/r.height-.5);
    translate(dx/2/r.width,dy/2/r.height)
   }else if(prev.pan)translate(dx/r.width,dy/r.height);
   else orbit(dx,dy,3.5/Math.max(240,pane.clientWidth),2.7/Math.max(240,pane.clientHeight));
   prev.x=e.clientX;prev.y=e.clientY
  };
  pane.onpointerup=pane.onpointercancel=pane.onlostpointercapture=e=>{
   if(fingers.delete(e.pointerId)&&!fingers.size){
    pane.classList.remove('dragging');request()
   }
  };
  for(const [key,label] of finishes){
   const button=document.createElement('button');
   button.type='button';button.className='exhibitOption';button.dataset.finish=key;button.textContent=label;
   button.setAttribute('aria-pressed',String(key==='plain'));
   button.onclick=()=>{
    if(button.getAttribute('aria-pressed')==='true')return;
    mat=key==='plain'?null:housing(camera,key);
    dirty=true;
    image.setAttribute('aria-label',key==='plain'?'완성 작품':label+'에 담은 완성 작품');
    for(const option of bar.children)option.setAttribute('aria-pressed',String(option===button));
    request()
   };
   bar.appendChild(button)
  }
  const cleanup=()=>{
   if(closed)return;
   closed=true;
   if(raf!==null)cancelAnimationFrame(raf);
   for(const id of fingers.keys())if(pane.hasPointerCapture(id))pane.releasePointerCapture(id);
   fingers.clear();mat=print=null;image.width=image.height=1;
   modal.removeEventListener('close',onClose);
   if(dispose===cleanup)dispose=null;
   // Refill any mesh buffers shared with the workbench at its original pose.
   S.request()
  };
  const onClose=()=>{if(!pane.isConnected||!modal.open)cleanup()};
  dispose=cleanup;modal.addEventListener('close',onClose);
  request();
  return {canvas:full,thumb:()=>previewPic(full()),size,animateFrame}
 }
 return Object.freeze({setup})
})();
