// The enlarged shelf reuses the working tray. Drag, copy, glue and undo operate
// on the same pieces at both sizes, including an open assembly.
const Rack=(()=>{
 let expand,desk,board,previous,priorIds=new Set(),heights=new Map();
 const enlarged=()=>desk.classList.contains('largeRack');
 function size(open){
  const closing=enlarged()&&!open;
  desk.classList.toggle('largeRack',open);
  if(closing)S.resize();
  expand.setAttribute('aria-expanded',String(open));
  expand.title=open?'조각 선반 줄이기':'조각 선반 크게 보기';
  expand.setAttribute('aria-label',expand.title);
  expand.innerHTML=icon(open?'x':'fit')+(open?'줄이기':'');
  const here=board.querySelector('.chosen');
  if(here&&board.clientHeight){
   const {top,bottom}=here.getBoundingClientRect(),range=board.getBoundingClientRect();
   if(top<range.top||bottom>range.bottom)
    board.scrollTop+=top-range.top
  }
 }
 function init(){
  desk=byId('desk');board=byId('pieces');
  const tray=byId('rack'),fold=byId('foldRack');
  expand=document.createElement('button');expand.id='enlargeRack';expand.className='round';
  expand.setAttribute('aria-controls','pieces');
  tray.querySelector('.rackhead').insertBefore(expand,fold);
  const mock=document.createElement('button');mock.id='mockTray';
  mock.innerHTML=icon('eye')+'가조립';mock.title='원래 위치에 조각을 모아서 미리 보기';mock.onclick=preview;
  tray.insertBefore(mock,byId('rackAction'));
  const tip=document.createElement('p');tip.className='rackTip';
  tip.textContent='누르면 크게 편집하고, 끌어서 순서를 바꿔요.';
  tray.appendChild(tip);
  size(false);
  expand.onclick=()=>{size(!enlarged());sound()};
  fold.addEventListener('click',()=>{if(enlarged())size(false)});
  tray.addEventListener('click',e=>{
   if(enlarged()&&e.target.closest('.piece,.quickJoin,#placePiece'))size(false)
  },true);
  document.addEventListener('pointerdown',e=>{
   if(enlarged()&&!byId('modal').open&&!tray.contains(e.target))size(false)
  },true);
  document.addEventListener('drop',e=>{
   if(enlarged()&&!byId('modal').open&&!tray.contains(e.target))size(false)
  },true);
  document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&enlarged()&&!byId('modal').open){
    e.stopPropagation();e.preventDefault();size(false);expand.focus()
   }
  },true);
  window.addEventListener('resize',()=>{if(enlarged()&&innerWidth<=650)size(false)});
 }
 function sync(){
  if(!expand)init();
  const fresh=current!==previous;
  previous=current;
  if(fresh){priorIds.clear();heights.clear()}
  if(enlarged()&&(fresh||S.back||!S.tray.length))size(false);
  expand.hidden=!S.tray.length;
  const next=new Map();
  board.querySelectorAll('.addCell').forEach((cell,i)=>{
   const l=S.tray[i],thumb=cell.querySelector('canvas');
   if(!l||!thumb)return;
   // Set the bottom of each irregular silhouette on the ledge. A centred
   // square thumbnail alone makes wide pieces appear to float in midair.
   const key=Assembly.members(l).map(p=>[p.id,p.rev,p.hidden,p.x,p.y].join(':')).join('/');
   let seat=heights.get(key);
   if(seat==null){
    const b=Pieces.bounds(thumb);
    seat=b?100*(1-(b.y+b.h)/thumb.height):0
   }
   next.set(key,seat);
   cell.style.setProperty('--seat',seat.toFixed(2)+'%');
   const hash=Array.from(String(l.id)).reduce((a,c)=>(a*33+c.charCodeAt(0))>>>0,7);
   cell.style.setProperty('--lean',((hash%11)-5)*.82+'deg');
   if(!fresh&&!priorIds.has(l.id))cell.classList.add('arrived');
   const button=cell.querySelector('.piece');
   button.addEventListener('dragstart',e=>{
    // Carry only the cutout, leaving its name tag and controls on the shelf.
    if(e.dataTransfer?.setDragImage){
     const r=thumb.getBoundingClientRect();
     e.dataTransfer.setDragImage(thumb,r.width/2,r.height/2)
    }
   });
  });
  heights=next;
  priorIds=new Set(S.tray.map(l=>l.id))
 }
 // Insert from the back of the shelf so a fresh cut normally sits on top.
 // For the mock-up, clone each root first. Depth.insert may also change the
 // reference layer when "다음도 같은 층" is enabled.
 function assemble(layers,chosen){
  let ref=layers.find(l=>l.id===selected)||layers[0];
  for(const l of chosen.slice().reverse()){
   Assembly.loose(l,S.tray.find(p=>p.id===l.id)||l);
   l.hidden=false;Depth.insert(layers,l,ref);ref=l
  }
  return ref
 }
 function blocked(){
  if(S.solo)return '올리려면 먼저 조각 편집을 마쳐 주세요.';
  if(gesture||corners.length||S.stroke.length||Finder.progress()||ShelfTrim.pending())
   return '올리려면 먼저 진행 중인 재단을 마쳐 주세요.';
  return ''
 }
 function apply(chosen){
  if(!chosen.length||blocked()||chosen.some(l=>!S.tray.includes(l)))return;
  hide();size(false);
  edit(()=>{
   stopOrbit();
   S.tray=S.tray.filter(l=>!chosen.includes(l));
   if(!S.tray.some(l=>l.id===trayPick))trayPick=S.tray[0]?.id;
   const top=assemble(S.layers,chosen);
   selected=top.id;tool='move';pop(top)
  });
  reveal();sound('glue');toast(chosen.length+'개를 올렸어요. Ctrl/⌘ Z로 한 번에 되돌려요.')
 }
 function preview(){
  if(!enlarged()||!S.tray.length||S.back||gesture)return;
  const source=S.tray.slice(),reason=blocked(),enabled=new Set(source);
  show('선반 가조립',
   '<div class="mockShelf"><div class="mockMat"><canvas id="mockCanvas" aria-label="조각 배치 미리보기"></canvas></div>'+
   '<div class="mockChecklist"><div><b id="mockCount" aria-live="polite"></b><button id="mockAll"></button></div><div id="mockList"></div></div></div>'+
   '<div class="mockFooter"><label><input id="mockArt" type="checkbox">현재 카드에 겹쳐 보기</label>'+
   '<div class="dialogActions"><button class="secondary" id="mockCancel">닫기</button><button class="cta" id="mockApply"></button></div></div>'+
   '<p class="mockNote" id="mockNote"></p>');
  byId('mockNote').textContent=reason||'체크한 조각만 각 레이어로 올려요. 미리보기는 닫으면 사라져요.';
  const board=byId('mockCanvas'),ctx=board.getContext('2d'),art=byId('mockArt'),all=byId('mockAll'),go=byId('mockApply');
  const b=Assembly.bounds(Assembly.flatten([...S.layers,...source]).filter(l=>!l.hidden));
  const s=Math.min(1000/b.w,1120/b.h);
  board.width=Math.ceil(b.w*s)+52;board.height=Math.ceil(b.h*s)+52;
  const items=source.map(l=>{
   const label=document.createElement('label'),check=document.createElement('input');
   check.type='checkbox';check.checked=true;
   check.onchange=()=>{if(check.checked)enabled.add(l);else enabled.delete(l);update()};
   const image=document.createElement('canvas');image.width=image.height=84;S.thumbnail(l,image);
   const name=document.createElement('span');PieceNames.write(name,l,true);label.title=PieceNames.display(l);
   label.append(check,image,name);byId('mockList').appendChild(label);return check
  });
  function update(){
   const picked=source.filter(l=>enabled.has(l)),n=picked.length;
   byId('mockCount').textContent='선택 '+n+' / '+source.length;
   all.textContent=n===source.length?'전체 해제':'전체 선택';
   go.textContent=n+'개 올리기';go.disabled=!n||!!reason;
   const clone=l=>({...l}),roots=S.layers.map(clone),pieces=picked.map(clone);
   assemble(roots,pieces);
   const visible=Depth.order(Assembly.flatten(roots.filter(l=>!l.hidden)).filter(l=>!l.hidden));
   const {levels,sprites}=Depth.layout(visible),moved=new Set(Assembly.flatten(pieces));
   const bleed=visible.some(l=>S.thinFrame(l.frame));
   ctx.clearRect(0,0,board.width,board.height);
   ctx.save();ctx.translate(26-b.x*s,26-b.y*s);ctx.scale(s,s);
   const clip=Tuck.preview(visible,sprites,levels,l=>art.checked||moved.has(l));
   for(const i of visible.map((_,i)=>i).sort((a,b)=>levels[a]-levels[b])){
    const l=visible[i];if(!art.checked&&!moved.has(l))continue;
    let m=sprites?.[i]||S.sprite(l);if(bleed&&l.id==='base')m=S.framedBase(l,m);
    ctx.save();clip?.(ctx,i);
    ctx.shadowColor=moved.has(l)?'#57361e80':'#57361e50';
    ctx.shadowBlur=5;ctx.shadowOffsetX=1.5;ctx.shadowOffsetY=moved.has(l)?5:2;
    ctx.drawImage(S.shaded(m,l),l.x+m.x,l.y+m.y,m.w,m.h);ctx.restore()
   }
   ctx.restore()
  }
  all.onclick=()=>{
   const on=enabled.size<source.length;enabled.clear();
   items.forEach((check,i)=>{check.checked=on;if(on)enabled.add(source[i])});update()
  };
  art.onchange=update;go.onclick=()=>apply(source.filter(l=>enabled.has(l)));
  byId('mockCancel').onclick=hide;update()
 }
 return {sync}
})();
