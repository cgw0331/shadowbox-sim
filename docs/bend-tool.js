'use strict';
toolArt.bend=`<svg viewBox="0 0 56 56" width="56" height="56" fill="none" stroke="#473c39" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
 <path d="M4 37 16 24C30 24 27 9 41 16L52 27 42 44 9 46Z" fill="#92d6c9"/>
 <path d="M5 40C18 40 17 24 30 24s9 15 21 13v5C36 46 41 30 30 30S20 47 5 46Z" fill="#359887"/>
 <path d="M4 34C17 35 17 19 29 19s11 15 23 13v6C37 42 41 25 29 25S21 43 4 40Z" fill="#fff0ce"/>
 <path d="M7 36C19 35 18 21 29 21" stroke="#fffef3" stroke-width="2"/>
 <path d="M24 15V9h-4l8-7 8 7h-4v6Z" fill="#ffae51"/>
 <path d="M9 50h5m5 0h6m6 0h6m5 0h5" stroke="#8f7356" stroke-dasharray="2.5 3"/>
</svg>`;
// A point is stored in printed-paper coordinates. Its signed height and
// footprint are independent of camera pose, zoom and adhesive spacing.
const BendTool=(()=>{
 const active=()=>tool==='bend', pins=l=>l?.ops?.filter(o=>o.mode==='bend')||[];
 const selectedPin=new WeakMap(),presets=new WeakMap();
 let moving=false,show=true,member=null,sliderLayer=null;
 const adjusting=()=>active()&&(gesture?.type==='bend'?gesture.l:sliderLayer);
 const mm=n=>(n/15).toFixed(1)+' mm';
 const signed=n=>(n>0?'+':'')+mm(n);
 const round=(n,min,max)=>clamp(Math.round(n/1.5)*1.5,min,max);
 const valid=l=>l&&l.id!=='base'&&(!l.hidden||l===S.solo);
 function target(){
  if(S.back)return Reverse.target();
  const l=cur();
  return !S.solo&&member&&!member.hidden&&l?.attached?.includes(member)?member:l
 }
 function selectLayer(){member=null;S.bendHover=null;moving=false;show=true}
 function enter(){
  selectLayer();
  if(S.back&&!S.rearTarget&&valid(cur()))S.rearTarget=cur().id
 }
 function chosen(l){
  const op=selectedPin.get(l);
  return op&&l?.ops?.includes(op)?op:pins(l).at(-1)
 }
 function settings(l){
  if(!valid(l))return {radius:90,height:18};
  if(!presets.has(l)){
   const m=S.sprite(l),radius=round(Math.min(m.w,m.h)*.32,12,165);
   presets.set(l,{radius,height:round(.2*radius,6,24)})
  }
  return presets.get(l)
 }
 function hint(){
  if(!show)return '점 표시를 켜면 다시 조절할 수 있어요';
  if(moving)return '옮길 점을 끌어서 원하는 위치에 놓으세요';
  return '눌러서 볼록하게 · 위아래로 끌어 높이 조절'
 }
 const toggle=(id,text,on,svg,title=text)=>'<button id="'+id+'" title="'+title+'" aria-label="'+title+'" aria-pressed="'+on+'" class="'+(on?'active':'')+'">'+svg+text+'</button>';
 function toolbar(){
  const side=Math.abs(S.yaw)>.65||Math.abs(S.pitch)>.65;
  return toggle('bendLift','높이 조절',!moving&&show,'<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v16M6 6l4-4 4 4M6 14l4 4 4-4"/></svg>')+
    toggle('bendMove','점 이동',moving&&show,icon('center'))+
    '<button id="bendSide">'+icon('turn')+'<span>'+(side?'정면 보기':'옆에서 보기')+'</span></button>'+
    toggle('bendShow','',!show,icon(show?'eye':'hidden'),show?'점 숨기기':'점 표시')+
    '<button id="tune" aria-label="구부리기 설정">'+icon('tune')+'</button>'
 }
 function bind(){
  function set(next,visible=true){
   if(gesture)return;
   moving=next;show=visible;clearHover();renderContext();sound()
  }
  action('bendLift',()=>set(false));action('bendMove',()=>set(true));
  action('bendShow',()=>set(moving,!show));
  action('bendSide',()=>{
   if(gesture)return;
   stopOrbit();clearHover();S.targetSpread=S.explode=0;
   if(Math.abs(S.yaw)>.65||Math.abs(S.pitch)>.65)flatPose();
   else{S.yaw=-1.05;S.pitch=-.17}
   main.classList.remove('panel');render();sound()
  })
 }
 function profile(op){
  // A cross-section through this individual adjustment, before stacking.
  const width=17+83*Math.sqrt(op.radius/510),amplitude=19*Math.tanh(op.height/33);
  let line='M 6 24';
  for(let i=-20;i<=20;i++){
   const t=i/20;
   line+=' L '+(110+width*t).toFixed(2)+' '+(24-amplitude*(1-t*t)**2).toFixed(2)
  }
  const color=op.height<0?'#327a89':'#cb6928';
  return '<svg viewBox="0 0 220 48" role="img" aria-label="선택한 점의 단면 '+signed(op.height)+'">'+
   '<path d="M6 24H214" stroke="#8eaa9f" stroke-dasharray="3 4"/>'+
   '<path d="'+line+' L214 24" stroke="#286854" stroke-width="3" stroke-linecap="round" fill="'+color+'" fill-opacity=".15"/>'+
   '<circle cx="110" cy="'+(24-amplitude)+'" r="4.5" fill="'+color+'" stroke="#fffdf5" stroke-width="1.6"/></svg>'
 }
 function slider(id,title,min,max){
  return '<label class="propSlider">'+title+'<input id="bend_'+id+'" aria-label="구부리기 '+title+'" type="range" min="'+min+'" max="'+max+'" step="0.1"><output id="bendOut_'+id+'"></output></label>'
 }
 function readout(op){
  const graph=byId('bendProfile');if(!graph)return;
  graph.innerHTML=profile(op);
  for(const k of ['height','radius']){
   const el=byId('bend_'+k);if(!el)continue;
   const text=k==='height'?signed(op[k]):mm(op[k]);
   el.value=(op[k]/15).toFixed(1);
   el.style.setProperty('--val',100*(el.value-el.min)/(el.max-el.min)+'%');
   el.setAttribute('aria-valuetext',text);
   byId('bendOut_'+k).textContent=text
  }
 }
 function touch(l){l.rev=makeid();S.focusUntil=0;S.request()}
 function remove(all=false){
  const l=target(),op=chosen(l);
  if(gesture||!valid(l)||(!all&&!op))return;
  edit(()=>{
   l.ops=l.ops.filter(o=>all?!['curl','bend'].includes(o.mode):o!==op);
   selectedPin.delete(l);clearHover();touch(l)
  });sound()
 }
 function panel(box){
  sliderLayer=null;
  const l=target(),editable=valid(l),op=editable&&chosen(l);
  const points=pins(l),hasAny=editable&&(op||l.ops?.some(o=>o.mode==='curl'));
  const text=!editable?(S.back?'위 목록에서 조각을 골라 주세요.':'레이어나 선반에서 조각을 고르거나 작업대 위의 조각을 눌러 보세요.'):
    op?'점을 끌어 높이를, 원의 손잡이를 끌어 범위를 바꿔요.':'원하는 곳을 누르세요. 위로 끌면 솟고 아래로 끌면 들어가요.';
  box.innerHTML=(S.back?Reverse.prefix():'')+
   '<div class="bendTitle"><b>구부리기</b><span id="bendName"></span></div>'+
   (editable?'<div id="bendProfile"></div>'+slider('height','높이',-5,5)+slider('radius','반경',.3,34)+
    '<div class="layerActions bendActions"><button id="bendDelete" '+(!op?'disabled':'')+' title="선택한 점만 삭제 (Delete)">'+icon('trash')+'점 삭제</button><button id="bendReset" '+(!hasAny?'disabled':'')+' title="이 조각의 구부리기만 모두 제거">'+icon('undo')+'조각 펴기</button></div>':'')+
   '<p id="bendHelp">'+text+'</p>'+(S.back?Reverse.controls():'');
  if(S.back)Reverse.bindPanel();
  const name=byId('bendName');
  name.textContent=editable?l.name+(op?' · '+(points.indexOf(op)+1)+'/'+points.length:' · 새 점'):'조각 선택';
  name.title=name.textContent;
  if(!editable)return;
  const v=op||settings(l);
  readout(v);
  for(const k of ['height','radius']){
   const el=byId('bend_'+k);
   let prior=null;
   el.oninput=()=>{
    if(gesture)return;
    if(op&&!prior){prior=snapState();sliderLayer=l}
    v[k]=Math.round(+el.value*10)*1.5;
    if(k==='radius')settings(l).radius=v.radius;
    if(op)touch(l);
    readout(v);S.request()
   };
   el.onchange=()=>{
    if(!prior)return;
    const b=prior;prior=null;sliderLayer=null;commit(b);sound()
   }
  }
  action('bendDelete',()=>remove());action('bendReset',()=>remove(true))
 }
 // Keep the grips on the actual surface, including a raised or dented
 // print. Use the inverse projection only for initial contact and moving.
 function projection(l){
  const p=S.ports.get(l.id),m=(S.back?S.rearSprites:S.sprites).get(l.id);
  if(!p||!m||Math.abs(p.a)<.001||!p.d)return null;
  const screen=([x,y])=>{
   const [u,v]=S.project(m,m.x+x,m.y+y);
   return [p.a*u+p.c*v+p.e,p.d*v+p.f]
  };
  return {m,p,screen}
 }
 function circle(proj,op){
  const [x,y]=op.points[0],c=proj.screen([x,y]);
  const line=[];
  let grip,score=-Infinity;
  for(let i=0;i<48;i++){
   const a=i*Math.PI/24,dx=Math.cos(a),dy=Math.sin(a);
   const u=proj.screen([x+dx*op.radius,y+dy*op.radius]);line.push(u);
   // Prefer the right edge. At a steep tilt the lower edge is easier to grab.
   if(i%12)continue;
   const [tx,ty]=[proj.p.a*dx+proj.p.c*dy,proj.p.d*dy];
   const len=Math.hypot(tx,ty),rank=len+.45*tx+.15*ty;
   if(rank<=score)continue;
   score=rank;
   const near=Math.hypot(u[0]-c[0],u[1]-c[1])<22;
   grip={x:near?c[0]+tx/len*23:u[0],y:near?c[1]+ty/len*23:u[1],tx,ty}
  }
  return {line,grip,c}
 }
 function handle(l,x,y){
  const op=chosen(l),proj=op&&projection(l);if(!proj)return;
  let best=13,result;
  for(const point of pins(l).reverse()){
   const [a,b]=proj.screen(point.points[0]),d=Math.hypot(x-a,y-b);
   if(d<best){result={op:point};best=d}
  }
  if(result||moving)return result;
  const {grip}=circle(proj,op);
  if(Math.hypot(grip.x-x,grip.y-y)<11)return {op,grip}
 }
 function locate(x,y,hit,shift){
  const current=target(),canEdit=valid(current)&&S.ports.has(current.id);
  const marker=canEdit&&handle(current,x,y);
  if(marker)return {l:current,...marker,kind:marker.grip?'radius':moving||shift?'move':'height'};
  if(moving||shift)return null;
  // A deliberately selected sheet stays editable through overlapping
  // decorations. Outside its silhouette the visible sheet can be picked.
  for(const l of new Set([current,hit])){
   if(!valid(l)||!S.ports.has(l.id))continue;
   const point=S.pixel(x,y,l);
   if(Pieces.pick(S.sprite(l).tex,...point))return {l,kind:'height',point}
  }
  return null
 }
 function hover(x,y,hit,shift){
  const found=show&&Math.abs(Math.cos(S.yaw)*Math.cos(S.pitch))>.045&&locate(x,y,hit,shift);
  canvas.style.cursor=!show?'default':!found?'default':found.kind==='radius'?'nwse-resize':found.kind==='move'?'move':found.op?'ns-resize':'crosshair';
  S.bendHover=found?.point?{l:found.l,point:found.point}:null;
  S.request()
 }
 function begin(g,x,y,hit,shift){
  if(!show){gesture=null;show=true;renderContext();S.request();return}
  if(Math.abs(Math.cos(S.yaw)*Math.cos(S.pitch))<.045){
   gesture=null;toast('면이 보이게 조금만 돌려 주세요.');return
  }
  const picked=locate(x,y,hit,shift);
  if(!picked){
   gesture=null;toast(moving||shift?'옮길 점을 잡고 끌어 주세요.':'구부릴 조각 위를 눌러 주세요.');return
  }
  const {l,kind,grip,point}=picked;
  const proj=projection(l);if(!proj){gesture=null;return}
  const before=snapState(),owner=Assembly.owner(l),switched=target()!==l;
  if(S.solo)S.joint=l.id;else{selected=owner.id;member=l===owner?null:l}
  if(S.back)S.rearTarget=l.id;
  const op=picked.op||{mode:'bend',points:[point],...settings(l)};
  selectedPin.set(l,op);
  Object.assign(g,{type:'bend',l,op,kind,grip,before,fresh:!picked.op,proj,
   origin:op.points[0].slice(),radius:op.radius,height:op.height});
  S.anim=null;S.focusUntil=0;S.bendHover=null;S.brush=null;
  if(g.fresh){(l.ops||=[]).push(op);touch(l)}
  if(switched&&!S.back)renderLayers();
  renderProperties();S.request()
 }
 function extend(g,x,y){
  const {op,l,kind,grip,origin}=g,dx=x-g.x,dy=y-g.y;
  if(!g.moved&&Math.hypot(dx,dy)<3)return;
  g.moved=true;
  if(kind==='radius'){
   const delta=(dx*grip.tx+dy*grip.ty)/(grip.tx**2+grip.ty**2);
   const r=round(g.radius+delta,4.5,510);
   if(r===op.radius)return;
   op.radius=r
  }else if(kind==='move'){
   const {p,m}=g.proj;
   const v=dy/p.d,u=(dx-p.c*v)/p.a;
   const at=[origin[0]+u,origin[1]+v];
   if(!Pieces.pick(m.tex,...at))return;
   op.points[0]=at
  }else{
   // Drag distance sets absolute height on a new point. On an existing
   // point, add the change to its own height. A click uses the preset.
   const h=g.fresh&&Math.abs(dy)<3?g.height:round((g.fresh?0:g.height)-dy*.45,-75,75);
   if(op.height===h)return;
   op.height=h
  }
  touch(l);readout(op)
 }
 function end(g,x,y){
  extend(g,x,y);
  const {op,l,origin}=g;
  if(g.kind==='radius')settings(l).radius=op.radius;
  const changed=g.fresh||g.height!==op.height||g.radius!==op.radius||origin.some((v,k)=>v!==op.points[0][k]);
  clearHover();
  if(changed){commit(g.before);sound()}else render();
  if(!S.solo&&!S.back)reveal()
 }
 function overlay(c){
  if(!show||S.orbit||S.auto||S.turning||S.flipping||S.rawPaper)return;
  const l=target(),op=valid(l)&&chosen(l),proj=op&&projection(l);
  const preview=S.bendHover;
  if(!proj&&!preview)return;
  c.save();c.setTransform(S.dpr,0,0,S.dpr,0,0);
  c.lineJoin='round';c.lineCap='round';
  const dot=(x,y,r,color)=>{
   c.beginPath();c.arc(x,y,r,0,Math.PI*2);
   c.fillStyle=color;c.fill();c.strokeStyle='#fffdf4';c.lineWidth=1.7;c.stroke()
  };
  function outline({line},faint){
   c.beginPath();for(const a of line)c.lineTo(...a);c.closePath();
   c.lineWidth=faint?2.2:2.8;c.strokeStyle=faint?'#193a345e':'#153e38ad';c.stroke();
   c.setLineDash(faint?[2,5]:[5,4]);c.lineWidth=1.45;c.strokeStyle='#fffdf6';c.stroke();c.setLineDash([])
  }
  if(preview&&!gesture&&!moving){
   const q=projection(preview.l);
   if(q){
    const ph=circle(q,{points:[preview.point],radius:settings(preview.l).radius});
    outline(ph,true);dot(...ph.c,2,'#e57836')
   }
  }
  if(proj){
   const shape=circle(proj,op),{grip,c:[x,y]}=shape;
   if(!moving){
    outline(shape,false);
    dot(grip.x,grip.y,5.4,'#237766')
   }
   for(const pt of pins(l))if(pt!==op)dot(...proj.screen(pt.points[0]),4.3,pt.height<0?'#337c99':'#dd7733');
   const color=op.height<0?'#237897':'#e37732';
   c.shadowColor='#142b2970';c.shadowBlur=3;
   dot(x,y,7,color);c.shadowBlur=0;
   c.strokeStyle='#fffef7';c.lineWidth=1.6;
   c.beginPath();c.moveTo(x-2.8,y);c.lineTo(x+2.8,y);
   if(op.height>=0){c.moveTo(x,y-2.8);c.lineTo(x,y+2.8)}c.stroke();
   if(gesture?.type==='bend'&&gesture.kind!=='move'){
    const msg=gesture.kind==='radius'?(document.documentElement?.lang==='en'?'Radius ':'반경 ')+mm(op.radius):signed(op.height);
    c.font='bold 13px system-ui, sans-serif';c.textAlign='center';c.textBaseline='middle';
    const w=c.measureText(msg).width+20;
    c.fillStyle='#173e38ed';roundRect(c,x-w/2,y-43,w,24,10);c.fill();
    c.fillStyle='#fffdf4';c.fillText(msg,x,y-31)
   }
  }
  c.restore()
 }
 return {active,adjusting,selectLayer,enter,toolbar,bind,hint,panel,begin,extend,end,remove,hover,overlay}
})();
