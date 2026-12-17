'use strict';
// A presentation frame belongs to the finished print, never to the editable layers.
const Exhibit=(()=>{
 const finishes=[['plain','기본'],['ivory','아이보리 액자'],['walnut','월넛 액자']];
 // Studio.paint's finish camera projects straight verticals with this shear.
 const skew=Math.sin(-.28)*Math.tan(-.14);

 // Fit the frame around the opaque work. Ignore the transparent border and soft
 // floor shadow, but keep loose pieces, wide cards and unusual aspect ratios.
 function measure(print){
  const scale=480/Math.max(print.width,print.height);
  const small=surface(print.width*scale,print.height*scale),c=small.getContext('2d');
  c.drawImage(print,0,0,small.width,small.height);
  const {width:w,height:h}=small,pixels=c.getImageData(0,0,w,h).data;
  const dx=print.width/w,dy=print.height/h;
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(let i=3,y=0;y<h;y++)for(let x=0;x<w;x++,i+=4){
   if(pixels[i]<148)continue;
   const u=x*dx-y*dy*skew,v=y*dy;
   x0=Math.min(x0,u);x1=Math.max(x1,u+dx);y0=Math.min(y0,v);y1=Math.max(y1,v+dy)
  }
  if(x0>x1)return {x:0,y:0,w:print.width,h:print.height};
  return {x:x0,y:y0,w:x1-x0,h:y1-y0}
 }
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
 function frame(print,art,box,walnut){
  const unit=Math.max(520,Math.min(box.w,box.h));
  const R=Math.round(unit*.069),margin=Math.round(unit*.146);
  const W=Math.ceil(box.w)+2*(margin+R),H=Math.ceil(box.h)+2*(margin+R);
  // The rear of the frame projects upward and to the right of its front.
  const dx=Math.round(R*.59),dy=Math.round(R*.3),pad=Math.round(R*.57);
  const C=surface(W+H*skew+dx+2*pad,H+dy+2*pad),c=C.getContext('2d');
  c.setTransform(1,0,skew,1,pad,pad+dy);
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
  // Undo only the frame shear. The original print already has its projection,
  // rim highlights, paper relief and contact shadows from the studio.
  c.translate((innerW-box.w)/2-box.x,(innerH-box.h)/2-box.y);
  c.transform(1,0,-skew,1,0,0);
  c.shadowColor='#271b1394';c.shadowOffsetX=R*.20;c.shadowOffsetY=R*.30;c.shadowBlur=R*.49;
  c.drawImage(print,0,0);c.restore();
  rails(c,W,H,R,walnut);
  return C
 }
 function setup(preview,pic){
  const pane=document.querySelector('.finishPreview'),img=pane.querySelector('img');
  const bar=document.createElement('div');
  bar.className='exhibitOptions';bar.setAttribute('role','group');bar.setAttribute('aria-label','작품 액자');
  const art=S.art||S.base.tex;
  let current=preview,thumb=pic,box;
  for(const [key,label] of finishes){
   const button=document.createElement('button');
   button.type='button';button.className='exhibitOption';button.dataset.finish=key;button.textContent=label;
   button.setAttribute('aria-pressed',String(key==='plain'));
   button.onclick=()=>{
    if(button.getAttribute('aria-pressed')==='true')return;
    const plain=key==='plain';
    current=plain?preview:frame(preview,art,box??=measure(preview),key==='walnut');
    thumb=plain?pic:previewPic(current);
    img.src=thumb;img.alt=plain?'완성 작품':label+'에 담은 완성 작품';
    for(const option of bar.children)option.setAttribute('aria-pressed',String(option===button))
   };
   bar.appendChild(button)
  }
  pane.after(bar);
  return {canvas:()=>current,thumb:()=>thumb}
 }
 return Object.freeze({setup})
})();
