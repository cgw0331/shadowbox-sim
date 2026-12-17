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
 const active=()=>tool==='bend', pins=l=>l?.ops?.filter(o=>o.mode===(tuck?'tuck':'bend'))||[];
 const folds=new WeakMap();
 let tuck=false;
 const selectedPin=new WeakMap(),presets=new WeakMap();
 let moving=false,show=true,member=null,sliderLayer=null;
 const adjusting=()=>active()&&!tuck&&(gesture?.type==='bend'?gesture.l:sliderLayer);
 const mm=n=>(n/15).toFixed(1)+' mm';
 const signed=n=>(n>0?'+':'')+mm(n);
 const round=(n,min,max)=>clamp(Math.round(n/1.5)*1.5,min,max);
 const valid=l=>l&&l.id!=='base'&&(!l.hidden||l===S.solo);
 function target(){
  if(S.back)return Reverse.target();
  const l=cur();
  return !S.solo&&member&&!member.hidden&&l?.attached?.includes(member)?member:l
 }
 // Back-side editing normally isolates the selected sheet. A tuck needs
 // its neighbors in the same projection for picking and contact fitting.
 function keepStack(){
  if(!S.back||!tuck)return;
  if(!S.rearTarget&&valid(cur()))S.rearTarget=member&&!member.hidden&&cur().attached?.includes(member)?member.id:cur().id;
  S.rearTogether=true
 }
 function selectLayer(){member=null;S.bendHover=null;moving=false;show=true}
 function enter(){
  tuck=false;selectLayer();
  if(S.back&&!S.rearTarget&&valid(cur()))S.rearTarget=cur().id
 }
 function chosen(l){
  const op=selectedPin.get(l);
  return op&&op.mode===(tuck?'tuck':'bend')&&l?.ops?.includes(op)?op:pins(l).at(-1)
 }
 function settings(l){
  if(!valid(l))return {radius:90,height:18};
  if(tuck){
   if(!folds.has(l)){
    const m=S.sprite(l);
    folds.set(l,{radius:round(Math.min(m.w,m.h)*.16,7.5,90),height:.45})
   }
   return folds.get(l)
  }
  if(!presets.has(l)){
   const m=S.sprite(l),radius=round(Math.min(m.w,m.h)*.32,12,165);
   presets.set(l,{radius,height:round(.2*radius,6,24)})
  }
  return presets.get(l)
 }
 function hint(){
  if(!show)return '점 표시를 켜면 다시 조절할 수 있어요';
  if(tuck)return '윗조각에서 고정할 곳을 누르고 뒤로 넣을 끝까지 끌어 주세요';
  if(moving)return '옮길 점을 끌어서 원하는 위치에 놓으세요';
  return '눌러서 볼록하게 · 위아래로 끌어 높이 조절'
 }
 const toggle=(id,text,on,svg,title=text)=>'<button id="'+id+'" title="'+title+'" aria-label="'+title+'" aria-pressed="'+on+'" class="'+(on?'active':'')+'">'+svg+text+'</button>';
 function toolbar(){
  const side=Math.abs(S.yaw)>.65||Math.abs(S.pitch)>.65;
  return toggle('bendLift','높이 조절',!tuck&&!moving&&show,'<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v16M6 6l4-4 4 4M6 14l4 4 4-4"/></svg>')+
    toggle('bendMove','점 이동',moving&&show,icon('center'))+
    toggle('bendTuck','뒤로 끼우기',tuck&&show,'<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4h3q4 0 4 4v3q0 5 5 5h3m-3-3 3 3-3 3M2 10h4m6 0h6"/></svg>')+
    '<button id="bendSide" aria-label="'+(side?'정면 보기':'옆에서 보기')+'">'+icon('turn')+'<span>'+(side?'정면 보기':'옆에서 보기')+'</span></button>'+
    toggle('bendShow','',!show,icon(show?'eye':'hidden'),show?'점 숨기기':'점 표시')+
    '<button id="tune" aria-label="구부리기 설정">'+icon('tune')+'</button>'
 }
 function bind(){
  function set(next,visible=true,fold=false){
   if(gesture)return;
   moving=next;show=visible;tuck=fold;keepStack();clearHover();renderProperties();renderContext();S.request();sound()
  }
  action('bendLift',()=>set(false));action('bendMove',()=>set(true));
  action('bendTuck',()=>set(false,true,true));
  action('bendShow',()=>set(moving,!show,tuck));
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
 function slider(id,title,min,max,step=.1){
  return '<label class="propSlider">'+title+'<input id="bend_'+id+'" aria-label="구부리기 '+title+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'"><output id="bendOut_'+id+'"></output></label>'
 }
 function readout(op){
  const graph=byId('bendProfile');if(!graph)return;
  if(!tuck)graph.innerHTML=profile(op);
  for(const k of ['height','radius']){
   const el=byId('bend_'+k);if(!el)continue;
   const value=(op[k]/15*(tuck&&k==='radius'?2:1)).toFixed(tuck&&k==='height'?2:1);
   const text=tuck?value+' mm':k==='height'?signed(op[k]):mm(op[k]);
   el.value=value;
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
   l.ops=(l.ops||[]).filter(o=>all?!['curl','bend','tuck'].includes(o.mode):o!==op);
   selectedPin.delete(l);clearHover();touch(l)
  });sound()
 }
 function panel(box){
  keepStack();sliderLayer=null;
  const l=target(),editable=valid(l),op=editable&&chosen(l);
  const points=pins(l),hasAny=editable&&l.ops?.some(o=>['curl','bend','tuck'].includes(o.mode));
  const text=!editable?(S.back?'위 목록에서 조각을 골라 주세요.':'레이어나 선반에서 조각을 고르거나 작업대 위의 조각을 눌러 보세요.'):
    tuck?'주황색 점은 고정하고 파란색 끝만 아래 조각 뒤로 넣어요. 두 점을 끌어 위치를 바꾸세요.':
    op?'점을 끌어 높이를, 원의 손잡이를 끌어 범위를 바꿔요.':'원하는 곳을 누르세요. 위로 끌면 솟고 아래로 끌면 들어가요.';
  box.innerHTML=(S.back?Reverse.prefix():'')+
   '<div class="bendTitle"><b>'+(tuck?'뒤로 끼우기':'구부리기')+'</b><span id="bendName"></span></div>'+
   (editable?(tuck?
    '<div id="bendProfile" class="tuckGuide"><span id="tuckStatus"></span></div>'+slider('radius','폭',.6,68,.2)+slider('height','깊이',0,5,.01):
    '<div id="bendProfile"></div>'+slider('height','높이',-5,5)+slider('radius','반경',.3,34))+
    '<div class="layerActions bendActions"><button id="bendDelete" '+(!op?'disabled':'')+' title="'+(tuck?'선택한 끼우기 삭제 (Delete)':'선택한 점만 삭제 (Delete)')+'">'+icon('trash')+(tuck?'끼우기 삭제':'점 삭제')+'</button><button id="bendReset" '+(!hasAny?'disabled':'')+' title="이 조각의 구부리기만 모두 제거">'+icon('undo')+'조각 펴기</button></div>':'')+
   '<p id="bendHelp">'+text+'</p>'+(S.back?Reverse.controls():'');
  if(S.back){
   Reverse.bindPanel();
   if(tuck){
    box.querySelector('.rearHint')?.remove();
    byId('rearPick').value=S.rearTarget||''
   }
  }
  const name=byId('bendName');
  name.textContent=editable?l.name+(op?' · '+(points.indexOf(op)+1)+'/'+points.length:' · 새 점'):'조각 선택';
  name.title=name.textContent;
  if(!editable)return;
  if(tuck)showSupport(l,op?.points);
  const v=op||settings(l);
  readout(v);
  for(const k of ['height','radius']){
   const el=byId('bend_'+k);
   let prior=null;
   el.oninput=()=>{
    if(gesture)return;
    if(op&&!prior){prior=snapState();sliderLayer=l}
    v[k]=tuck?Math.round(+el.value*100)*(k==='radius' ? .075 : .15):Math.round(+el.value*10)*1.5;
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
  const p=S.ports.get(l.id),m=(S.back?S.rearSprites:S.viewSprites||S.sprites).get(l.id);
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
 // A hit on the same image coordinate on a lower piece is a useful
 // placement cue. Use its real alpha so holes in frames stay empty.
 function supportAt(l,points){
  const index=S.ports.get(l.id)?.index,m=S.sprite(l);
  const underneath=Assembly.all().filter(p=>p.id!=='base'&&S.ports.get(p.id)?.index<index);
  if(!points)return {available:underneath.length>0};
  const [a,b]=points,ox=m.x+l.x,oy=m.y+l.y;
  // The paper may extend beyond its support. Test the approach as well
  // as the tip itself, starting at the free end.
  underneath.sort((a,b)=>S.ports.get(b.id).index-S.ports.get(a.id).index);
  for(let k=0;k<=6;k++){
   const x=ox+b[0]+(a[0]-b[0])*k/12,y=oy+b[1]+(a[1]-b[1])*k/12;
   for(const p of underneath){
    const n=S.sprite(p);
    if(Pieces.pick(n.tex,x-n.x-p.x,y-n.y-p.y))return {available:true,paper:p}
   }
  }
  return {available:underneath.length>0}
 }
 function contact(label,found){
  const el=byId('tuckStatus');if(!el)return;
  if(el.textContent!==English.ui(label)){el.textContent=label;el.title=label}
  el.classList.toggle('contact',!!found)
 }
 function showSupport(l,points){
  const {available,paper}=supportAt(l,points);
  contact(paper?'대상 · '+paper.name:!available?'먼저 조각 두 장을 겹쳐 주세요.':points?'끝을 아래 조각과 겹치게 옮겨 보세요.':'고정점에서 끼울 끝까지 끌어 주세요.',paper)
 }
 function handle(l,x,y){
  const op=chosen(l),proj=op&&projection(l);if(!proj)return;
  let best=13,result;
  for(const point of pins(l).reverse()){
   for(let endpoint=0;endpoint<point.points.length;endpoint++){
    const [a,b]=proj.screen(point.points[endpoint]),d=Math.hypot(x-a,y-b);
    if(d<best){result={op:point,endpoint};best=d}
   }
  }
  if(tuck||result||moving)return result;
  const {grip}=circle(proj,op);
  if(Math.hypot(grip.x-x,grip.y-y)<11)return {op,grip}
 }
 function locate(x,y,hit,shift){
  const current=target(),canEdit=valid(current)&&S.ports.has(current.id);
  const marker=canEdit&&handle(current,x,y);
  if(marker)return {l:current,...marker,kind:tuck?'tuck':marker.grip?'radius':moving||shift?'move':'height'};
  if(moving||shift)return null;
  // A deliberately selected sheet stays editable through overlapping
  // decorations. Outside its silhouette the visible sheet can be picked.
  // A grouped card may have its root selected. Allow a click on a
  // visible child to select the editable layer above that root.
  const preferHit=tuck&&canEdit&&!supportAt(current).available;
  for(const l of new Set(preferHit?[hit,current]:[current,hit])){
   if(!valid(l)||!S.ports.has(l.id))continue;
   const point=S.pixel(x,y,l);
   if(Pieces.pick(S.sprite(l).tex,...point))return {l,kind:tuck?'tuck':'height',point}
  }
  return null
 }
 function hover(x,y,hit,shift){
  const found=show&&Math.abs(Math.cos(S.yaw)*Math.cos(S.pitch))>.045&&locate(x,y,hit,shift);
  canvas.style.cursor=!show?'default':!found?'default':found.kind==='radius'?'nwse-resize':found.kind==='move'||tuck&&found.op?'move':found.op?'ns-resize':'crosshair';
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
  if(kind==='tuck'&&!picked.op&&!supportAt(l).available){
   gesture=null;toast('겹친 두 조각 중 위쪽 조각에서 시작하세요.');return
  }
  const before=snapState(),owner=Assembly.owner(l),switched=target()!==l;
  if(S.solo)S.joint=l.id;else{selected=owner.id;member=l===owner?null:l}
  if(S.back){S.rearTarget=l.id;keepStack()}
  if(kind==='tuck'){
   // Preview a drag on the stable mesh. Commit one operation on release
   // so an endpoint never chases its own changing projection.
   const op=picked.op,endpoint=picked.endpoint??1;
   const draft=op?{...op,points:op.points.map(a=>a.slice())}:
     {mode:'tuck',points:[point,point.slice()],...settings(l)};
   if(op)selectedPin.set(l,op);
   Object.assign(g,{type:'bend',l,op,kind,before,draft,endpoint,proj});
   S.anim=null;S.focusUntil=0;S.bendHover=null;S.brush=null;
   if(switched&&!S.back)renderLayers();
   renderProperties();showSupport(l,draft.points);S.request();return
  }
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
  if(kind==='tuck'){
   const p=S.pixel(x,y,l),tex=g.proj.m.tex,a=g.draft.points[g.endpoint];
   if(!Pieces.pick(tex,...p)){
    // Keep a tip on paper even if the pointer ended just past a narrow strand.
    let low=0,high=1;
    for(let j=0;j<10;j++){
     const t=(low+high)/2;
     if(Pieces.pick(tex,a[0]+(p[0]-a[0])*t,a[1]+(p[1]-a[1])*t))low=t;
     else high=t
    }
    for(let j=0;j<2;j++)p[j]=a[j]+(p[j]-a[j])*low
   }
   g.draft.points[g.endpoint]=p;
   showSupport(l,g.draft.points);S.request();return
  }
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
   const screenDy=S.roll?S.spinDelta(dx,dy)[1]:dy;
   const h=g.fresh&&Math.abs(screenDy)<3?g.height:round((g.fresh?0:g.height)-screenDy*.45,-75,75);
   if(op.height===h)return;
   op.height=h
  }
  touch(l);readout(op)
 }
 function end(g,x,y){
  extend(g,x,y);
  const {op,l,origin}=g;
  if(g.kind==='tuck'){
   clearHover();
   const [a,b]=g.draft.points;
   if(!g.moved||Math.hypot(a[0]-b[0],a[1]-b[1])<1){
    render();if(!op)toast('고정점에서 끼울 끝까지 끌어 주세요.');return
   }
   if(op&&op.points.every((p,i)=>p.every((v,j)=>v===g.draft.points[i][j]))){render();return}
   if(op)op.points=g.draft.points;
   else (l.ops||=[]).push(g.draft);
   selectedPin.set(l,op||g.draft);
   touch(l);commit(g.before);sound();
   if(!S.back&&!S.solo)reveal();
   return
  }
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
  const draft=gesture?.kind==='tuck'&&gesture.l===l?gesture.draft:null;
  if(!proj&&!preview&&!draft)return;
  c.save();S.poseCtx(c,S.dpr);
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
  if(tuck){
   // A live mask hit only predicts a recipient. Confirm actual contact
   // from the seated mesh once the solver has applied the adjustment.
   if(op&&!gesture&&pins(l).length===1){
    const name=S.viewSprites?.get(l.id)?.tuckTarget;
    contact(name?'끼운 곳 · '+name:'끝이 아래층 조각과 겹쳐야 해요.',name)
   }
   if(preview&&!gesture){
    const q=projection(preview.l);if(q)dot(...q.screen(preview.point),4,'#d97530')
   }
   const item=draft||op,q=draft?gesture.proj:proj;
   if(item&&q){
    for(const pt of pins(l))if(pt!==op){
     dot(...q.screen(pt.points[0]),4,'#d97530');dot(...q.screen(pt.points[1]),4,'#237897')
    }
    const [a,b]=item.points,[x,y]=q.screen(a),[u,v]=q.screen(b);
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]),span=Math.hypot(u-x,v-y);
    if(len>0){
     const dx=(b[1]-a[1])*item.radius/len,dy=(a[0]-b[0])*item.radius/len;
     const edge=(p,sign)=>q.screen([p[0]+dx*sign,p[1]+dy*sign]);
     const line=[edge(a,1),edge(b,1),edge(b,-1),edge(a,-1)];
     outline({line},true);c.fillStyle='#85dbce20';c.fill();
     c.beginPath();c.moveTo(x,y);c.lineTo(u,v);
     if(span>22){
      const angle=Math.atan2(v-y,u-x);
      for(const t of [-.52,.52]){
       c.moveTo(u-17*Math.cos(angle+t),v-17*Math.sin(angle+t));
       c.lineTo(u-6*Math.cos(angle),v-6*Math.sin(angle))
      }
     }
     c.lineWidth=5;c.strokeStyle='#173832c9';c.stroke();
     c.lineWidth=2.4;c.strokeStyle='#fefce6';c.stroke()
    }
    dot(u,v,7,'#237897');dot(x,y,7,'#d97530');dot(x,y,2,'#fff9ed')
   }
   c.restore();return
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
   if(S.roll){c.translate(x,y);c.rotate(-S.roll);c.translate(-x,-y)}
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

English.add({
 '뒤로 끼우기':'Tuck Behind',
 '윗조각에서 고정할 곳을 누르고 뒤로 넣을 끝까지 끌어 주세요':'Drag from the pivot to the tip on the upper piece',
 '주황색 점은 고정하고 파란색 끝만 아래 조각 뒤로 넣어요. 두 점을 끌어 위치를 바꾸세요.':'The orange pivot stays in place. The blue tip slips behind the lower piece. Drag either point to adjust.',
 '고정점에서 끼울 끝까지 끌어 주세요.':'Drag from the pivot to the tip.',
 '먼저 조각 두 장을 겹쳐 주세요.':'Overlap two pieces first.',
 '겹친 두 조각 중 위쪽 조각에서 시작하세요.':'Start on the upper of two overlapping pieces.',
 '끝을 아래 조각과 겹치게 옮겨 보세요.':'Move the tip over another piece.',
 '끝이 아래층 조각과 겹쳐야 해요.':'Overlap the tip with a lower layer.',
 '선택한 끼우기 삭제 (Delete)':'Remove this tuck (Delete)',
 '끼우기 삭제':'Remove tuck',
 '폭':'Width','깊이':'Depth','구부리기 폭':'Tuck width','구부리기 깊이':'Tuck depth'
},[
 [/^대상 · (.+)$/,(_,name)=>'Target · '+English.text(name)],
 [/^끼운 곳 · (.+)$/,(_,name)=>'Tucked behind · '+English.text(name)]
]);
