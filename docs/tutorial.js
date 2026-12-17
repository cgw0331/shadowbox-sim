'use strict';
// The lesson observes actual cuts, strokes and placements, including undo.
// It never creates a practice document or changes the user's work or tools.
const Tutorial=(()=>{
 const key='firstLesson', samples={
  fox:['여우의 스카프를',455,820],bunny:['토끼의 리본을',510,794],whale:['고래의 지느러미를',425,810]
 };
 let state,note,caption,count,close,ring,target,observer,frame,lastText='',doneTimer;
 const small=()=>matchMedia('(max-width:650px)').matches;
 function raised(l){
  for(let i=(l.ops?.length||0)-1;i>=0;i--){
   const op=l.ops[i];
   if(op.mode==='unpress'&&op.all)return false;
   if(op.mode==='raise'&&(op.all||op.points?.length))return true
  }
  return false
 }
 function highlight(el){
  if(target===el)return;
  target?.classList.remove('lessonTarget');
  target=el;
  target?.classList.add('lessonTarget')
 }
 function stop(){
  if(!state)return;
  state=null;clearTimeout(doneTimer);cancelAnimationFrame(frame);frame=0;
  observer.disconnect();highlight(null);
  byId('hint').classList.remove('teaching');
  note.remove();ring.remove();note.classList.remove('lessonDone');lastText='';
  S.resize()
 }
 function start(){
  if(!current)return;
  stop();
  state={card:current,request:quest,existing:new Set([...S.layers,...S.tray].map(l=>l.id)),piece:S.solo?.id};
  put(key,true);
  const hint=byId('hint');
  hint.appendChild(note);hint.classList.add('teaching');main.appendChild(ring);
  observer.observe(byId('context'),{childList:true});
  observer.observe(main,{attributes:true,attributeFilter:['class']});
  observer.observe(byId('rack'),{attributes:true,attributeFilter:['class']});
  S.resize();sync()
 }
 function sync(){
  if(state&&!frame)frame=requestAnimationFrame(()=>{frame=0;if(state)update()})
 }
 function focusSample(){
  const sample=samples[current.id];
  if(!sample||S.yaw||S.pitch||S.zoom!==1||S.auto||S.explode||main.classList.contains('panel'))return;
  // At the flat home angle all printed layers share the base projection.
  ring.style.left=(S.mx+(sample[1]-S.w/2)*S.fit)+'px';
  ring.style.top=(S.my+(sample[2]-S.h/2)*S.fit)+'px';
  ring.hidden=false
 }
 function step(number,text,selector){
  const el=typeof selector==='string'?document.querySelector(selector):selector;
  highlight(el);
  if(lastText===text)return;
  lastText=text;
  caption.textContent=text;
  count.textContent=number?number+' / 5':'완료';
  note.classList.toggle('lessonDone',!number);
  if(!number)doneTimer=setTimeout(stop,4800)
 }
 function update(){
  // Let design changes, requests and detailed retouching take precedence.
  if(state.card!==current||quest!==state.request)return stop();
  if(note.classList.contains('lessonDone')){if(!S.targetSpread)stop();return}
  ring.hidden=true;
  const onShelf=small()&&main.classList.contains('rackOpen');
  const host=onShelf?byId('rack'):byId('hint');
  if(note.parentNode!==host)host.appendChild(note);
  const all=[...S.tray,...S.layers];
  let piece=all.find(l=>l.id===state.piece);
  if(!piece||S.solo){
   piece=S.solo||all.find(l=>!state.existing.has(l.id));
   state.piece=piece?.id
  }
  if(piece&&!S.solo&&!isTray(piece)&&selected!==piece.id){
   const other=S.layers.find(l=>l.id===selected&&!state.existing.has(l.id));
   if(other){piece=other;state.piece=piece.id}
  }
  if(S.orbit||S.compare)return step(piece?3:1,'편집으로 돌아와 이어가세요','#resumeEdit');
  if(!piece){
   if(S.back)return step(1,'앞면으로 돌아가 조각을 오려요','#flipSide');
   if(tool!=='cut')return step(1,'자동 재단 도구를 골라요','[data-tool="cut"]');
   if(!current.cuts.length){
    if(byId('traceGo')&&!byId('traceGo').disabled)return step(1,'고른 부분을 오려요','#traceGo');
    return step(1,'오리고 싶은 부분을 눌러 골라요')
   }
   if(!sendToTray)return step(1,'선반에 두기를 선택해요','[data-dest="tray"]');
   focusSample();
   return step(1,(samples[current.id]?.[0]||'원하는 부분을')+' 눌러 오려요')
  }
  const tray=isTray(piece);
  if(tray&&!S.solo&&!S.back){
   if(tool==='glue')return step(2,'옮기기 도구로 바꿔요','[data-tool="move"]');
   if(small()&&!onShelf)return step(2,'조각 선반을 열어요','#rackMini');
   if(byId('rack').classList.contains('folded'))return step(2,'조각 선반을 펼쳐요','#foldRack');
   return step(2,'선반의 조각을 눌러 크게 열어요',byId('pieces').querySelectorAll('.piece')[S.tray.indexOf(piece)])
  }
  if(corners.length&&byId('cancelCut'))return step(2,'재단을 마치거나 취소해요','#cancelCut');
  if(ShelfTrim.picking()){
   if(byId('saveKeep'))return step(2,'남길 쪽을 골라 재단을 마쳐요','#saveKeep');
   return step(2,'남길 부분을 골라요')
  }
  const part=Assembly.pick()||piece;
  if(S.back){
   if(!S.solo&&S.rearTarget!==part.id)return step(3,'앞면으로 돌아가 조각을 골라요','#flipSide');
   if(raised(part))return step(4,'앞면으로 돌려 입체감을 확인해요','#flipSide');
   if(modes.press!=='raise')return step(3,'앞면 볼록을 선택해요','[data-mode="raise"]');
   return step(3,'뒷면을 눌러요. 앞면이 솟아올라요')
  }
  if(!raised(part)){
   if(S.solo&&Finder.active())return step(3,'엠보싱 도구를 골라요','[data-tool="press"]');
   if(!S.solo){
    if(tool!=='press')return step(3,'엠보싱 도구를 골라요','[data-tool="press"]');
    if(selected!==part.id)return step(3,'카드 위의 조각을 눌러 볼륨을 넣어요')
   }
   return step(3,'뒷면 버튼으로 조각을 뒤집어요','#flipSide')
  }
  if(S.solo)return tray?step(4,'카드에 올리기를 눌러 겹쳐요','#soloAction'):step(4,'편집을 마치고 카드로 돌아가요','#backToCard');
  if(!S.targetSpread)return step(5,'펼치기로 층 사이를 살펴봐요','#spread');
  step(0,'첫 조각 완성! 평면으로 돌아가 보세요','#flat')
 }
 function init(){
  if(note||typeof window==='undefined'||typeof MutationObserver==='undefined'||!current)return;
  note=document.createElement('div');note.id='introNote';
  note.innerHTML='<div role="status" aria-live="polite" aria-atomic="true"><b><em>첫 작품</em><strong></strong></b><span></span></div><button type="button" title="튜토리얼 건너뛰기" aria-label="튜토리얼 건너뛰기">'+icon('x')+'</button>';
  caption=note.querySelector('span');count=note.querySelector('strong');
  close=note.querySelector('button');close.onclick=stop;
  ring=document.createElement('i');ring.id='introPoint';ring.setAttribute('aria-hidden','true');ring.hidden=true;
  observer=new MutationObserver(sync);
  new ResizeObserver(sync).observe(byId('scene'));
  byId('scene').addEventListener('wheel',sync,{passive:true});
  byId('dock').addEventListener('click',sync);
  if(!LessonGuide.active()&&!get(key,false)&&current.cuts.length&&!S.tray.length&&S.layers.length===current.start.length+1)start()
 }
 function menu(){
  const list=byId('lessons');
  const basic=designs[samples[current?.id]?current.id:'fox'];
  list.innerHTML='<button id="beginLesson" class="lessonCard"><img alt="" draggable="false"><span><small>기초 연습</small><b>첫 작품 튜토리얼</b><span>직접 오리고, 뒷면을 눌러 한 겹 올려 보세요.</span></span><strong>시작하기</strong></button>';
  byId('beginLesson').firstChild.src=basic.src;
  action('beginLesson',async()=>{
   if(loading||gesture||!note)return;
   hide();stop();
   if(current!==basic)await openCard(basic);
   if(current!==basic)return;
   quest=null;updateLetter();
   exitSolo(false);cancelPoints();stopOrbit();flatPose();tool='cut';S.home();render();start()
  });
  LessonGuide.lesson(list,stop)
 }
 return {init,sync,menu}
})();
