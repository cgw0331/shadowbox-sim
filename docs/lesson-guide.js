'use strict';
const LessonGuide=(()=>{
 const {card,lab,stages}=Lesson, specs=new Map(LessonPattern.map(p=>[p.id,p]));
 let folded=false;
 function deck(box){
  const tag=document.createElement('article');
  tag.className='lessonPicker';
  tag.innerHTML='<img src="art/fox.png" alt="여우 카드"><div><b>여우</b><small>25개 조각 · 7단계 조립</small><div><button id="lessonExample">완성 예시</button><button id="lessonTry">조립 연습</button></div></div>';
  box.before(tag);action('lessonExample',()=>enter(card));action('lessonTry',()=>enter(lab))
 }
 function lesson(list,stop){
  const saved=localCache[lab.id]||get('desk.'+lab.id,null);
  const resume=saved?.layers?.length>1,canReset=resume||saved?.tray?.length===7;
  const el=document.createElement('article');el.className='lessonFeature';
  el.innerHTML='<button class="lessonCard" id="tryFox"><img alt="" draggable="false"><span><small>입체 조립</small><b>별밤의 여우 조립하기</b><span>25개 조각 · 7단계 조립</span></span><strong>'+(resume?'연습 이어하기':'시작하기')+'</strong></button><div><button id="bendFox">얼굴 구부리기</button><button id="seeFox">'+icon('layers')+'완성 예시</button>'+(canReset?'<button id="redoFox">연습 다시 시작</button>':'')+'</div>';
  el.querySelector('img').src=card.src;
  list.prepend(el);
  action('bendFox',async()=>{
   if(gesture||loading)return;
   stop();await enter(card);
   if(current!==card)return;
   const face=Assembly.all().find(p=>p.part==='face');
   if(!face)return outline();
   flatPose();openSolo(Assembly.owner(face));S.joint=face.id;chooseTool('bend')
  });
  action('tryFox',()=>{stop();enter(lab)});
  action('seeFox',()=>{stop();enter(card)});
  action('redoFox',async()=>{
   if(gesture||loading)return;
   stop();await enter(lab);
   if(current===lab)restart()
  })
 }
 function enter(design){
  if(gesture||loading)return;
  if(modal.open)hide();
  folded=false;
  if(current===design){
   exitSolo(false);cancelPoints();tool='move';stopOrbit();render();return
  }
  sound();return openCard(design)
 }
 function active(){return current===card||current===lab}
 // Upgrade the untouched starter shelf from the seven-piece preview.
 // If even one part has been edited, leave the work exactly as saved.
 function untouchedShelf(){
  if(current!==lab||S.layers.length!==1||S.tray.length!==7||S.layers[0].ops?.length||S.layers[0].attached?.length)return false;
  const baseParts=designs.fox.cuts;
  const original=baseParts.map(({id,name},i)=>{
   const l={id,part:id,name,x:0,y:0,hidden:false,gap:[.5,.3,.7,1,.4,.8,.7][i],bond:'black',resin:id==='star'?1:0};
   if(['tail','fox','scarf'].includes(id))l.ops=[
    {mode:'raise',all:true,instant:true,sculpt:true,force:id==='fox' ? .17 : .11,radius:70,points:[]},
    {mode:'edge',all:true,instant:true,sculpt:true,force:.22,radius:9,points:[]}
   ];
   return l
  });
  return JSON.stringify(S.tray)===JSON.stringify(original)
 }
 function opened(){
  if(typeof window!=='undefined'&&window.location?.search){
   const url=new URL(window.location.href);
   if(url.searchParams.has('card')){
    if(active())url.searchParams.set('card',current.id);else url.searchParams.delete('card');
    try{window.history.replaceState(null,'',url)}catch{}
   }
  }
  if(!active())return;
  if(untouchedShelf()){S.tray=starter(lab).tray;trayPick=S.tray[0].id}
  folded=false;
  tool='move';S.yaw=current===card ? .34 : .18;S.pitch=-.115;
  render();reveal()
 }
 // A completed piece can have been trimmed, glued to another one, renamed
 // or manually positioned. Track its original part, never overwrite the edits.
 function pending(){
  const present=new Set(Assembly.flatten(S.layers).map(l=>l.part));
  for(const [i,stage] of stages.entries()){
   const needed=stage.ids.filter(id=>!present.has(id));
   if(needed.length)return {i,stage,needed}
  }
  return null
 }
 function items(ids){
  const tray=Assembly.flatten(S.tray);
  return [...new Set(ids.map(id=>tray.find(l=>l.part===id)).filter(Boolean).map(l=>Assembly.owner(l)))]
 }
 function placeGroup(single=false){
  if(gesture||current!==lab||S.solo)return;
  const step=pending();if(!step)return;
  const {stage}=step,needed=single?step.needed.slice(0,1):step.needed,add=items(needed);
  const missing=needed.filter(id=>!Assembly.flatten(add).some(p=>p.part===id));
  if(missing.length&&!capacity(missing.length))return;
  for(const id of missing)add.push(Lesson.piece(specs.get(id)));
  const rank=l=>LessonPattern.findIndex(p=>p.id===l.part);
  add.sort((a,b)=>rank(a)-rank(b));
  edit(()=>{
   cancelPoints();stopOrbit();S.targetSpread=S.explode=0;
   for(const piece of add){
    const k=S.tray.indexOf(piece);if(k!==-1)S.tray.splice(k,1);
    piece.hidden=false;
    // One-at-a-time practice starts with a loose piece on the card.
    // Don't erase a player's adjustments or an assembled shelf stack.
    if(single&&piece.id===piece.part&&piece.bond==='black'&&!piece.tapedTo&&!piece.attached&&piece.gap===Lesson.piece(specs.get(piece.part)).gap){
     Assembly.loose(piece);Depth.leave(piece)
    }
    const pos=S.layers.findIndex(l=>rank(l)>rank(piece));
    S.layers.splice(pos===-1?S.layers.length:pos,0,piece)
   }
   const focus=add.find(p=>p.part===stage.hero)||add.at(-1);
   selected=focus.id;trayPick=S.tray[0]?.id;pop(focus);
   if(!pending()){S.yaw=.46;S.pitch=-.13}
  });
  byId('pieces').scrollTop=0;reveal();
  sound(pending()?'glue':'finish')
 }
 function restart(){
  const practice=current===lab;
  confirmBox(practice?'조립을 다시 연습할까요?':'완성 예시로 되돌릴까요?',practice?'연습용 조각을 선반에 다시 놓아요. 완성 예시의 편집 내용은 그대로 남아요.':'여우의 25개 조각을 처음 설정으로 복원해요. 실행 취소로 돌아갈 수 있어요.',practice?'다시 연습':'예시 복원',()=>{
   edit(()=>{
    exitSolo(false);cancelPoints();flatPose();tool='move';S.home();folded=false;
    restore(starter(current));S.yaw=practice ? .18 : .34;S.pitch=-.115
   });reveal();zoomLabel()
  })
 }
 function sync(){
  const host=byId('lessonLesson'),toggle=byId('lessonSwitch');
  if(!host||!toggle)return;
  const practice=current===lab,showGuide=practice&&!folded&&!S.solo&&!S.back&&!S.orbit&&!S.compare&&tool==='move';
  main.classList.toggle('lessonFlow',showGuide);
  host.hidden=!showGuide;toggle.hidden=!active();
  if(!active())return;
  const resume=practice&&!showGuide;
  const title=resume?'조립 계속':practice?'완성 예시':'조립 연습';
  toggle.textContent=title;toggle.title=title;toggle.setAttribute('aria-label',title);
  toggle.onclick=()=>enter(resume?lab:practice?card:lab);
  if(!showGuide)return;
  const state=pending(),ready=!state;
  const label=ready?'조립 완성':state.stage.title;
  host.innerHTML='<div class="lessonCopy"><div><b>'+(ready?'7 / 7':(state.i+1)+' / 7')+'</b><strong>'+label+'</strong></div><span>'+(ready?'우클릭으로 돌려 보세요. 레이어를 고르면 한 조각씩 편집할 수 있어요.':state.stage.help)+'</span></div>'+
   '<div class="lessonPlace"><button id="lessonApply">'+(ready?'자유 편집':'한 장 올리기')+'</button>'+
   (!ready&&state.needed.length>1?'<button id="lessonBatch">단계 전체</button>':'')+'</div>'+
   '<button id="lessonMore" aria-label="조립 순서와 조각 보기" title="조립 순서와 조각 보기">'+icon('layers')+'</button>';
  action('lessonApply',ready?()=>{folded=true;render()}:()=>placeGroup(true));
  if(!ready){
   byId('lessonApply').title='다음 조각 · '+specs.get(state.needed[0]).name;
   action('lessonBatch',()=>placeGroup())
  }
  action('lessonMore',outline);
  const focus=state?items(state.needed):[];
  for(const [i,el] of [...byId('pieces').querySelectorAll('.piece')].entries())el.classList.toggle('upNext',focus.includes(S.tray[i]));
  byId('hint').querySelector('span').textContent=ready?'완성하기에서 3D 모델을 저장할 수 있어요':'다음은 '+specs.get(state.needed[0]).name+' · 얹은 뒤 T로 테이프 붙이기'
 }
 function outline(){
  const all=Assembly.all(),practice=current===lab;
  show('여우 · 조립 순서','<p class="modalnote">이름을 누르면 구부리기 점을 편집할 수 있어요. 노란색은 선반에 남은 조각이에요.</p><div class="lessonSteps"></div><div class="dialogActions"><button class="secondary" id="lessonReset">'+(practice?'연습 다시 시작':'예시 복원')+'</button><button class="cta" id="lessonReturn">'+(practice?'조립 계속':'작업대로')+'</button></div>');
  const list=byId('content').querySelector('.lessonSteps');
  stages.forEach(({title,ids,help},i)=>{
   const el=document.createElement('section');
   el.innerHTML='<b>'+(i+1)+'　'+title+'</b><p>'+help+'</p><div></div>';list.prepend(el);
  action('bendFox',async()=>{
   if(gesture||loading)return;
   stop();await enter(card);
   if(current!==card)return;
   const face=Assembly.all().find(p=>p.part==='face');
   if(!face)return outline();
   flatPose();openSolo(Assembly.owner(face));S.joint=face.id;chooseTool('bend')
  });
   for(const id of ids){
    const l=all.find(l=>l.part===id),btn=document.createElement('button');
    btn.disabled=!l;btn.textContent=specs.get(id).name;
    if(l){
     if(isTray(Assembly.owner(l)))btn.classList.add('waiting');
     btn.onclick=()=>{
      hide();flatPose();openSolo(Assembly.owner(l));S.joint=l.id;
      if(!Assembly.grouped(S.solo))chooseTool('bend');else render()
     }
    }
    el.lastChild.appendChild(btn)
   }
  });
  action('lessonReset',()=>{hide();restart()});action('lessonReturn',hide)
 }
 function controls(box){
  if(!active()||S.solo||S.back||tool!=='move')return;
  box.insertAdjacentHTML('afterbegin','<button id="lessonIndex">'+icon('layers')+'조립 순서 · 조각별 편집</button>');
  action('lessonIndex',outline);
 }
 return {deck,lesson,opened,active,placeGroup,pending,sync,restart,controls}
})();
