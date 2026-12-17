'use strict';
// These exercises use the regular tools and real paper. Their temporary
// documents never enter the designs list, autosave store or artwork gallery.
const Practice=(()=>{
 let original=null,lesson=null,complete=false;
 const active=()=>!!original;
 const part=id=>Assembly.all().find(l=>l.id===id);
 const op=(id,mode)=>part(id)?.ops?.some(o=>o.mode===mode);
 const allPieces=()=>Assembly.all().filter(l=>l.id!=='base');
 const exercises={
  cross:{
   brief:'맞닿은 두 조각 끼우기',
   task:'위 청록색 종이에서 아래 주황색 종이까지 화살표를 따라 끌어 보세요.',
   result:'끼워졌어요. 뒷면으로 돌려 숨은 날개를 확인해 보세요.',
   cues:[['night',430,198],['dawn',618,376]],
   test:()=>op('night','tuck')&&part('dawn')&&Depth.layout([part('dawn'),part('night')]).sprites?.[1]?.tuckTarget
  },
  restore:{
   brief:'오려 낸 눈 되살리기',
   task:'눈 옆의 종이에서 빈 곳까지 문질러 원래 그림을 되살리세요.',
   result:'눈이 돌아왔어요. 실행 취소로 복원 전과 비교해 보세요.',
   piece:'face',cues:[['face',382,572],['face',454,572]],
   test:()=>{
    const l=part('face');if(!l)return false;
    const m=S.sprite(l);
    return [[0,0],[23,0],[-23,0],[0,23],[0,-23]].every(([x,y])=>Pieces.pick(m.tex,450+x-m.x,572+y-m.y))
   }
  },
  cut:{
   task:'여우 목의 스카프를 누르면 조각이 선반에 담겨요.',
   result:'스카프를 오렸어요. 선반에서 눌러 크게 열어 보세요.',
   cues:[['base',455,820]],test:()=>allPieces().some(l=>l.part==='scarf')
  },
  free:{
   task:'귀를 가로질러 선을 긋고 자르기를 눌러 보세요.',
   result:'귀가 잘렸어요. 실행 취소하면 두 조각이 다시 이어져요.',
   piece:'earL',cues:[['earL',260,413],['earL',472,413]],
   test:()=>allPieces().some(l=>l.fragment)
  },
  move:{
   task:'떠 있는 스카프를 여우 목으로 끌어 원래 자리에 맞추세요.',
   result:'스카프가 맞았어요. 방향키로 한 칸씩 옮길 수도 있어요.',
   cues:[['scarf',455,820],['base',455,820]],
   test:()=>{const l=part('scarf');return l&&Math.hypot(l.x,l.y)<18}
  },
  trim:{
   task:'초승달 아래 끝을 살짝 문질러 종이를 깎아 보세요.',
   result:'끝을 다듬었어요. 복원 도구로 다시 채울 수 있어요.',
   piece:'moon',cues:[['moon',245,229],['moon',263,211]],
   test:()=>{
    const l=part('moon');if(!l?.ops?.some(o=>['trim','inside','outside'].includes(o.mode)))return false;
    const m=S.sprite(l),start=Pieces.mapFor(m.source.tex).a;
    return Pieces.mapFor(m.tex).a.some((alpha,i)=>alpha<start[i])
   }
  },
  press:{
   task:'여우 볼을 한 번 눌러 둥글게 솟게 하세요.',
   result:'볼이 올라왔어요. 우클릭으로 기울여 높이를 확인하세요.',
   piece:'face',cues:[['face',459,675]],test:()=>op('face','raise')
  },
  bend:{
   task:'스카프 끝을 잡고 위로 끌어 보세요.',
   result:'끝이 휘었어요. 옆에서 보기로 곡선을 확인하세요.',
   piece:'scarfEnd',cues:[['scarfEnd',369,896],['scarfEnd',369,864]],
   test:()=>part('scarfEnd')?.ops?.some(o=>o.mode==='bend'&&o.height>0)
  },
  paint:{
   task:'빨간 버섯에 밝은 반점을 찍어 보세요.',
   result:'색을 입혔어요. 색 지우기로 붓 자국만 지울 수 있어요.',
   piece:'cap',cues:[['cap',138,1192]],test:()=>op('cap','paint')
  },
  side:{
   tool:'paint',label:'옆면 칠하기',
   task:'옆면 칠하기에서 검은색을 눌러 별의 둘레를 채우세요.',
   result:'옆면에 색을 입혔어요. 주변 색도 눌러 비교해 보세요.',
   piece:'pin',test:()=>part('pin')?.edgeInk==='#000000'
  },
  glue:{
   task:'스카프 위의 별을 눌러 두 조각을 붙이세요.',
   result:'별이 고정됐어요. 오른쪽에서 접착을 풀 수도 있어요.',
   piece:'scarf',cues:[['pin',345,836]],test:()=>part('pin')?.tapedTo==='scarf'
  },
  resin:{
   task:'여우 눈 위에 투명 레진을 한 방울 찍으세요.',
   result:'레진을 올렸어요. 우클릭으로 살짝 돌려 반짝임을 보세요.',
   piece:'face',cues:[['face',448,570]],test:()=>part('face')?.glaze?.some(o=>o.kind>0)
  },
  border:{
   task:'테두리를 열고 창 모양을 선택한 뒤 테두리 겹치기를 누르세요.',
   result:'원본의 가장자리를 한 겹 더 쌓았어요. 펼치기로 살펴보세요.',
   test:()=>allPieces().some(l=>l.frame?.kind==='border')
  },
  frame:{
   task:'프레임을 열고 재질을 고른 뒤 프레임 추가를 누르세요.',
   result:'카드 바깥에 장식을 둘렀어요. 우클릭으로 돌려 보세요.',
   test:()=>allPieces().some(l=>l.frame?.kind==='frame')
  }
 };
 const english={
  cross:['Drag from the teal sheet down onto the orange one, following the arrow.','Interlocked! Flip to the back to see the hidden tab.'],
  restore:['Brush from the paper beside the eye into the hole.','The eye is back. Undo to compare the two shapes.'],
  cut:['Click the scarf around the fox’s neck to cut it out.','Scarf cut! Click it on the shelf to zoom in.'],
  free:['Drag a line across the ear, then press Cut.','Cut made. Undo to join the two halves again.'],
  move:['Drag the loose scarf back onto the fox’s neck.','Aligned! Use the arrow keys to nudge the piece.'],
  trim:['Brush the lower tip of the moon to shave it down.','Trimmed! You can fill it back in with Restore.'],
  press:['Press once on the fox’s cheek to raise it.','Raised! Right-drag to check the height.'],
  bend:['Drag the tip of the scarf upward.','Bent! Check the curve from the side.'],
  paint:['Dab a light spot onto the red mushroom.','Painted! Erase color to remove just your brushwork.'],
  side:['Choose Black in Edge Paint to tint the star’s rim.','Edges painted! Try Match to compare.'],
  glue:['Click the star on the scarf to join the pieces.','Attached! You can release the bond on the right.'],
  resin:['Dab a drop of clear resin on the fox’s eye.','Coated! Right-drag to inspect the shine.'],
  border:['Open Border, pick a window shape and stack the border.','The printed edge is stacked. Spread the layers to see it.'],
  frame:['Open Frame, choose a material and add the frame.','Frame added outside the print. Right-drag to rotate it.']
 };
 for(const [id,item] of Object.entries(exercises)){
  item.id=id;item.tool??=id;
  English.add({[item.task]:english[id][0],[item.result]:english[id][1]})
 }
 English.add({
  '도구별 미니 연습':'Tool practice','연습용 조각으로 해 보세요. 끝내면 내 작업으로 돌아와요.':'Try sample pieces. Exit to return to your project.',
  '맞닿은 두 조각 끼우기':'Join two cut edges','오려 낸 눈 되살리기':'Restore a cutout eye',
  '도구 연습':'Tool practice','연습 다시 하기':'Restart practice','연습 끝내기':'Exit practice',
  '연습 계속하기':'Resume practice','다른 도구 연습':'Practice another tool','연습 조각은 저장되지 않아요.':'Practice pieces are not saved.',
  '청록색 윗조각':'Teal top piece','주황색 아랫조각':'Orange bottom piece',
  '진행 중인 재단을 마치거나 취소한 뒤 연습을 시작하세요.':'Finish or cancel the current cut before practicing.',
  '연습용 그림을 열 수 없어요. 다시 시도해 주세요.':'Could not load the sample. Please try again.',
  '남길 부분을 고르고 재단 확정을 누르세요.':'Choose which part to keep and confirm the cut.',
  '연습을 끝낸 뒤 그림을 불러오세요.':'Exit practice before importing an image.',
  '선택한 연습 도구로 돌아가세요.':'Return to the practice tool.'
 });
 function menu(){
  const list=byId('lessons'),box=document.createElement('section');
  box.id='practiceMenu';
  const canStart=active()||!corners.length&&!Finder.progress()&&!ShelfTrim.picking()&&!S.stroke.length;
  const intro=list.previousElementSibling;
  intro.textContent=canStart?active()?'연습 조각은 저장되지 않아요.':'연습용 조각으로 해 보세요. 끝내면 내 작업으로 돌아와요.':'진행 중인 재단을 마치거나 취소한 뒤 연습을 시작하세요.';
  if(active())byId('ok').textContent='연습 계속하기';
  box.innerHTML='<h3>'+(active()?'다른 도구 연습':'도구별 미니 연습')+'</h3><div></div>';
  for(const item of Object.values(exercises)){
   const b=document.createElement('button'),title=item.label||tools[item.tool];
   b.type='button';b.dataset.practice=item.id;b.disabled=!canStart;
   b.setAttribute('aria-label',title);
   if(lesson===item)b.setAttribute('aria-current','true');
   b.innerHTML=toolArt[item.tool]+'<span><b>'+title+'</b>'+(item.brief?'<small>'+item.brief+'</small>':'')+'</span>'+(item.brief?icon('play'):'');
   b.onclick=()=>start(item);box.lastChild.append(b)
  }
  list.before(box)
 }
 // One continuous original print with two cut pieces. Their edges meet at
 // y=282; the upper fragment initially has no material across that line.
 function strips(){
  const art=surface(720,680),ctx=art.getContext('2d');
  const gradient=(x,y,X,Y,a,b)=>{
   const g=ctx.createLinearGradient(x,y,X,Y);g.addColorStop(0,a);g.addColorStop(1,b);return g
  };
  ctx.fillStyle=gradient(250,45,170,425,'#123c54','#17a595');ctx.fillRect(0,0,art.width,art.height);
  ctx.fillStyle=gradient(540,312,705,560,'#ffbc61','#df593c');ctx.fillRect(525,0,195,680);
  const gold='#fff0b1';
  ctx.fillStyle=gold;ctx.beginPath();ctx.arc(157,154,63,.35,4.94);
  ctx.bezierCurveTo(117,136,154,199,216,176);ctx.fill();
  for(const [x,y,r] of [[88,99,8],[266,185,15],[316,113,11],[183,154,13],[348,219,8],[459,98,11],[616,492,45],[579,436,8],[664,559,14]]){
   ctx.fillStyle=gold;glint(ctx,x,y,r)
  }
  ctx.globalAlpha=.52;ctx.strokeStyle=gold;ctx.lineWidth=2;
  for(let i=0;i<6;i++){
   ctx.beginPath();ctx.moveTo(24,214+i*11);ctx.bezierCurveTo(178,368+i*11,349,20+i*11,540,201+i*11);ctx.stroke()
  }
  for(let i=0;i<40;i++){
   ctx.beginPath();ctx.arc(30+(i*83%470),64+(i*97%191),i%3+1,0,TAU);ctx.fill()
  }
  ctx.globalAlpha=.92;ctx.strokeRect(47,59,458,212);ctx.strokeRect(541,293,154,346);
  return art
 }
 const paper=(id,name)=>({id,part:id,name,x:0,y:0,gap:0,resin:0,hidden:false});
 function sample(item,art){
  const base={...paper('base','배경 카드'),fullBleed:true};
  const state={layers:[base],tray:[],selected:'base',paperMm:.35};
  const piece=id=>paper(id,LessonPattern.find(p=>p.id===id).name);
  function onShelf(l,above){
   if(above)l.attached=[above];
   state.tray=[l];state.solo=state.trayPick=l.id;
   state.joint=(above||l).id;state.soloTool=item.tool
  }
  let design={...designs.fox,start:[],hero:'base',cuts:item.id==='cut'?designs.fox.cuts:LessonPattern};
  if(item.id==='cross'){
   const rect=(id,name,x,y,w,h)=>({id,name,x,y,w,h,d:'M'+x+' '+y+'h'+w+'v'+h+'h-'+w+'Z'});
   const cuts=[rect('night','청록색 윗조각',36,48,480,234),rect('dawn','주황색 아랫조각',530,282,176,368)];
   design={w:art.width,h:art.height,start:[],cuts};
   const [a,b]=cuts.map(({id,name,x,y,w,h})=>({...paper(id,name),fragment:{x,y,w,h,data:Recut.encode(new Uint8Array(w*h).fill(255))}}));
   b.x=-188;onShelf(b,a)
  }else if(item.id==='move'){
   const l=piece('scarf');l.x=162;l.y=-410;state.layers.push(l);state.selected=l.id
  }else if(item.piece){
   const l=piece(item.piece);
   if(item.id==='restore'){
    // A real excised circle, baked into the fragment, not a paint stroke.
    const {x,y,w,h,d}=LessonPattern.find(p=>p.id==='face');
    const cv=surface(w,h),c=cv.getContext('2d'),path=new Path2D(d);
    path.moveTo(484,572);path.arc(450,572,34,0,TAU);c.translate(-x,-y);c.fill(path,'evenodd');
    l.fragment={x,y,w,h,data:Recut.encode(Pieces.mapFor(cv).a)}
   }
   onShelf(l,item.id==='glue'?piece('pin'):null)
  }
  return {design:{...design,title:'도구 연습',id:'practice-'+item.id},state}
 }
 // Switch documents only after the sample image has decoded. Retain the
 // actual layer references, including shelf assemblies and external prints.
 function remember(){
  const view={};
  for(const k of ['layers','tray','solo','single','joint','soloBox','trimView','holds','paperMm','externals','back','rearTogether','rearTarget','customBack','backStyle','roll','yaw','pitch','zoom','pan','explode','targetSpread','auto','orbit','compare'])view[k]=S[k];
  return {current,art:S.art,view,selected,undo,redo,trayPick,tool,glue,resin,modes,sizes,opacity,force,ink,spot,splitMode,lastMode,sendToTray,verticalCut,snapEnabled,autoEdgeEnabled,
   automatic:Interlock.auto(),resumeBend:BendTool.resumeAfterPractice?.(),rackOpen:main.classList.contains('rackOpen'),rackFolded:rack.classList.contains('folded'),scroll:byId('pieces').scrollTop}
 }
 function clear(){
  Tweezers.reset();ShelfTrim.reset();Finder.stop();cancelPoints();flatPose();
  main.classList.remove('rackOpen','panel');byId('toast').classList.remove('show');
  sliderStart=null;space=false;S.focusUntil=0;S.bendHover=null;S.fall=null;S.rawPaper=null
 }
 function stopFile(e){
  if(e.dataTransfer?.types.includes('Files')||e.clipboardData?.files?.length){
   e.preventDefault();e.stopImmediatePropagation();
   if(e.type!=='dragover')toast('연습을 끝낸 뒤 그림을 불러오세요.')
  }
 }
 function mount(){
  Tutorial.stop();
  document.body.classList.add('practiceOn');
  document.querySelector('header .home').insertAdjacentHTML('beforeend','<b id="practiceName"></b>');
  byId('finish').insertAdjacentHTML('beforebegin','<button id="practiceReset" type="button" title="연습 다시 하기" aria-label="연습 다시 하기">'+icon('refresh')+'</button><button id="practiceExit" type="button">'+icon('x')+'연습 끝내기</button>');
  byId('hint').insertAdjacentHTML('beforeend','<div id="practiceHint" role="status" aria-live="polite"><b></b><span></span></div>');
  action('practiceReset',()=>start(lesson));action('practiceExit',exit);
  for(const k of ['dragover','drop','paste'])window.addEventListener(k,stopFile,true)
 }
 async function start(item){
  if(gesture||loading||!current)return;
  loading=true;
  try{
   const art=item.id==='cross'?strips():current.src===designs.fox.src?S.art:await imageLoad(designs.fox.src);
   const {design,state}=sample(item,art);
   if(modal.open)hide();
   if(!original){original=remember();mount()}
   clear();lesson=item;complete=false;
   current=design;undo=[];redo=[];tool=['border','frame'].includes(item.id)?'move':item.tool;
   sendToTray=snapEnabled=true;autoEdgeEnabled=verticalCut=false;lastMode='move';splitMode='line';
   modes={...modes,press:'raise',paint:item.id==='side'?'side':'paint',trim:'trim'};
   sizes={...sizes,trim:12,restore:42,press:64,paint:10,resin:18};
   ink='#fff2d7';opacity=1;force=.74;spot=true;glue=2;resin=1;
   S.load(art,current);updateSnap();
   byId('practiceName').innerHTML=toolArt[item.tool]+'<span>'+(item.label||tools[item.tool])+'</span>';
   if(item.id==='cross')Interlock.reset();
   restore(state);
   if(item.id==='cross'||item.id==='bend'){BendTool.enter();render()}
   if(item.id==='side'){
    S.yaw=.22;S.pitch=-.9;S.request();
    if(byId('togglePanel').offsetWidth)main.classList.add('panel')
   }
   if(item.id==='frame'||item.id==='border')frameDialog(item.id)
  }catch(err){
   console.error(err);if(original)exit();
   if(modal.open)hide();toast('연습용 그림을 열 수 없어요. 다시 시도해 주세요.')
  }finally{loading=false}
 }
 function exit(){
  if(!original||gesture)return;
  const {view,art,rackOpen,rackFolded,scroll,automatic,resumeBend}=original;
  clear();
  for(const k of ['dragover','drop','paste'])window.removeEventListener(k,stopFile,true);
  for(const id of ['practiceName','practiceHint','practiceReset','practiceExit'])byId(id)?.remove();
  document.body.classList.remove('practiceOn');
  ({current,selected,undo,redo,trayPick,tool,glue,resin,modes,sizes,opacity,force,ink,spot,splitMode,lastMode,sendToTray,verticalCut,snapEnabled,autoEdgeEnabled}=original);
  S.load(art,current);Object.assign(S,view);Gravity.reset(view.holds);Reverse.ensure();
  original=lesson=null;complete=false;updateSnap();
  main.classList.toggle('rackOpen',rackOpen);rack.classList.toggle('folded',rackFolded);
  Interlock.reset(automatic);
  if(resumeBend)resumeBend();else if(tool==='bend'||tool==='cross')BendTool.enter();
  render();byId('pieces').scrollTop=scroll
 }
 function sync(){
  if(!lesson)return;
  complete=!!lesson.test();
  const hint=byId('practiceHint');
  hint.classList.toggle('done',complete);
  hint.querySelector('b').innerHTML=complete?icon('check')+'완료':lesson.label||tools[lesson.tool];
  let msg=complete?lesson.result:lesson.task;
  if(!complete&&lesson.id==='free'&&ShelfTrim.pending())msg='남길 부분을 고르고 재단 확정을 누르세요.';
  if(!complete&&lesson.tool!==tool&&!['frame','border'].includes(lesson.id))msg='선택한 연습 도구로 돌아가세요.';
  hint.querySelector('span').textContent=msg
 }
 // Project these marks through the current camera, even at a tilt. They are
 // never drawn on the paper texture, on the back, or into export images.
 function overlay(c){
  if(!lesson?.cues||complete||gesture||tool!==lesson.tool||S.back||S.orbit||S.compare||S.stroke.length||ShelfTrim.picking())return;
  const points=[];
  for(const [id,x,y] of lesson.cues){
   const p=S.ports.get(id),m=S.viewSprites.get(id);if(!p||!m)return;
   const [u,v]=S.project(m,x,y);points.push([p.a*u+p.c*v+p.e,p.d*v+p.f])
  }
  c.save();S.poseCtx(c,S.dpr);
  const [[x,y],end]=points;
  c.translate(x,y);c.lineCap='round';c.lineJoin='round';
  c.shadowColor='#153a38b0';c.shadowBlur=3*S.dpr;
  if(end){
   const dx=end[0]-x,dy=end[1]-y,len=Math.hypot(dx,dy);
   c.rotate(Math.atan2(dy,dx));
   if(len>24){
    c.strokeStyle='#fff9e2';c.lineWidth=3;c.beginPath();c.setLineDash([4,6]);c.moveTo(13,0);c.lineTo(len-4,0);c.stroke();
    c.beginPath();c.setLineDash([]);c.moveTo(len-10,-7);c.lineTo(len,0);c.lineTo(len-10,7);c.stroke()
   }
  }
  c.beginPath();c.arc(0,0,8,0,TAU);c.fillStyle='#ee773f';c.fill();
  c.strokeStyle='#fffee9';c.lineWidth=2.5;c.stroke();
  c.beginPath();c.arc(0,0,2.5,0,TAU);c.fillStyle='#fff';c.fill();c.restore()
 }
 return {active,menu,sync,overlay}
})();
