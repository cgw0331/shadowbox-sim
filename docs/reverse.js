'use strict';
// All stroke coordinates stay in the front print's local paper space. The
// reverse side has its own projection, intersection surface and appearance.
const Reverse=(()=>{
 const designs=new Map(),pending=new Set(),backs=new WeakMap(),sheets=new WeakMap();
 let previous='cut';
 const list=()=>S.solo?Assembly.members(S.solo):Assembly.flatten(S.layers.filter(l=>!l.hidden)).filter(l=>!l.hidden);
 const target=()=>list().find(l=>l.id===S.rearTarget)||(S.solo?Assembly.pick():S.layers[0]);
 function sync(){
  if(S.back){
   const l=target();if(!l){S.back=false}else{
    if(S.solo||S.rearTarget)S.rearTarget=l.id;
    if(!['paint','bend','cross'].includes(tool))tool='press'
   }
  }
  main.classList.toggle('reverse',!!S.back);
  const el=byId('flipSide'),title=S.back?'앞면':'뒷면';
  el.querySelector('span').textContent=title;el.title=title+' 보기 (F)';
  el.setAttribute('aria-label',el.title);el.setAttribute('aria-pressed',String(!!S.back));
  el.classList.toggle('active',!!S.back);
  FrontPanel.sync();
  main.classList.toggle('reversePaint',!!S.back&&tool==='paint')
 }
 function leave(){
  S.back=false;S.rearTarget=null;S.rearTogether=false;S.rawPaper=null;S.brush=null;
  tool=S.solo&&['frame','border','cut'].includes(previous)?'press':previous
 }
 function allowed(){return !corners.length&&!ShelfTrim.pending()&&!ShelfTrim.picking()&&!Finder.progress()}
 // The renderer expects a visible face and two angles inside ±90°. Its
 // projection is Rz(roll) Ry(turn) Rx(pitch). Advancing through either
 // horizontal edge is equivalent to adding a half roll, reflecting turn
 // and subtracting a half pitch. Keep the inverse usable at exact profile.
 const half=Math.PI/2,limit=half-.0008;
 const localAngle=angle=>clamp(angle,-limit,limit);
 function halfRoll(angle){
  const r=angle>0?angle-Math.PI:angle+Math.PI;
  return Math.abs(r)<1e-10?0:r
 }
 function fold(turn,pitch,roll=0){
  const poles=Math.floor((pitch+half)/Math.PI);
  if(poles&1){turn=Math.PI-turn;roll=halfRoll(roll)}
  const edges=Math.floor((turn+half)/Math.PI);
  return {back:!!(edges&1),yaw:localAngle(turn-edges*Math.PI),
   pitch:localAngle(pitch-poles*Math.PI),roll}
 }
 // Choose the equivalent pose nearest upright for a new gesture. Its
 // vertical direction stays continuous after releasing on the far side.
 function unfold(camera){
  const turn=camera.yaw+(camera.back?Math.PI:0),pitch=camera.pitch,roll=camera.roll||0;
  return roll>=half||roll< -half?
   {turn:Math.PI-turn,pitch:pitch+Math.PI,roll:halfRoll(roll)}:{turn,pitch,roll}
 }
 // The flip button always travels sideways, including after a vertical flip.
 function pose(g,delta){
  const angle=g.a+delta;
  const edges=Math.floor((angle+half)/Math.PI);
  S.back=!!(g.initialBack^(edges&1));
  S.yaw=localAngle(angle-edges*Math.PI);
 }
 function begin(g){
  g.initialBack=!!S.back;g.startTool=tool;g.free=S.back||allowed();
  g.a=S.yaw;g.b=S.pitch;g.roll=S.roll||0;g.initialPan=S.pan.slice();
  g.origin=unfold(S);
  g.lastDX=g.lastDY=0;
  g.sx=3.5/Math.max(1,Math.min(S.cw,650));
  g.sy=3.2/Math.max(1,Math.min(S.ch,650));
  g.focus=S.back&&!S.rearTogether&&S.rearTarget?target():null;
  if(g.focus===S.solo&&!Assembly.editing())g.focus=null;
  S.turning=g;S.anim=null;S.pour=null;S.focusUntil=0;
  if(g.free&&!S.back){S.rearTogether=!!Assembly.editing()&&!S.single;S.rearTarget=S.solo?cur().id:null}
 }
 function rotate(g,dx,dy=0){
  if(S.turning!==g)begin(g);
  // Use the roll at pointer-down throughout. The folded roll can change
  // by π in a single sample and must never reverse the drag mid-turn.
  const {turn,pitch,roll}=g.origin,angle=g.free?roll:g.roll;
  const c=Math.cos(angle),s=Math.sin(angle),u=c*dx+s*dy,v=c*dy-s*dx;
  if(g.free){
   Object.assign(S,fold(turn+u*g.sx,pitch-v*g.sy,roll));
   // Pan also lives inside the roll transform. Keep its screen offset fixed.
   const sign=Math.cos(S.roll-g.roll)<0?-1:1;
   S.pan[0]=sign*g.initialPan[0];S.pan[1]=sign*g.initialPan[1];
   return
  }
  // A pending cut must stay on its original face. Use incremental input
  // here so reversing direction immediately leaves the stop.
  const a=S.yaw+(u-g.lastDX)*g.sx,b=S.pitch-(v-g.lastDY)*g.sy;
  S.yaw=clamp(a,Math.min(g.a,-1.48),Math.max(g.a,1.48));
  S.pitch=clamp(b,Math.min(g.b,-1.34),Math.max(g.b,1.34));
  if((a!==S.yaw||b!==S.pitch)&&!g.notified){
   g.notified=true;toast('진행 중인 재단을 마치면 뒷면까지 돌릴 수 있어요.')
  }
  g.lastDX=u;g.lastDY=v
 }
 function end(g){
  if(!g||S.turning!==g)return;
  S.turning=null;S.flipping=null;
  if(S.back!==g.initialBack){
   if(S.back){
    previous=g.startTool;
    tool=['paint','bend','cross'].includes(previous)?previous:'press';
    if(previous!=='press')modes.press='raise';
    if(g.focus)S.rearTarget=g.focus.id
   }else{
    leave();
    if(['paint','bend','cross'].includes(g.startTool))tool=g.startTool;
    // A selected paper was being inspected on its own. Keep the same
    // framing on return; the normal exit control goes back to the stack.
    if(g.focus&&g.focus!==S.solo&&g.focus.id!=='base'&&Assembly.owner(g.focus)===g.focus&&!Assembly.grouped(g.focus)){
     lastMode=tool;S.solo=g.focus;S.joint=g.focus.id;selected=g.focus.id;
     if(!['press','paint','trim','resin','bend','cross'].includes(tool))tool='press'
    }
   }
   clearHover();render()
  }else{
   if(!S.back){S.rearTarget=null;S.rearTogether=false}
   refreshView();S.request()
  }
 }
 function tick(now){
  const g=S.flipping;if(!g)return;
  const q=clamp((now-g.start)/g.duration,0,1);
  pose(g,g.travel*(.5-.5*Math.cos(q*Math.PI)));
  if(q>=1){S.yaw=g.a;S.back=!g.initialBack;end(g)}
 }
 function settle(){
  const g=S.flipping;if(g)tick(g.start+g.duration+1)
 }
 function set(on,focus=false){
  if(!current||gesture||!S.ready)return;
  if(S.flipping){settle();return}
  if(on===!!S.back)return;
  if(on&&!allowed()){toast('진행 중인 재단을 마치거나 취소한 뒤 뒤집어 주세요.');return}
  stopOrbit();clearHover();main.classList.remove('rackOpen','panel','largeRack');
  const g={type:'flip',start:performance.now(),duration:510};
  begin(g);
  if(on&&focus&&cur().id!=='base'&&!cur().hidden){
   g.focus=cur();S.rearTarget=g.focus.id;S.rearTogether=false
  }
  g.travel=(g.initialBack?-1:1)*Math.PI;
  S.flipping=g;sound();S.request();
  if(!window.requestAnimationFrame||matchMedia('(prefers-reduced-motion: reduce)').matches)settle()
 }
 const flip=()=>set(!S.back);
 function prewarm(){
  const card=S.base,style=S.backStyle;
  if(!card)return;
  let layers=[];
  const step=()=>{
   if(card!==S.base||S.backStyle!==style||S.turning||gesture)return;
   const l=layers.shift();if(!l)return;
   rear(S,S.sprite(l),Depth.bulk(l),false);
   if(layers.length)idle(step)
  };
  const idle=window.requestIdleCallback?.bind(window)||((fn)=>setTimeout(fn,72));
  idle(()=>{
   if(card!==S.base||S.backStyle!==style||S.turning)return;
   original(S);
   const accelerated=typeof LocalGPU!=='undefined'&&LocalGPU.enabled();
   layers=list().slice(0,accelerated?32:12);idle(step)
  })
 }
 function style(key){
  if(gesture||key===S.backStyle)return;
  edit(()=>{S.backStyle=key;S.flipArt=designs.get(key)||null;if(!['paper','default'].includes(key))S.customBack=key;ensure()});sound()
 }
 function ensure(){
  const id=S.backStyle;
  S.flipArt=designs.get(id)||null;
  if(!db||!id||id==='default'||id==='paper'||S.flipArt||pending.has(id))return;
  pending.add(id);
  file('back.'+id).then(s=>{if(!s)throw Error();return imageLoad(s)}).then(img=>{
   designs.set(id,img);if(S.backStyle===id){S.flipArt=img;S.request()}
  }).catch(()=>{if(S.backStyle===id){toast('저장한 뒷면을 읽지 못해 기본 무늬를 표시해요.');S.backStyle='default';S.customBack=null;render()}}).finally(()=>pending.delete(id))
 }
 async function loadImage(f){
  if(!f||gesture)return;
  const source=current,card=S.base;
  if(!/^image\/(png|jpeg|webp|avif|bmp)$/i.test(f.type)){toast('PNG, JPG, WebP, AVIF, BMP 이미지를 골라 주세요.');return}
  const url=URL.createObjectURL(f);
  try{
   const img=await imageLoad(url),w=card.w,h=card.h,art=surface(w,h),c=art.getContext('2d'),k=Math.max(w/img.width,h/img.height);
   c.fillStyle='#f6ead0';c.fillRect(0,0,w,h);
   c.imageSmoothingQuality='high';
   c.drawImage(img,(w-img.width*k)/2,(h-img.height*k)/2,img.width*k,img.height*k);
   const id=makeid();let saved=false;
   if(db)try{await file('back.'+id,art.toDataURL('image/png'));saved=true}catch{}
   if(source!==current||S.base!==card)return;
   designs.set(id,art);style(id);
   toast(saved?'뒷면을 카드 크기에 맞췄어요.':'이 뒷면은 현재 탭에서만 사용할 수 있어요.')
  }catch{toast('이미지를 읽을 수 없어요. 다른 그림을 골라 주세요.')}
  finally{URL.revokeObjectURL(url)}
 }
 function bind(){
  action('flipSide',flip);
  FrontPanel.init();
  byId('backFile').onchange=e=>{const f=e.target.files?.[0];e.target.value='';loadImage(f)}
 }
 function all(mode){
  const l=S.back?target():cur();
  if(!l||gesture||(!S.solo&&l.hidden))return;
  edit(()=>{
   // Replace raised strokes as a single undoable action. Keep the other
   // relief, cut and paint operations in their original order.
   if(mode==='raise')l.ops=(l.ops||[]).filter(op=>op.mode!=='raise');
   const extra=mode==='raise'?{soft:true}:mode==='edge'?{face:S.back?'back':'front'}:{};
   (l.ops||=[]).push({mode,...extra,instant:true,sculpt:true,all:true,force:mode==='unpress'?1:force,radius:sizes.press,points:[]});
   l.rev=makeid();S.focusUntil=0;clearHover()
  });
  sound();toast(mode==='unpress'?'이 종이의 엠보싱을 지웠어요.':mode==='edge'?'잘린 가장자리를 눌렀어요.':'테두리를 유지하고 안쪽을 고르게 올렸어요.')
 }
 function prefix(){
  if(!S.back)return '<button id="flipPiece" class="reverseAction">'+icon('turn')+'선택한 종이 뒤집기</button>';
  return '<label class="rearLabel" for="rearPick">'+(tool==='cross'?'끼울 조각':tool==='bend'?'구부릴 조각':tool==='paint'?'칠할 종이':'누를 종이')+'</label><select id="rearPick"></select>'+
    '<p class="rearHint">'+(tool==='bend'?'위로 끌면 앞면이 볼록해져요.':tool==='paint'?(modes.paint==='side'?'선택한 조각의 옆면을 따라 그려요. 앞뒷면의 그림은 그대로예요.':'지금 보이는 뒷면에만 색을 입혀요.'):{raise:'뒷면을 누르면 앞면이 볼록해져요.',edge:'잘린 가장자리의 흰 단면을 눌러요.',unpress:'문지른 곳의 엠보싱만 지워요.'}[modes.press])+'</p>'
 }
 function controls(){
  const l=S.back?target():cur(),disabled=l?.hidden&&!S.solo?'disabled':'';
  let html='';
  if(tool==='press'){
   const active=modes.press==='unpress';
   html+='<details id="pressErase"'+(active?' open':'')+'><summary>엠보싱 지우기 · Alt</summary>'+
    '<div class="layerActions pressureView"><button id="eraserPen" aria-pressed="'+active+'">지우개</button>'+
    '<button id="resetPress" title="이 종이의 엠보싱 모두 지우기" '+disabled+'>모두 지우기</button></div></details>'
  }

  if(!S.back)return html;
  const choice=(k,t)=>'<button data-back="'+k+'" aria-pressed="'+(S.backStyle===k)+'">'+t+'</button>';
  html+='<div class="rearOptions"><div class="propTitle">뒷면 무늬</div><div class="rearChoices">'+choice('default','별밤')+choice('paper','무지')+(S.customBack?choice('custom','내 그림').replace('aria-pressed="false"','aria-pressed="'+(S.customBack===S.backStyle)+'"'):'')+'</div>'+
   '<button id="uploadBack" class="reverseAction">'+icon('upload')+'뒷면 불러오기</button><button id="rearLight" aria-pressed="'+!!S.rearLight+'">앞면 비춰 보기<i class="switchMark"></i></button></div>';
  return html
 }
 let lastPress='raise';
 function toggleEraser(){
  if(gesture||tool!=='press')return;
  if(modes.press==='unpress')modes.press=lastPress;
  else{lastPress=modes.press;modes.press='unpress'}
  clearHover();renderProperties();renderContext();sound()
 }
 function bindPanel(){
  action('flipPiece',()=>set(true,true));
  action('dome',()=>all('raise'));action('resetPress',()=>all('unpress'));
  action('eraserPen',toggleEraser);
  const erase=byId('pressErase');
  if(erase)erase.ontoggle=()=>{
   if(erase.isConnected&&!erase.open&&modes.press==='unpress')toggleEraser()
  };
  if(!S.back)return;
  const pick=byId('rearPick');
  function option(v,text){const el=document.createElement('option');el.value=v;el.textContent=text;pick.appendChild(el)}
  if(!S.solo)option('',(tool==='bend'||tool==='cross')?'전체 카드 · 조각 선택':'전체 카드 · 배경 편집');else if(Assembly.editing())option('','조립한 모습');
  for(const [i,l] of list().entries())option(l.id,(i+1)+' · '+l.name);
  pick.value=S.rearTogether?'':S.rearTarget||'';
  pick.onchange=()=>{
   S.rearTogether=S.solo&&!pick.value;S.rearTarget=pick.value||null;const l=target();
   if(S.solo)S.joint=l.id;else if(S.rearTarget)selected=Assembly.owner(l).id;
   S.home();clearHover();S.targetSpread=S.explode=0;render()
  };
  byId('properties').querySelectorAll('[data-back]').forEach(el=>el.onclick=()=>style(el.dataset.back==='custom'?S.customBack:el.dataset.back));
  action('uploadBack',()=>byId('backFile').click());
  action('rearLight',()=>{S.rearLight=!S.rearLight;byId('rearLight').setAttribute('aria-pressed',String(S.rearLight));S.request()})
 }
 function hit(x,y){
  const l=target();if(!l||!S.ports.has(l.id))return null;
  const [u,v]=S.pixel(x,y,l),m=S.sprite(l);
  if(Pieces.pick(m.tex,u,v))return l;
  if(edgeTool()){
   const r=sizes.press;
   if(u>=-r&&v>=-r&&u<m.w+r&&v<m.h+r)return l
  }
  return null
 }
 function original(st){
  const key=st.backStyle==='paper'?'paper':'default';
  if(st.flipArt&&!['default','paper'].includes(st.backStyle))return st.flipArt;
  const card=st.base;
  if(!card[key+'Rear'])card[key+'Rear']=BackArt[key==='paper'?'paper':'make'](card.w,card.h);
  return card[key+'Rear']
 }
 function rear(st,m,t,guide){
  const art=original(st);
  let b=backs.get(m.tex);
  if(!b||b.art!==art||b.guide!==guide||b.x!==m.x||b.y!==m.y){
   const tex=surface(m.w,m.h),c=tex.getContext('2d');
   // Outside decorative rails have their own paper reverse. Keep a
   // custom back at the same registration as the front of the print.
   const d=art.width===st.w+2*st.b?st.b:0;
   if(m.x<0||m.y<0||m.x+m.w>st.w||m.y+m.h>st.h){
    c.fillStyle='#efe2c7';c.fillRect(0,0,m.w,m.h)
   }
   c.save();c.translate(st.w-m.x,-m.y);c.scale(-1,1);
   c.drawImage(art,d,d,st.w,st.h,0,0,st.w,st.h);c.restore();
   c.globalCompositeOperation='destination-in';c.drawImage(m.tex,0,0);
   if(guide){c.globalCompositeOperation='source-atop';c.globalAlpha=.67;c.drawImage(m.tex,0,0)}
   b={tex,art,guide,x:m.x,y:m.y};backs.set(m.tex,b)
  }
  let r=sheets.get(m);if(r&&r.paper===b.tex&&r.bulk===t&&r.version===m.field?.version)return r;
  r={x:m.x,y:m.y,w:m.w,h:m.h,paper:b.tex,tex:m.backOps?.length?Pieces.raster(b.tex,m.backOps):b.tex,bulk:t,version:m.field?.version};
  if(m.field){
   const f=m.field,top=new Float32Array(f.top.length);
   let min=0,max=0;
   for(let j=0;j<top.length;j++){
    // Roll the cut rim inward on both sides and keep the local paper thickness.
    const z=top[j]=-f.top[j]-t*(f.instant?.999:.99)*(f.press?.[j]||0);
    if(z<min)min=z;if(z>max)max=z
   }
   r.range=[min,max];r.field={...f,top}
  }
  sheets.set(m,r);return r
 }
 return {begin,end,tick,settle,prewarm,rear,customImage:(id=S.customBack)=>designs.get(id),registerBack:(id,img)=>designs.set(id,img),bind,leave,sync,flip,set,rotate,fold,unfold,ensure,prefix,controls,bindPanel,hit,target,all,loadImage}
})();
