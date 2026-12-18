'use strict';
toolArt.bend=`<svg viewBox="0 0 56 56" width="56" height="56" fill="none" stroke="#473c39" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
 <path d="M4 37 16 24C30 24 27 9 41 16L52 27 42 44 9 46Z" fill="#92d6c9"/>
 <path d="M5 40C18 40 17 24 30 24s9 15 21 13v5C36 46 41 30 30 30S20 47 5 46Z" fill="#359887"/>
 <path d="M4 34C17 35 17 19 29 19s11 15 23 13v6C37 42 41 25 29 25S21 43 4 40Z" fill="#fff0ce"/>
 <path d="M7 36C19 35 18 21 29 21" stroke="#fffef3" stroke-width="2"/>
 <path d="M24 15V9h-4l8-7 8 7h-4v6Z" fill="#ffae51"/>
 <path d="M9 50h5m5 0h6m6 0h6m5 0h5" stroke="#8f7356" stroke-dasharray="2.5 3"/>
</svg>`;
toolArt.cross=`<svg viewBox="0 0 56 56" width="56" height="56" fill="none" stroke="#473c39" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
 <path fill="#cf6b3d" d="M4 17 16 7l36 29v5L40 51 4 22Z"/>
 <path fill="#ffbc6a" d="M4 17 16 7l36 29-12 10Z"/>
 <path fill="#267569" d="M5 36 40 7l11 10v5L17 51 5 41Z"/>
 <path fill="#83d7c6" d="M5 36 40 7l11 10-34 29Z"/>
 <path stroke="#fcffe9" d="M11 35 39 12"/>
 <path stroke="#267569" d="M31 5h-9l4-3m-4 3 4 4M24 50h9l-4 4m4-4-4-3"/>
 <path stroke="#fff0d0" d="m13 13 8 7m19 10 7 6"/>
</svg>`;
// Both tools edit the same printed coordinates. They never share history
// entries, pin selection or reset commands.
const BendTool=(()=>{
 const cross=()=>tool==='cross',active=()=>tool==='bend'||cross();
 const directional=op=>op?.mode==='bend'&&op.points.length===2;
 const area=()=>typeof AreaTool!=='undefined'&&AreaTool.active();
 const pins=l=>l?.ops?.filter(o=>cross()?o.mode==='tuck'&&!!o.region===area():o.mode==='bend')||[];
 function pickArea(l){
  if(S.solo)S.joint=l.id;
  else{const owner=Assembly.owner(l);selected=owner.id;member=l===owner?null:l.id}
  if(S.back){S.rearTarget=l.id;keepStack()}
 }
 const folds=new WeakMap(),directions=new WeakMap(),recipients=new WeakMap();
 const selectedPin=new WeakMap(),presets=new WeakMap();
 let lastPin=null;
 function remember(l,op){
  selectedPin.set(l,op);
  lastPin={id:l.id,mode:op.mode,index:pins(l).indexOf(op)}
 }
 let moving=false,show=true,member=null,sliderLayer=null,axis=false,refine=null,brush=18;
 const adjusting=()=>active()&&!cross()&&(gesture?.type==='bend'?gesture.l:sliderLayer);
 const mm=n=>(n/15).toFixed(1)+' mm';
 const signed=n=>(n>0?'+':'')+mm(n);
 const round=(n,min,max)=>clamp(Math.round(n/1.5)*1.5,min,max);
 const valid=l=>l&&l.id!=='base'&&(!l.hidden||l===S.solo);
 function target(){
  if(S.back)return Reverse.target();
  const l=cur();
  // Undo replaces paper objects. A stable member ID keeps fine brush
  // corrections on the selected child of a nested stack.
  return !S.solo&&member&&l?.attached?.find(p=>p.id===member&&!p.hidden)||l
 }
 // Back-side editing normally isolates the selected sheet. A tuck needs
 // its neighbors in the same projection for picking and contact fitting.
 function keepStack(){
  if(!S.back||!cross())return;
  if(!S.rearTarget&&valid(cur()))S.rearTarget=cur().attached?.find(p=>p.id===member&&!p.hidden)?.id||cur().id;
  S.rearTogether=true
 }
 function resumeAfterPractice(){
  const saved={lastPin,moving,show,member,axis,refine,brush},resumeBrush=RepairBrush.resumeAfterPractice(),resumeArea=AreaTool.suspend();
  return ()=>{({lastPin,moving,show,member,axis,refine,brush}=saved);resumeBrush();resumeArea()}
 }
 function selectLayer(){member=null;S.bendHover=null;moving=false;show=true;refine=null}
 function enter(){
  if(typeof AreaTool!=='undefined')AreaTool.leave();
  const child=!S.solo&&cur()?.attached?.find(p=>p.id===member&&!p.hidden);
  selectLayer();
  if(child)member=child.id;
  if(S.back&&!S.rearTarget&&valid(cur()))S.rearTarget=cur().id;
  axis=!cross()&&directional(pins(target()).at(-1));
  if(cross()){
   S.targetSpread=S.explode=0;keepStack();
   if(typeof AreaTool!=='undefined'&&target()?.ops?.filter(o=>o.mode==='tuck').at(-1)?.region)AreaTool.enter()
  }
 }
 function chosen(l){
  const list=pins(l);
  const saved=selectedPin.get(l)||(lastPin&&lastPin.id===l?.id&&lastPin.mode===list[0]?.mode?list[lastPin.index]:null);
  const fits=o=>cross()||moving||directional(o)===axis;
  return saved&&list.includes(saved)&&fits(saved)?saved:list.filter(fits).at(-1)
 }
 function settings(l){
  if(!valid(l))return {radius:90,height:18};
  const map=cross()?folds:axis?directions:presets;
  if(!map.has(l)){
   const m=S.sprite(l),size=Math.min(m.w,m.h);
   const radius=round(size*(axis ? .62 : .42),18,axis?390:255);
   map.set(l,cross()?{radius:round(size*.16,7.5,90),height:.45}:{radius,height:round(.22*radius,7.5,30)})
  }
  return map.get(l)
 }
 function hint(){
  if(area())return AreaTool.hint();
  if(!show)return '점 표시를 켜면 다시 조절할 수 있어요';
  if(cross()){
   if(refine)return refine==='under'?'겹친 곳을 문질러 뒤로 더 넣으세요':'겹친 곳을 문질러 앞으로 꺼내세요';
   return '윗조각 안에서 아래 조각 위까지 끌어 끼우세요'
  }
  if(moving)return '옮길 점을 끌어서 원하는 위치에 놓으세요';
  return axis?'고정할 곳에서 들어 올릴 끝까지 드래그 · 끝점으로 높이 조절':'종이를 위아래로 끌면 연결된 부분도 따라 휘어요'
 }
 const toggle=(id,text,on,svg,title=text,disabled=false)=>'<button id="'+id+'" title="'+title+'" aria-label="'+title+'" aria-pressed="'+on+'" class="'+(on?'active':'')+'" '+(disabled?'disabled':'')+'>'+svg+text+'</button>';
 // The blend belongs to one join. Hiding its handles for inspection is
 // just a view preference, not another saved edit or a tool change.
 const guides=new WeakSet(),widths=new WeakMap();
 const clean=op=>!!op?.seam&&!guides.has(op)&&!refine&&!AreaTool.pending();
 let expanded=false;
 // The workshop default only seeds new joins. It must never affect the
 // shape of reopened projects, edited tucks or the practice examples.
 function defaultSeam(){
  if(Practice.active())return 0;
  const value=get('defaultSeam',0);
  return Number.isInteger(value)&&value>=1&&value<=100?value:0
 }
 function seedSeam(op){
  const width=defaultSeam();
  if(width)op.seam=width
 }
 function options(body,op){
  if(op&&!Practice.active()){
   body+='<div class="joinPreference"><span>새 끼움 기본값</span><b id="defaultSeamValue"></b></div>'+
     '<button class="bendExtra" id="saveSeamDefault">현재 경계를 기본값으로</button>'
  }
  return '<details id="joinDetails"'+(expanded?' open':'')+'><summary>세부 설정</summary>'+body+'</details>'
 }
 function seamControl(op){
  if(!op?.seam)return '';
  return '<label class="propSlider seamControl">경계 폭<input id="seamWidth" type="range" aria-label="경계 폭" min="1" max="100" step="1" value="'+op.seam+'"><output id="seamValue"></output></label>'
 }
 function bindOptions(l,op){
  const more=byId('joinDetails');
  if(more)more.ontoggle=()=>{if(more.isConnected)expanded=more.open};
  const saveDefault=byId('saveSeamDefault');
  function preference(){
   if(!saveDefault||!op)return;
   const width=defaultSeam();
   byId('defaultSeamValue').textContent=width?English.ui('경계 잇기')+' · '+width+' px':English.ui('원래 경계');
   saveDefault.disabled=(op.seam||0)===width
  }
  if(saveDefault&&op){
   preference();
   saveDefault.onclick=()=>{
    if(Practice.active()||gesture||!l.ops.includes(op))return;
    if(!put('defaultSeam',op.seam||0)){toast('이 브라우저에 기본값을 저장할 수 없어요.');return}
    preference();sound();toast('앞으로 새로 끼울 때 이 경계를 써요.')
   }
  }
  const el=byId('seamWidth');if(!el||!op?.seam)return;
  let before;
  function read(){
   el.style.setProperty('--val',100*(+el.value-1)/99+'%');
   byId('seamValue').textContent=el.value+' px'
  }
  read();
  el.oninput=()=>{
   if(gesture||!l.ops.includes(op))return;
   before||=snapState();
   op.seam=clamp(+el.value,1,100);widths.set(op,op.seam);
   read();preference();touch(l)
  };
  el.onchange=()=>{
   if(!before)return;
   const prior=before;before=null;commit(prior)
  }
 }
 function smoothJoin(){
  if(gesture||!cross()||AreaTool.pending())return;
  const l=target(),op=valid(l)&&chosen(l);if(!op)return;
  const before=snapState();
  if(op.seam){widths.set(op,op.seam);delete op.seam}
  else op.seam=widths.get(op)||defaultSeam()||24;
  show=true;refine=null;guides.delete(op);
  remember(l,op);clearHover();touch(l);commit(before);sound()
 }
 function toolbar(){
  const l=target(),side=Math.abs(S.yaw)>.65||Math.abs(S.pitch)>.65,allow=valid(l)&&!!chosen(l);
  const currentJoin=cross()&&allow&&(!area()||!AreaTool.drafting())&&chosen(l);
  const see=show&&!clean(currentJoin);
  const tools=cross()?
    toggle('crossPlace','빠른 끼움',!area()&&!refine&&show,icon('layers'))+
    toggle('crossArea','자유 영역',area(),icon('pen'))+
    (area()?AreaTool.toolbar():'')+
    (currentJoin&&!refine?toggle('seamJoin','경계 잇기',!!currentJoin.seam,currentJoin.seam?icon('check'):''):'')+
    (!area()&&allow?toggle('crossUnder','뒤로',refine==='under'&&show,icon('down'),'뒤로 더 넣기')+
      toggle('crossOver','앞으로',refine==='over'&&show,icon('up'),'앞으로 꺼내기'):''):
    toggle('bendLift','따라 휘기',!axis&&!moving&&show,'<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 15Q10 15 10 7Q10 15 18 15M7 6l3-3 3 3"/></svg>')+
    toggle('bendAxis','축으로 휘기',axis&&!moving&&show,'<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 3v14M2 14h4Q14 14 17 4m-4 1 4-1 1 4"/></svg>')+
    toggle('bendMove','점 이동',moving&&show,icon('center'));
  return tools+'<button id="bendSide" aria-label="'+(side?'정면 보기':'옆에서 보기')+'">'+icon('turn')+'<span>'+(side?'정면 보기':'옆에서 보기')+'</span></button>'+
    toggle('bendShow','',!see,icon(see?'eye':'hidden'),area()?(see?'영역 숨기기':'영역 표시'):see?'점 숨기기':'점 표시')+
    '<button id="tune" aria-label="'+(cross()?'끼워 맞춤 설정':'구부리기 설정')+'">'+icon('tune')+'</button>'
 }
 function bind(){
  function set(mode){
   if(gesture)return;
   if(mode==='show'){
    const op=cross()&&chosen(target());
    if(op?.seam&&!refine&&!AreaTool.pending()){
     if(clean(op)||!show)guides.add(op);else guides.delete(op);
     show=true
    }else show=!show
   }
   else if(mode==='area'){
    show=true;refine=null;moving=false;
    if(!area())AreaTool.enter()
   }
   else{
    if(area())AreaTool.leave();
    show=true;moving=mode==='move';
    if(!cross()&&!moving)axis=mode==='axis';
    refine=mode==='under'||mode==='over'?mode:null
   }
   keepStack();clearHover();renderProperties();renderContext();S.request();sound();
   if(Practice.active())Practice.sync()
  }
  action('bendLift',()=>set('lift'));action('bendMove',()=>set('move'));action('bendAxis',()=>set('axis'));
  action('crossArea',()=>set('area'));
  action('seamJoin',smoothJoin);
  if(area())AreaTool.bind();
  action('crossPlace',()=>set('place'));action('crossUnder',()=>set('under'));action('crossOver',()=>set('over'));
  action('bendShow',()=>set('show'));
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
  const hinge=directional(op)||(!op.points&&axis);
  const width=hinge?92:17+83*Math.sqrt(op.radius/510),amplitude=19*Math.tanh(op.height/33);
  let line='M 6 24';
  for(let i=-20;i<=20;i++){
   const t=i/20,u=Math.max(0,Math.min(1,(t+.7)/1.4));
   const h=hinge?u*u*(3-2*u):op.flex ? .5+.5*Math.cos(t*Math.PI) : (1-t*t)**2;
   line+=' L '+(110+width*t).toFixed(2)+' '+(24-amplitude*h).toFixed(2)
  }
  if(hinge)line+=' L214 '+(24-amplitude);
  const color=op.height<0?'#327a89':'#cb6928';
  return '<svg viewBox="0 0 220 48" role="img" aria-label="선택한 점의 단면 '+signed(op.height)+'">'+
   '<path d="M6 24H214" stroke="#8eaa9f" stroke-dasharray="3 4"/>'+
   '<path d="'+line+'" stroke="#286854" stroke-width="3" stroke-linecap="round" fill="none"/>'+
   '<circle cx="'+(hinge?110+width*.7:110)+'" cy="'+(24-amplitude)+'" r="4.5" fill="'+color+'" stroke="#fffdf5" stroke-width="1.6"/></svg>'
 }
 function slider(id,title,min,max,step=.1){
  return '<label class="propSlider">'+title+'<input id="bend_'+id+'" aria-label="'+(cross()?'끼움 ':'구부리기 ')+title+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'"><output id="bendOut_'+id+'"></output></label>'
 }
 // Do not offer more lift than the short hinge can carry.
 function heightRange(op){
  return directional(op)?Math.max(.1,Math.floor(PaperCurve.limit(op)/1.5)/10):5
 }
 function capHeight(op){
  if(directional(op)){
   const bound=heightRange(op)*15;
   op.height=clamp(op.height,-bound,bound)
  }
 }
 function readout(op){
  const tuck=cross();
  const graph=byId('bendProfile');if(!graph)return;
  if(!tuck)graph.innerHTML=profile(op);
  for(const k of ['height','radius']){
   const el=byId('bend_'+k);if(!el)continue;
   if(!tuck&&k==='height'){const limit=heightRange(op);el.min=-limit;el.max=limit}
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
  if(gesture||!valid(l)||(!all&&!op)||cross()&&refine)return;
  const kinds=cross()?['tuck']:['curl','bend'];
  edit(()=>{
   if(cross())Interlock.remove(l,all?l.ops.filter(o=>o.mode==='tuck'):[op]);
   l.ops=(l.ops||[]).filter(o=>all?!kinds.includes(o.mode):o!==op);
   if(all&&!cross()&&l.fragment?.relief?.flex){
    l.fragment={...l.fragment,relief:{...l.fragment.relief}};delete l.fragment.relief.flex
   }
   selectedPin.delete(l);lastPin=null;refine=null;clearHover();touch(l)
  });sound()
 }
 function brushSize(delta=0){
  if(!cross()||!refine||gesture)return;
  const el=byId('crossBrush');if(!el)return;
  brush=clamp(delta?brush+delta:+el.value,2,100);
  el.value=brush;el.style.setProperty('--val',100*(brush-2)/98+'%');
  byId('crossSize').textContent=brush+' px';S.request()
 }
 function lowerPieces(l){
  const list=Depth.order(S.solo?Assembly.members(S.solo).filter(p=>p===S.solo||!p.hidden):
   Assembly.flatten(S.layers.filter(p=>!p.hidden)).filter(p=>!p.hidden));
  const i=list.indexOf(l);
  return i>0?list.slice(0,i).filter(p=>p.id!=='base').reverse():[]
 }
 function recipient(l,op){
  const menu=byId('crossTarget');if(!menu)return;
  const list=lowerPieces(l);
  const option=(value,name)=>{
   const o=document.createElement('option');o.value=value;o.textContent=name;menu.append(o)
  };
  option('','자동 선택');
  for(const [i,part] of list.entries())option(part.id,(i+1)+' · '+part.name);
  const selected=op?op.targetId:recipients.get(l);
  menu.value=list.some(p=>p.id===selected)?selected:'';
  menu.disabled=!list.length||!!(op?.mask||op?.linked);
  menu.onchange=()=>{
   const value=menu.value;recipients.set(l,value);
   if(op)edit(()=>{
    if(value)op.targetId=value;else delete op.targetId;
    touch(l)
   });
   sound()
  }
 }
 function panel(box){
  keepStack();sliderLayer=null;
  if(area()){AreaTool.panel(box);return}
  const tuck=cross(),l=target(),editable=valid(l),op=editable&&chosen(l);
  if(!tuck||!op)refine=null;
  const points=pins(l),hasAny=editable&&(tuck?points.length:l.fragment?.relief?.flex||l.ops?.some(o=>['curl','bend'].includes(o.mode)));
  const text=!editable?(S.back?'위 목록에서 조각을 골라 주세요.':'레이어나 선반에서 조각을 고르거나 작업대 위의 조각을 눌러 보세요.'):
    tuck?refine?'겹친 부분만 바뀌어요. [ ] 키로 붓 크기를 바꾸고 빠른 끼움으로 돌아가면 점을 옮길 수 있어요.':
    op?.seam?'경계 폭을 넓히면 더 완만하게 이어져요. 다시 누르면 원래 끼움으로 돌아가요.':
    op?'경계 잇기로 접힌 단차를 줄이거나 뒤로와 앞으로로 다듬으세요.':
    '윗조각 안에서 아랫조각까지 끌어 보세요. 끝이 닿지 않으면 원본에서 날개를 복원해요.':
    moving?'옮길 점을 끌어서 원하는 위치에 놓으세요':
    axis?'고정할 곳에서 끝까지 그으세요. 주황색 점은 축을 옮기고 끝점은 높이를 바꿔요.':
    op&&!op.flex?'점을 끌어 높이를, 원의 손잡이를 끌어 범위를 바꿔요.':
    '위아래로 끌어 높이를 바꿔요. 잘린 틈을 건너뛰지 않고 이어진 종이만 따라 휘어요.';
  const erase= '<div class="layerActions bendActions"><button id="bendDelete" '+(!op?'disabled':'')+' title="'+(tuck?'선택한 끼움 풀기 (Delete)':'선택한 점만 삭제 (Delete)')+'">'+icon('trash')+(tuck?'끼움 풀기':'점 삭제')+'</button><button id="bendReset" '+(!hasAny?'disabled':'')+' title="'+(tuck?'이 조각의 끼움만 모두 제거':'이 조각의 구부리기만 모두 제거')+'">'+icon('undo')+(tuck?'모두 풀기':'조각 펴기')+'</button></div>';
  const controls=tuck?
    '<div id="bendProfile" class="tuckGuide"><span id="tuckStatus"></span></div>'+
    (refine?'<label class="propSlider">붓 크기<input id="crossBrush" aria-label="다듬기 붓 크기" type="range" min="2" max="100" value="'+brush+'"><output id="crossSize"></output></label><button class="bendExtra" id="clearRefine" '+(!op?.refine?.length?'disabled':'')+'>다듬기 초기화</button>':
      seamControl(op)+options('<label class="crossSelect">아래 조각<select id="crossTarget"></select></label>'+Interlock.control()+slider('radius','폭',.6,68,.2)+slider('height','깊이',0,5,.01),op)):
    '<div id="bendProfile"></div>'+slider('height','높이',-5,5)+slider('radius',op&&!op.flex?'반경':'범위',.3,34)+
    (op&&!op.flex?'<button id="flexConvert" class="bendExtra">이 점도 따라 휘기 적용</button>':'');
  box.innerHTML=(S.back?Reverse.prefix():'')+
   '<div class="bendTitle"><b>'+(tuck?'끼워 맞춤':'구부리기')+'</b><span id="bendName"></span></div>'+
   (editable?controls+(tuck&&refine?'':erase):'')+
   '<p id="bendHelp">'+text+'</p>'+(S.back?Reverse.controls():'');
  if(S.back){
   Reverse.bindPanel();
   if(tuck){
    box.querySelector('.rearHint')?.remove();
    byId('rearPick').value=S.rearTarget||''
   }
  }
  const name=byId('bendName');
  name.textContent=editable?l.name+(op?' · '+(points.indexOf(op)+1)+'/'+points.length:tuck?'':' · 새 점'):'조각 선택';
  name.title=name.textContent;
  if(!editable)return;
  if(tuck){
   recipient(l,op);Interlock.bind();bindOptions(l,op);
   showSupport(l,op?.points,op?.targetId);
   if(refine){
    byId('crossBrush').oninput=()=>brushSize();brushSize();
    action('clearRefine',()=>{if(!gesture&&op?.refine?.length)edit(()=>{delete op.refine;touch(l)})});
    return
   }
  }else if(op&&!op.flex)action('flexConvert',()=>{if(!gesture)edit(()=>{op.flex=true;touch(l)})});
  const v=op||settings(l);
  readout(v);
  for(const k of ['height','radius']){
   const el=byId('bend_'+k);
   let prior=null,oldRadius;
   el.oninput=()=>{
    if(gesture)return;
    if(op&&!prior){prior=snapState();sliderLayer=l;oldRadius=op.radius}
    v[k]=tuck?Math.round(+el.value*100)*(k==='radius' ? .075 : .15):Math.round(+el.value*10)*1.5;
    if(k==='radius')settings(l).radius=v.radius;
    if(op)touch(l);
    readout(v);S.request()
   };
   el.onchange=()=>{
    if(!prior)return;
    const b=prior;prior=null;sliderLayer=null;
    if(k==='radius'&&op?.mask&&op.radius!==oldRadius){
     const fresh=Interlock.place(l,op,op,lowerPieces(l).find(p=>p.id===op.targetId));
     if(!fresh){op.radius=settings(l).radius=oldRadius;touch(l);render();return}
     remember(l,fresh)
    }
    commit(b);sound()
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
 function supportAt(l,points,id){
  const m=S.sprite(l),list=lowerPieces(l);
  const underneath=id&&list.some(p=>p.id===id)?list.filter(p=>p.id===id):list;
  if(!points)return {available:underneath.length>0};
  const [a,b]=points,ox=m.x+l.x,oy=m.y+l.y;
  // The paper may extend beyond its support. Test the approach as well
  // as the tip itself, starting at the free end.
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
 function showSupport(l,points,id){
  const {available,paper}=supportAt(l,points,id);
  contact(paper?'대상 · '+paper.name:!available?'아래에 받을 조각이 필요해요.':points?'끝을 아래 조각과 겹치게 옮겨 보세요.':'고정점에서 끼울 끝까지 끌어 주세요.',paper)
 }
 function handle(l,x,y){
  const op=chosen(l),proj=op&&projection(l);if(!proj)return;
  let best=13,result;
  for(const point of pins(l).reverse()){
   if(!cross()&&!moving&&axis!==directional(point))continue;
   for(let endpoint=0;endpoint<point.points.length;endpoint++){
    const [a,b]=proj.screen(point.points[endpoint]),d=Math.hypot(x-a,y-b);
    if(d<best){result={op:point,endpoint};best=d}
   }
  }
  if(cross()||result||moving||op.flex)return result;
  const {grip}=circle(proj,op);
  if(Math.hypot(grip.x-x,grip.y-y)<11)return {op,grip}
 }
 function locate(x,y,hit,shift){
  const tuck=cross(),current=target(),canEdit=valid(current)&&S.ports.has(current.id);
  if(tuck&&refine){
   if(!canEdit)return null;
   const op=chosen(current);
   if(!op)return null;
   const point=S.pixel(x,y,current);
   return {l:current,op,kind:'refine',point}
  }
  const marker=canEdit&&handle(current,x,y);
  if(marker){
   const move=moving||shift;
   const kind=tuck?'tuck':marker.grip?'radius':directional(marker.op)&&(move||!marker.endpoint)?'axis':move?'move':'height';
   return {l:current,...marker,kind}
  }
  if(moving||shift)return null;
  // A deliberately selected sheet stays editable through overlapping
  // decorations. Outside its silhouette the visible sheet can be picked.
  // A grouped card may have its root selected. Allow a click on a
  // visible child to select the editable layer above that root.
  const preferHit=tuck&&canEdit&&!supportAt(current).available;
  for(const l of new Set(preferHit?[hit,current]:[current,hit])){
   if(!valid(l)||!S.ports.has(l.id))continue;
   const point=S.pixel(x,y,l);
   if(Pieces.pick(S.sprite(l).tex,...point))return {l,kind:tuck?'tuck':axis?'axis':'height',point}
  }
  return null
 }
 function hover(x,y,hit,shift){
  if(area()&&show){AreaTool.hover(x,y);return}
  const found=show&&Math.abs(Math.cos(S.yaw)*Math.cos(S.pitch))>.045&&locate(x,y,hit,shift);
  canvas.style.cursor=!show?'default':!found?'default':found.kind==='radius'?'nwse-resize':found.kind==='refine'?'crosshair':found.kind==='move'||(found.kind==='tuck'||found.kind==='axis')&&found.op?'move':found.op?'ns-resize':'crosshair';
  S.bendHover=found?.point?{l:found.l,point:found.point,shift}:null;
  S.request()
 }
 function begin(g,x,y,hit,shift,alt=false){
  if(!show){gesture=null;show=true;renderContext();S.request();return}
  if(Math.abs(Math.cos(S.yaw)*Math.cos(S.pitch))<.045){
   gesture=null;toast('면이 보이게 조금만 돌려 주세요.');return
  }
  if(area()){AreaTool.begin(g,x,y,hit,shift,alt);return}
  const picked=locate(x,y,hit,shift);
  if(!picked){
   gesture=null;toast(moving||shift?'옮길 점을 잡고 끌어 주세요.':'구부릴 조각 위를 눌러 주세요.');return
  }
  const {l,kind,grip,point}=picked;
  const proj=projection(l);if(!proj){gesture=null;return}
  if(kind==='tuck'&&!picked.op&&!supportAt(l).available){
   gesture=null;toast('위쪽 조각 안에서 시작해 주세요.');return
  }
  const before=snapState(),owner=Assembly.owner(l),switched=target()!==l;
  if(S.solo)S.joint=l.id;else{selected=owner.id;member=l===owner?null:l.id}
  if(S.back){S.rearTarget=l.id;keepStack()}
  if(kind==='refine'){
   const op=picked.op;
   const under=(refine==='under')!==!!shift;
   Object.assign(g,{type:'bend',l,op,kind,before,proj,stroke:{points:[point],radius:brush,under}});
   remember(l,op);S.bendHover=null;S.focusUntil=0;S.request();return
  }
  if(kind==='tuck'||kind==='axis'){
   // Place both grips on a stable surface, then deform it on release.
   const op=picked.op,endpoint=picked.endpoint??1;
   const draft=op?{...op,points:op.points.map(a=>a.slice())}:
    {points:[point,point.slice()],...settings(l),...(kind==='tuck'?{mode:'tuck'}:{mode:'bend',flex:true})};
   if(!op&&kind==='tuck'&&recipients.get(l)&&lowerPieces(l).some(p=>p.id===recipients.get(l)))draft.targetId=recipients.get(l);
   if(op)remember(l,op);
   Object.assign(g,{type:'bend',l,op,kind,before,draft,endpoint,proj});
   S.anim=null;S.focusUntil=0;S.bendHover=null;S.brush=null;
   if(switched&&!S.back)renderLayers();
   renderProperties();if(kind==='tuck')showSupport(l,draft.points,draft.targetId);
   S.request();return
  }
  const op=picked.op||{mode:'bend',flex:true,points:[point],...settings(l)};
  Object.assign(g,{type:'bend',l,op,kind,grip,before,fresh:!picked.op,proj,
   origin:op.points[0].slice(),radius:op.radius,height:op.height});
  S.anim=null;S.focusUntil=0;S.bendHover=null;S.brush=null;
  if(g.fresh){(l.ops||=[]).push(op);touch(l)}
  remember(l,op);
  if(switched&&!S.back)renderLayers();
  renderProperties();S.request()
 }
 function extend(g,x,y){
  if(g.kind==='area'){AreaTool.extend(g,x,y);return}
  const {op,l,kind,grip,origin}=g,dx=x-g.x,dy=y-g.y;
  if(kind==='refine'){
   const p=S.pixel(x,y,l),list=g.stroke.points,prev=list.at(-1);
   if(Math.hypot(p[0]-prev[0],p[1]-prev[1])>=Math.min(2,g.stroke.radius*.2)){
    list.push(p);S.request()
   }
   return
  }
  if(!g.moved&&Math.hypot(dx,dy)<3)return;
  g.moved=true;
  if(kind==='tuck'||kind==='axis'){
   const p=S.pixel(x,y,l),tex=g.proj.m.tex,a=g.draft.points[g.endpoint];
   if(kind==='tuck'&&g.endpoint===1&&(Interlock.auto()||op?.mask||op?.linked)){
    const end=Interlock.aim(g,x,y,lowerPieces(l));
    g.draft.points[1]=end;
    const paper=supportAt(l,g.draft.points,g.draft.targetId).paper;
    g.extendTab=!Pieces.pick(tex,...end)||!!op?.mask;
    g.overLower=!!paper;
    if(paper&&g.extendTab)contact('날개 복원 · '+paper.name,true);
    else showSupport(l,g.draft.points,g.draft.targetId);
    S.request();return
   }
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
   if(kind==='tuck')showSupport(l,g.draft.points,g.draft.targetId);
   S.request();return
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
   const limit=heightRange(op)*15;
   const h=g.fresh&&Math.abs(screenDy)<3?g.height:round((g.fresh?0:g.height)-screenDy*.45,-limit,limit);
   if(op.height===h)return;
   op.height=h
  }
  touch(l);readout(op)
 }
 // Ignore strokes in empty space or outside the overlap, including
 // transparent holes. Check between samples for fast pen movement.
 function brushContact(l,lower,stroke){
  const m=S.sprite(l),n=S.sprite(lower),r=stroke.radius;
  const dx=l.x+m.x-lower.x-n.x,dy=l.y+m.y-lower.y-n.y;
  const step=Math.max(1,Math.floor(r/4));
  let [a,b]=stroke.points[0];
  for(const [x,y] of stroke.points){
   const k=Math.min(4096,Math.max(1,Math.ceil(Math.hypot(x-a,y-b)/step)));
   for(let i=1;i<=k;i++){
    const u=a+(x-a)*i/k,v=b+(y-b)*i/k;
    if(u+r<0||v+r<0||u-r>=m.w||v-r>=m.h)continue;
    for(let j=-r;j<=r;j+=step)for(let h=-r;h<=r;h+=step){
     if(j*j+h*h<=r*r&&Pieces.pick(m.tex,u+h,v+j)&&Pieces.pick(n.tex,u+dx+h,v+dy+j))return true
    }
   }
   a=x;b=y
  }
  return false
 }
 function end(g,x,y){
  if(g.kind==='area'){AreaTool.end(g,x,y);return}
  extend(g,x,y);
  const {op,l,origin}=g;
  if(g.kind==='refine'){
   clearHover();
   const visible=S.viewSprites?.get(l.id)?.tuckTargetId;
   const lower=lowerPieces(l).find(p=>p.id===(op.targetId||visible))||supportAt(l,op.points,op.targetId).paper;
   if(!lower){
    toast('먼저 끝을 아래 조각과 겹치게 놓으세요.');return
   }
   if(!brushContact(l,lower,g.stroke))return;
   (op.refine||=[]).push(g.stroke);touch(l);commit(g.before);sound();return
  }
  if(g.kind==='tuck'||g.kind==='axis'){
   clearHover();
   const [a,b]=g.draft.points;
   if(!g.moved||Math.hypot(a[0]-b[0],a[1]-b[1])<1){
    render();if(!op)toast(g.kind==='tuck'?'고정점에서 끼울 끝까지 끌어 주세요.':'고정할 곳에서 들어 올릴 끝까지 드래그하세요.');return
   }
   if(op&&op.points.every((p,i)=>p.every((v,j)=>v===g.draft.points[i][j]))){render();return}
   let result=op||g.draft;
   if(g.kind==='tuck'&&(g.extendTab||op?.mask||op?.linked||!op&&Interlock.auto())){
    result=Interlock.place(l,op,g.draft,supportAt(l,g.draft.points,g.draft.targetId).paper);
    if(!result){render();return}
    if(result.mask&&!op?.mask)toast('원본에서 날개를 복원해 끼웠어요.')
   }else if(op)op.points=g.draft.points;
   else (l.ops||=[]).push(g.draft);
   if(!op&&g.kind==='tuck')seedSeam(result);
   capHeight(result);
   remember(l,result);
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
  if(area()){AreaTool.overlay(c);return}
  const l=target(),op=valid(l)&&chosen(l),proj=op&&projection(l);
  const preview=S.bendHover;
  const tuck=cross(),draft=gesture?.l===l?gesture.draft:null;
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
  if(tuck&&refine){
   const stroke=gesture?.kind==='refine'?gesture.stroke:null;
   const q=stroke?gesture.proj:proj;
   const points=stroke?stroke.points:preview?.l===l?[preview.point]:[];
   if(q&&points.length){
    const r=stroke?.radius||brush,under=stroke?stroke.under:(refine==='under')!==!!preview?.shift;
    // Preview the width on the paper, even obliquely. Commit one brush
    // pass as one undo step without cutting or repainting either piece.
    const [x,y]=points.at(-1),color=under?'#267fa3':'#da6a2c';
    if(points.length>1){
     c.beginPath();
     for(const p of points)c.lineTo(...q.screen(p));
     c.lineWidth=Math.max(2,r*2*Math.sqrt(Math.abs(q.p.a*q.p.d)));c.strokeStyle=color+'62';c.stroke()
    }
    c.beginPath();
    for(let i=0;i<40;i++){
     const angle=i*Math.PI/20;
     c.lineTo(...q.screen([x+r*Math.cos(angle),y+r*Math.sin(angle)]))
    }
    c.closePath();c.fillStyle=color+'42';c.fill();
    c.lineWidth=3.5;c.strokeStyle='#16352ead';c.stroke();c.lineWidth=1.5;c.strokeStyle='#fffcea';c.stroke();
    dot(...q.screen([x,y]),3,color)
   }
   c.restore();return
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
   if(!draft&&clean(op)){c.restore();return}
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
     outline({line},true);
     c.fillStyle=draft&&gesture.extendTab?(gesture.overLower?'#42d8c058':'#ee8b4f58'):'#85dbce20';c.fill();
     if(draft&&gesture.extendTab){
      c.beginPath();c.moveTo(...edge(b,1));c.lineTo(...edge(b,-1));
      c.lineWidth=4;c.strokeStyle=gesture.overLower?'#53f0bf':'#ffbb71';c.stroke()
     }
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
   if(q)dot(...q.screen(preview.point),4,axis?'#da7729':'#267363')
  }
  const item=draft||op,q=draft?gesture.proj:proj;
  if(q&&item){
   for(const pt of pins(l))if(pt!==item&&(!draft||pt!==gesture.op)){
    for(const p of pt.points)dot(...q.screen(p),3.6,pt.height<0?'#337c99':'#b77643')
   }
   const [x,y]=q.screen(item.points.at(-1));
   if(item.flex){
    if(!moving){
     const m=S.sprite(l),paths=PaperCurve.footprint(m.embossField||m.field,item,m.tex);
     c.beginPath();
     for(const line of paths){
      if(!line.length)continue;
      c.moveTo(...q.screen(line[0]));
      for(let j=1;j<line.length;j++)c.lineTo(...q.screen(line[j]))
     }
     c.strokeStyle='#12383499';c.lineWidth=2.6;c.stroke();c.setLineDash([4,5]);
     c.strokeStyle='#fffce6db';c.lineWidth=1.4;c.stroke();c.setLineDash([])
    }
    if(directional(item)){
     const [[ax,ay],[bx,by]]=item.points,len=Math.hypot(bx-ax,by-ay);
     const [px,py]=q.screen(item.points[0]);
     if(len>0){
      const dx=(by-ay)*item.radius/len,dy=(ax-bx)*item.radius/len;
      c.beginPath();c.moveTo(...q.screen([ax+dx,ay+dy]));c.lineTo(...q.screen([ax-dx,ay-dy]));
      c.lineWidth=3.7;c.strokeStyle='#4e3329c9';c.stroke();c.lineWidth=1.7;c.strokeStyle='#ffcb76';c.stroke();
      c.beginPath();c.moveTo(px,py);c.lineTo(x,y);
      c.lineWidth=3.5;c.strokeStyle='#123b37c7';c.stroke();c.lineWidth=1.7;c.strokeStyle='#fffff2';c.stroke()
     }
     dot(px,py,6.5,'#df7425');dot(px,py,2,'#fff7d3')
    }
   }else if(!moving){
    const shape=circle(q,item);
    outline(shape,false);dot(shape.grip.x,shape.grip.y,5.4,'#237766')
   }
   const color=item.height<0?'#237897':item.flex?'#237563':'#e37732';
   c.shadowColor='#142b2970';c.shadowBlur=3;
   dot(x,y,7,color);c.shadowBlur=0;
   if(S.roll){c.translate(x,y);c.rotate(-S.roll);c.translate(-x,-y)}
   c.strokeStyle='#fffef7';c.lineWidth=1.6;
   c.beginPath();c.moveTo(x-2.8,y);c.lineTo(x+2.8,y);
   if(item.height>=0){c.moveTo(x,y-2.8);c.lineTo(x,y+2.8)}c.stroke();
   if(gesture?.type==='bend'&&gesture.kind!=='move'){
    const msg=gesture.kind==='radius'?(document.documentElement?.lang==='en'?'Radius ':'반경 ')+mm(item.radius):signed(clamp(item.height,-15*heightRange(item),15*heightRange(item)));
    c.font='bold 13px system-ui, sans-serif';c.textAlign='center';c.textBaseline='middle';
    const w=c.measureText(msg).width+20;
    c.fillStyle='#173e38ed';roundRect(c,x-w/2,y-43,w,24,10);c.fill();
    c.fillStyle='#fffdf4';c.fillText(msg,x,y-31)
   }
  }
  c.restore()
 }
 return {target,chosen,remember,valid,clean,defaultSeam,seedSeam,seamControl,options,bindOptions,pickArea,lowerPieces,projection,active,adjusting,selectLayer,resumeAfterPractice,enter,toolbar,bind,hint,panel,begin,extend,end,remove,hover,overlay,brushSize}
})();

English.add({
 '새 끼움 기본값':'New tucks','원래 경계':'Original seam','현재 경계를 기본값으로':'Use this seam by default',
 '이 브라우저에 기본값을 저장할 수 없어요.':'Could not save a default in this browser.',
 '앞으로 새로 끼울 때 이 경계를 써요.':'New tucks will use this seam.',
 '경계 잇기':'Blend seam','경계 폭':'Blend width','세부 설정':'Fine settings',
 '경계 잇기로 접힌 단차를 줄이거나 뒤로와 앞으로로 다듬으세요.':'Use Blend seam to soften the step, or brush Behind and In front.',
 '경계 잇기로 단차를 줄이고 영역 수정으로 모양을 다듬으세요.':'Soften the step with Blend seam or reshape it with Edit selection.',
 '경계 폭을 넓히면 더 완만하게 이어져요. 다시 누르면 원래 끼움으로 돌아가요.':'Increase the width for a gentler slope. Toggle Blend seam off to restore the original tuck.',
 '끼운 다음 경계 잇기를 누르면 접힌 곳이 완만해져요. 경계 폭으로 범위를 조절하세요.':'After tucking, select Blend seam to soften the fold. Adjust the transition with Blend width.',
 '원본에서 날개를 복원해 끼웠어요.':'Restored and inserted a tab from the print.',
 '파란 점으로 길이를 바꾸고 폭으로 너비를 조절하세요. 끼움을 풀면 복원한 날개만 사라져요.':'Drag the blue tip to change the length. Adjust Width to resize the tab. Release removes only the added paper.',
 '끼움을 풀면 조각을 따로 옮길 수 있어요.':'Release the tab to move the pieces separately.',
 '윗조각 안에서 아래 조각까지 끌면 잘린 부분이 날개처럼 복원돼 밑으로 들어가요. 뒤로와 앞으로로 경계를 다듬으세요.':'Drag from inside the upper piece onto the lower one to restore and insert a tab. Use Behind and In front to refine the seam.',
 '끼워 맞춤':'Interlock','끼워 맞춤 (X)':'Interlock (X)','따라 휘기':'Pull','축으로 휘기':'Hinge',
 '끼우기':'Insert','끼워 맞춤 설정':'Interlock settings','끼울 조각':'Upper piece',
 '끼움 풀기':'Release','모두 풀기':'Release all',
 '이 조각의 끼움만 모두 제거':'Clear every interlock on this piece',
 '선택한 끼움 풀기 (Delete)':'Release selected tab (Delete)',
 '자동 선택':'Auto','아래 조각':'Lower piece','뒤로':'Behind','앞으로':'In front',
 '뒤로 더 넣기':'Push behind','앞으로 꺼내기':'Bring forward',
 '다듬기 초기화':'Reset brush edits','다듬기 붓 크기':'Refine brush size','붓 크기':'Brush size',
 '범위':'Spread','구부리기 범위':'Bend spread','끼움 폭':'Tab width','끼움 깊이':'Tab clearance',
 '이 점도 따라 휘기 적용':'Convert to connected bend',
 '먼저 끝을 아래 조각과 겹치게 놓으세요.':'First move the tip onto the lower piece.',
 '겹친 곳을 문질러 뒤로 더 넣으세요':'Brush the overlap to push it behind',
 '겹친 곳을 문질러 앞으로 꺼내세요':'Brush the overlap to bring it forward',
 '고정할 곳에서 들어 올릴 끝까지 드래그하세요.':'Drag from the pivot to the tip you want to lift.',
 '고정할 곳에서 들어 올릴 끝까지 드래그 · 끝점으로 높이 조절':'Drag from pivot to tip · Drag the tip vertically to lift',
 '종이를 위아래로 끌면 연결된 부분도 따라 휘어요':'Drag up or down to bend the connected paper',
 '겹친 부분만 바뀌어요. [ ] 키로 붓 크기를 바꾸고 빠른 끼움으로 돌아가면 점을 옮길 수 있어요.':'Only the overlap changes. Resize with [ ]. Return to Quick tuck to move the handles.',
 '주황색은 고정점, 파란색은 뒤로 보낼 끝이에요. 위쪽 다듬기에서 경계를 칠해 보세요.':'Orange marks the pivot and blue marks the tucked tip. Use Behind or In front to adjust the seam.',
 '윗조각 안에서 아랫조각까지 끌어 보세요. 끝이 닿지 않으면 원본에서 날개를 복원해요.':'Drag from inside the upper piece onto the lower one. Missing tabs are restored from the print.',
 '고정할 곳에서 끝까지 그으세요. 주황색 점은 축을 옮기고 끝점은 높이를 바꿔요.':'Drag from pivot to tip. Move the orange point to shift the hinge. Drag the tip up or down for height.',
 '위아래로 끌어 높이를 바꿔요. 잘린 틈을 건너뛰지 않고 이어진 종이만 따라 휘어요.':'Drag up or down. The bend follows connected paper around cuts and holes.',
 '따라 휘기로 종이를 위아래로 끌면 연결된 부분도 함께 휘어요. 축으로 휘기는 고정할 곳에서 들어 올릴 끝까지 그으세요. 끝점을 위아래로 끌어 높이를, 점 이동으로 방향을 바꿔요.':'Use Pull to lift connected paper. For a Hinge, drag from the pivot to the free tip. Drag the tip vertically for height or use Move point to change direction.',
 '윗조각에서 고정할 곳을 누르고 아래 조각 뒤로 보낼 끝까지 끌어 보세요. 다듬기의 뒤로 또는 앞으로를 골라 겹친 경계를 칠하세요. 붓 크기는 [ ] 키로 바꿀 수 있어요.':'On the upper piece, drag from the pivot to the tip to tuck behind the lower piece. Brush the seam with Behind or In front. Use [ ] to resize the brush.',
 '윗조각 안에서 아래 조각 위까지 끌어 끼우세요':'Drag from inside the upper piece onto the lower one',
 '주황색 점은 고정하고 파란색 끝만 아래 조각 뒤로 넣어요. 두 점을 끌어 위치를 바꾸세요.':'The orange pivot stays in place. The blue tip slips behind the lower piece. Drag either point to adjust.',
 '고정점에서 끼울 끝까지 끌어 주세요.':'Drag from the pivot to the tip.',
 '아래에 받을 조각이 필요해요.':'Place a receiving piece below this one.',
 '위쪽 조각 안에서 시작해 주세요.':'Start inside the upper piece.',
 '끝을 아래 조각과 겹치게 옮겨 보세요.':'Move the tip over another piece.',
 '끝이 아래층 조각과 겹쳐야 해요.':'Overlap the tip with a lower layer.',
 '선택한 끼우기 삭제 (Delete)':'Remove this tuck (Delete)',
 '끼우기 삭제':'Remove tuck',
 '폭':'Width','깊이':'Depth','구부리기 폭':'Tuck width','구부리기 깊이':'Tuck depth'
},[
 [/^날개 복원 · (.+)$/,(_,name)=>'Restore tab · '+English.text(name)],
 [/^대상 · (.+)$/,(_,name)=>'Target · '+English.text(name)],
 [/^끼운 곳 · (.+)$/,(_,name)=>'Tucked behind · '+English.text(name)]
]);
