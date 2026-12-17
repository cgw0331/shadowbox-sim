'use strict';
// A presentation frame belongs to the finished print, never to the editable layers.
const Exhibit=(()=>{
 const finishes=[['plain','기본'],['ivory','아이보리 액자'],['walnut','월넛 액자']];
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
 function mount(c,art,w,h,r){
  // A second, enlarged impression of the original scenery on matte paper.
  const iw=art.naturalWidth||art.width,ih=art.naturalHeight||art.height;
  const zoom=Math.max(w/iw,h/ih)*1.025;
  c.fillStyle='#eee6d3';c.fillRect(0,0,w,h);
  c.globalAlpha=.54;c.drawImage(art,(w-iw*zoom)/2,(h-ih*zoom)/2,iw*zoom,ih*zoom);c.globalAlpha=1;
  c.fillStyle=gradient(c,0,0,w,h,[[0,'#fffcdf31'],[.48,'#fff2e519'],[1,'#4b301914']]);c.fillRect(0,0,w,h);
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
 // The frame is a photo mount. Its rails stay still while the assembly
 // turns and the projected bounds change, even when the card is edge-on.
 function frame(art,w,h,walnut){
  const unit=Math.min(w,h);
  const R=Math.round(unit*.061),margin=Math.round(unit*.075);
  const W=w+2*(margin+R),H=h+2*(margin+R);
  // The rear of the frame projects upward and to the right of its front.
  const dx=Math.round(R*.59),dy=Math.round(R*.3),pad=Math.round(R*.57);
  const C=surface(W+dx+2*pad,H+dy+2*pad),c=C.getContext('2d');
  c.translate(pad,pad+dy);
  const color=(a,b)=>walnut?a:b;
  polygon(c,[[0,0],[dx,-dy],[W+dx,-dy],[W,0]],gradient(c,0,-dy,0,0,[
   [0,color('#6b4128','#eee7d8')],[.1,color('#bd8662','#fffdf3')],[1,color('#986443','#e9e2d1')]
  ]));
  polygon(c,[[W,0],[W+dx,-dy],[W+dx,H-dy],[W,H]],gradient(c,W,0,W+dx,0,[
   [0,color('#51321e','#9d9284')],[.18,color('#4f2f1f','#a99f93')],[1,color('#391e11','#8c8276')]
  ]));
  c.fillStyle=color('#402414','#9b9285');c.fillRect(0,0,W,H);
  c.save();c.beginPath();c.rect(R,R,W-2*R,H-2*R);c.clip();
  // Visible walls of the recess. The sloping joint meets the lower-left miter.
  const x=R+dx,y=H-R-dy;
  polygon(c,[[R,R],[x,R],[x,y],[R,H-R]],gradient(c,R,0,x,0,[
   [0,color('#4a2714','#999182')],[.16,color('#5c3722','#aca498')],[.8,color('#472416','#827a6f')],[1,color('#2a160b','#665c50')]
  ]));
  polygon(c,[[R,H-R],[x,y],[W-R,y],[W-R,H-R]],gradient(c,0,y,0,H-R,[
   [0,color('#69422b','#b5ab96')],[.18,color('#976542','#e0d8c8')],[1,color('#c88b5d','#fffcf2')]
  ]));
  const innerW=W-R-x,innerH=y-R;
  c.translate(x,R);c.beginPath();c.rect(0,0,innerW,innerH);c.clip();
  mount(c,art,innerW,innerH,R);
  c.restore();
  rails(c,W,H,R,walnut);
  return {canvas:C,x:Math.round(pad+x+(innerW-w)/2),y:Math.round(pad+dy+R+(innerH-h)/2)}
 }
 English.add({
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
  bar.className='exhibitOptions';bar.setAttribute('role','group');bar.setAttribute('aria-label','작품 액자');
  options.innerHTML='<label class="finishCaption" for="workTitle">작품 이름</label>';
  options.appendChild(title);
  title.insertAdjacentHTML('afterend','<div class="finishCaption">작품 액자</div>');
  options.append(bar,actions);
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
  const w=S.w>S.h?2048:1536,h=S.w>S.h?1536:2048;
  const initial=S.yaw+(S.back?Math.PI:0),tilt=S.pitch;
  let angle=initial,pitch=tilt,zoom=1,panX=0,panY=0;
  let mat=null,print=null,dirty=true,draft=false,raf=null,closed=false;
  const fingers=new Map();
  const live=()=>!closed&&pane.isConnected&&modal.open;
  const control=id=>viewer.querySelector('#'+id);
  const less=control('printLess'),more=control('printMore'),pct=control('printPercent');
  function pose(turn,quick){
   // A continuous global turn folds into one of two local paper faces.
   const half=Math.floor((turn+Math.PI/2)/Math.PI);
   camera.back=!!(half&1);
   camera.yaw=clamp(turn-half*Math.PI,-Math.PI/2+.0008,Math.PI/2-.0008);
   camera.pitch=pitch;camera.turning=quick?{preview:true}:null;
  }
  function project(quick){
   pose(angle,quick);
   const dpr=quick ? .375 : 1;
   if(!print||print.width!==w*dpr)print=surface(w*dpr,h*dpr);
   const ctx=print.getContext('2d');
   ctx.resetTransform();ctx.clearRect(0,0,print.width,print.height);
   camera.paint(ctx,w,h,dpr,performance.now(),true);
   draft=quick;dirty=false
  }
  function size(){
   return {width:mat?.canvas.width||w,height:mat?.canvas.height||h}
  }
  function composite(ctx,model){
   const {width:W,height:H}=size(),{width,height}=ctx.canvas;
   ctx.resetTransform();ctx.clearRect(0,0,width,height);
   ctx.setTransform(width/W*zoom,0,0,height/H*zoom,width*((1-zoom)/2+panX),height*((1-zoom)/2+panY));
   if(mat)ctx.drawImage(mat.canvas,0,0);
   ctx.drawImage(model,mat?.x||0,mat?.y||0,w,h);
   ctx.resetTransform()
  }
  function animateFrame(progress,width,height){
   if(!live())throw new DOMException('Closed','AbortError');
   // Render a separate, bounded buffer. Do not overwrite the still preview
   // or capture editor controls. GIF and PNG use the same lens and crop.
   const {width:W,height:H}=size();
   const dpr=Math.min(1,Math.ceil(Math.max(width/W,height/H)*zoom*16)/16);
   const raw=surface(w*dpr,h*dpr),result=surface(width,height);
   pose(angle+progress*TAU,true);
   camera.turning.exporting=true;
   camera.paint(raw.getContext('2d'),w,h,dpr,performance.now(),true);
   composite(result.getContext('2d'),raw);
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
   composite(out,print);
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
   angle+=dx;pitch=clamp(pitch+dy,-1.34,1.34);dirty=true;request()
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
   angle=front?0:initial;pitch=front?0:tilt;dirty=true;zoomTo(1)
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
    if(e.shiftKey)translate(pair[0]*.05,pair[1]*.05);else turn(pair[0]*step,-pair[1]*step)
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
   else turn(dx*3.5/Math.max(240,pane.clientWidth),-dy*2.7/Math.max(240,pane.clientHeight));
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
    mat=key==='plain'?null:frame(S.art||S.base.tex,w,h,key==='walnut');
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
