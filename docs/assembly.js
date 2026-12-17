'use strict';
// The first sheet owns an ordered stack. Coordinates on every member stay
// relative to the original artwork, just like independent paper layers.
const Assembly=(()=>{
 const members=l=>l?[l,...(l.attached||[])]:[];
 const flatten=list=>list.flatMap(members);
 const all=()=>flatten([...S.layers,...S.tray]);
 const owner=l=>[...S.layers,...S.tray].find(r=>r===l||r.attached?.includes(l))||l;
 const grouped=l=>!!l?.attached?.length;
 const editing=()=>grouped(S.solo);
 const pick=()=>S.solo?.attached?.find(l=>l.id===S.joint)||S.solo;
 const available=()=>S.tray.filter(l=>l!==S.solo);
 // A loose piece has no mounting surface on the shelf. Its old spacer
 // must not silently appear again on the board. Interior joints, the rim
 // of an assembled frame and all relief belong to the assembly itself.
 const keepMount=new WeakSet();
 const external=l=>l&&!l.tapedTo&&!(Depth.rim(l)&&grouped(l));
 function loose(l,original=l){
  if(external(l)&&!keepMount.has(original))Tape.clear(l)
 }
 function mounting(){
  const l=S.solo;
  if(!isTray(l)||!external(l)||!(l.gap>0)||pick()!==l)return;
  const el=document.createElement('label'),cb=document.createElement('input');
  el.className='shelfSpacing';cb.type='checkbox';cb.checked=keepMount.has(l);
  cb.onchange=()=>{if(cb.checked)keepMount.add(l);else keepMount.delete(l)};
  el.append(cb,'카드에 올릴 때 '+l.gap.toFixed(1)+' mm 간격 유지');
  el.title='끄면 아래에 새 받침을 추가하지 않아요. 묶음 안의 간격은 그대로예요.';
  byId('settings').appendChild(el)
 }
 function translate(root,x,y){
  const dx=x-root.x,dy=y-root.y;
  for(const member of root.attached||[]){member.x+=dx;member.y+=dy}
  root.x=x;root.y=y
 }
 function bounds(list,studio=S){
  let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity;
  for(const l of list){
   const m=studio.sprite(l);
   const box=m.bbox||(m.bbox=Pieces.bounds(m.tex))||{x:0,y:0,w:m.w,h:m.h};
   const u=m.x+box.x+l.x,v=m.y+box.y+l.y;
   x=Math.min(x,u);y=Math.min(y,v);r=Math.max(r,u+box.w);b=Math.max(b,v+box.h)
  }
  return {x,y,w:Math.max(1,r-x),h:Math.max(1,b-y)}
 }
 // Check actual printed pixels. A hole in a frame is not a support.
 function support(list,index,studio=S){
  if(index<=1)return 0;
  const l=list[index],a=studio.sprite(l),ax=l.x+a.x,ay=l.y+a.y;
  for(let i=index-1;i>0;i--){
   const below=list[i],b=studio.sprite(below),bx=below.x+b.x,by=below.y+b.y;
   const x0=Math.max(ax,bx),x1=Math.min(ax+a.w,bx+b.w);
   const y0=Math.max(ay,by),y1=Math.min(ay+a.h,by+b.h);
   if(x1<=x0||y1<=y0)continue;
   const dx=Math.max(1,(x1-x0)/35),dy=Math.max(1,(y1-y0)/35);
   for(let y=y0+dy*.5;y<y1;y+=dy)for(let x=x0+dx*.5;x<x1;x+=dx){
    if(Pieces.pick(a.tex,x-ax,y-ay)&&Pieces.pick(b.tex,x-bx,y-by))return i
   }
  }
  return 0
 }
 function center(l,target){
  const a=bounds([target]),b=bounds([l]);
  translate(l,l.x+(a.x+a.w/2-b.x-b.w/2),l.y+(a.y+a.h/2-b.y-b.h/2))
 }
 function thumbnail(l,canvas,studio){
  const list=Depth.order(members(l).filter((item,i)=>!i||!item.hidden));
  const {levels}=Depth.layout(list,studio),sorted=list.map((_,i)=>i).sort((a,b)=>levels[a]-levels[b]);
  const b=bounds(list,studio),c=canvas.getContext('2d');
  c.clearRect(0,0,canvas.width,canvas.height);
  const scale=Math.min((canvas.width-10)/b.w,(canvas.height-10)/b.h);
  c.save();c.translate((canvas.width-b.w*scale)/2,(canvas.height-b.h*scale)/2);c.scale(scale,scale);
  for(const i of sorted){
   const part=list[i],m=studio.sprite(part);
   if(i){c.shadowColor='#311d12a0';c.shadowBlur=3;c.shadowOffsetY=2}
   c.drawImage(studio.shaded(m,part),m.x+part.x-b.x,m.y+part.y-b.y)
  }
  c.restore()
 }
 function arrange(item,xy,atCenter=false){
  const root=S.solo;
  translate(item,root.x,root.y);
  const a=bounds([root]),b=bounds(members(item));
  if(xy){
   const x=xy[0]+root.x-b.x-b.w/2,y=xy[1]+root.y-b.y-b.h/2;
   if(!snapEnabled||Math.hypot(x,y)*S.unit>10)translate(item,root.x+x,root.y+y)
  }else if(atCenter||b.x+b.w<=a.x||b.x>=a.x+a.w||b.y+b.h<=a.y||b.y>=a.y+a.h)center(item,root)
 }
 function attach(l,xy=null,gap=null,atCenter=false,material=null){
  const root=S.solo;
  if(!root||!l||l===root||!S.tray.includes(l)||gesture)return;
  edit(()=>{
   cancelPoints();stopOrbit();S.anim=null;S.pour=null;
   arrange(l,xy,atCenter);
   S.tray.splice(S.tray.indexOf(l),1);
   if(material!==null)setBond(l,material);
   else if(gap!==null)l.gap=gap;
   else if(tool==='glue')setBond(l,glue);
   l.hidden=false;
   const explicit=material!==null||tool==='glue';
   if(explicit)Tape.seal(l);
   const stack=Depth.order(members(l));delete l.attached;
   Depth.insert(root.attached||=[],l,pick(),0,stack);
   if(explicit&&!Depth.rim(root))Tape.connect(l,material??glue);
   S.joint=l.id;trayPick=isTray(root)?root.id:S.tray[0]?.id;
   main.classList.remove('panel','rackOpen','draggingTray');tool='move';
   S.soloBox=null;S.focusUntil=0;
   if(!xy)S.home();
   highlight(l)
  });
  sound('glue');reveal();toast(l.name+' · '+(l.bond?adhesives[bonds.indexOf(l.bond)]+' ':'')+l.gap.toFixed(1)+' mm로 붙였어요.',1700)
 }
 function detach(l){
  const root=owner(l),index=root?.attached?.indexOf(l)??-1;
  if(index<0)return;
  if(l.tapedTo||Tape.descendants(l).length){Tape.peel(l,true);return}
  edit(()=>{
   cancelPoints();stopOrbit();root.attached.splice(index,1);l.hidden=false;Depth.leave(l);
   if(!root.attached.length)delete root.attached;
   S.tray.unshift(l);trayPick=isTray(root)?root.id:l.id;
   S.focusUntil=0;S.anim=null;S.pour=null;
   if(S.solo===root){
    S.joint=root.attached?.at(-1)?.id||root.id;
    tool=grouped(root)?'move':'free';
    if(!grouped(root))S.explode=S.targetSpread=0;
    S.home()
   }
  });
  sound('cut');newInTray();toast('떼어 낸 조각을 선반에 뒀어요.')
 }
 function shift(l,dir){
  const list=S.solo?.attached,i=list?.indexOf(l)??-1;
  if(i<0||i+dir<0||i+dir>=list.length)return;
  const order=members(S.solo);order.splice(i+1,1);order.splice(i+dir+1,0,l);
  if(!Tape.validOrder(order)){toast('붙어 있는 조각의 순서를 바꾸려면 먼저 접착을 풀어 주세요.');return}
  edit(()=>{list.splice(i,1);list.splice(i+dir,0,l);highlight(l)});sound();reveal()
 }
 function choose(l){
  if(!l||!members(S.solo).includes(l)||gesture)return;
  cancelPoints();S.joint=l.id;highlight(l);
  if(S.single){tool='move';S.home()}
  render();reveal();sound()
 }
 function position(mode){
  if(!S.solo||!grouped(S.solo)||pick()===S.solo||!Tape.canMove(pick()))return;
  edit(()=>{
   const l=pick();
   if(mode==='center')center(l,S.solo);else translate(l,S.solo.x,S.solo.y);
   S.soloBox=null;highlight(l)
  });sound()
 }
 function picker(preselect){
  if(gesture)return;
  const list=available();
  if(!list.length){toast('붙일 조각을 먼저 오려서 선반에 두세요.');return}
  let mat=glue;
  const anchor=S.solo||S.layers[0],selectedPiece=list.includes(preselect);
  show('조각 붙이기','<div class="joinIntro"><canvas width="116" height="116"></canvas><div><small>'+(S.solo?'바탕 조각':'작업 중인 카드')+'</small><b></b></div></div>'+
    '<h3 class="joinLabel">접착 재료</h3><div class="bondOptions">'+bondChoices(mat,'data-bond')+'</div>'+
    '<h3 class="joinLabel">'+(selectedPiece?'이 조각을 누르면 카드에 붙어요':'조각을 누르면 바로 붙어요')+'</h3><div class="joinChoices"></div><p class="modalnote">붙이면 한 묶음으로 움직여요. 먼저 위치를 맞추려면 옮기기에서 선반 조각을 카드로 끌어오세요.</p>');
  const head=modal.querySelector('.joinIntro');
  head.querySelector('b').textContent=S.solo?anchor.name:current.title;S.thumbnail(anchor,head.querySelector('canvas'));
  const refresh=()=>modal.querySelectorAll('[data-bond]').forEach(el=>{
   const active=+el.dataset.bond===mat;
   el.classList.toggle('chosen',active);el.classList.toggle('active',active);el.setAttribute('aria-pressed',String(active))
  });
  modal.querySelectorAll('[data-bond]').forEach(el=>el.onclick=()=>{mat=+el.dataset.bond;refresh();sound()});refresh();
  const box=modal.querySelector('.joinChoices');
  for(const item of selectedPiece?[preselect]:list){
   const button=document.createElement('button');button.className='joinTile';
   button.innerHTML='<canvas width="220" height="175"></canvas><span></span>';
   button.lastChild.textContent=item.name+(grouped(item)?' · '+members(item).length+'겹':'');
   button.title=item.name+' 붙이기';button.setAttribute('aria-label',button.title);
   S.thumbnail(item,button.firstChild);
   button.onclick=()=>{
    hide();glue=mat;
    if(S.solo)attach(item,null,null,false,mat);
    else place(item,null,mat)
   };box.appendChild(button)
  }
 }
 function bar(){
  const here=byId('soloBar');
  if(isTray()){
   const copy=document.createElement('button');copy.id='copyTray';
   const label=grouped(S.solo)?'묶음 복제':'조각 복제';
   copy.innerHTML=icon('copy')+label;copy.title=label+' (Ctrl/⌘ D)';
   copy.onclick=()=>duplicate(S.solo);here.insertBefore(copy,byId('soloAction'))
  }
  const extra=document.createElement('button');extra.id='addPiece';
  extra.innerHTML=icon('plus')+'조각 붙이기';extra.disabled=!available().length;
  extra.title=extra.disabled?'선반에 붙일 조각을 더 준비하세요':'다른 선반 조각 가져오기';
  extra.onclick=picker;here.insertBefore(extra,byId('soloAction'))
 }
 function trayButton(l,button,holder){
  if(grouped(l)){
   const tag=document.createElement('i');tag.className='stackTag';tag.textContent=members(l).length+'겹';button.appendChild(tag)
  }
  const cell=document.createElement('div');cell.className='addCell';
  holder.appendChild(cell);cell.appendChild(button);
  const copy=document.createElement('button');copy.className='quickCopy';
  copy.title=l.name+' 복제';copy.setAttribute('aria-label',copy.title);
  copy.innerHTML=icon('copy');copy.onclick=()=>duplicate(l);cell.appendChild(copy);
  if(!S.solo||l===S.solo)return;
  const add=document.createElement('button');add.className='quickJoin';
  add.setAttribute('aria-label',l.name+' 바로 붙이기');add.title=l.name+' 바로 붙이기';
  add.innerHTML=icon('plus');add.onclick=()=>attach(l);cell.appendChild(add)
 }
 function inspector(){
  const root=S.solo,l=pick(),list=members(root),fixed=l===root;
  const settings=byId('settings'),holder=byId('layers'),old=holder.scrollTop;
  holder.innerHTML='';byId('count').textContent=list.length;
  if(!grouped(root)){
   settings.innerHTML='<div id="partName">'+icon('solo')+'<b></b>'+btn('partDelete','trash','조각 삭제')+'</div>';
   settings.querySelector('b').textContent=root.name;action('partDelete',removeSelected);
   if(tool==='glue'||tool==='move'){
    settings.insertAdjacentHTML('beforeend','<p class="joinTip">이 조각을 바탕으로 쓸 수 있어요. 선반에서 다른 조각을 골라 붙이세요.</p>')
   }
   return
  }
  for(let i=list.length-1;i>=0;i--){
   const part=list[i],row=document.createElement('div');row.className='layer'+(part===l?' picked':'')+(part.hidden?' buried':'');
   row.innerHTML=icon(i?'layers':'lock')+'<canvas class="thumb" width="100" height="100"></canvas><button class="layername"><b></b><small></small></button>';
   row.querySelector('b').textContent=part.name;
   row.querySelector('small').innerHTML=i?bondLabel(part):Depth.rim(part)?'프레임 · 맨 앞':'바탕 · 고정';
   S.thumbnail(part,row.querySelector('canvas'),true);
   row.onclick=()=>choose(part);
   if(i){
    row.insertAdjacentHTML('beforeend',btn('jointEye'+i,part.hidden?'hidden':'eye',part.hidden?'조각 보이기':'조각 숨기기'));
    row.querySelector('.round').onclick=e=>{e.stopPropagation();edit(()=>{part.hidden=!part.hidden})}
   }
   holder.appendChild(row)
  }
  holder.scrollTop=old;
  if(S.single){
   settings.innerHTML='<button id="editStack">'+icon('layers')+'조립 화면으로</button>';
   action('editStack',()=>chooseTool('move'));return
  }
  if(fixed){
   settings.innerHTML='<p class="joinTip">바탕 조각은 고정돼요. 위 목록에서 움직일 조각을 고르세요.</p>';return
  }
  const i=list.indexOf(l);
  settings.innerHTML='<div class="keyline">'+icon('height')+'붙인 높이<strong id="gap"></strong></div>'+
   '<div class="controlRow">'+btn('lower','minus','간격 줄이기')+'<input id="height" aria-label="붙인 높이 mm" type="range" min="0" max="5" step="0.1">'+btn('higher','plus','간격 늘리기')+'</div>'+
   '<div class="bar">'+btn('raise','up','한 층 위로',i===list.length-1)+btn('sink','down','한 층 아래로',i===1)+'<i class="vr"></i><button id="detachPiece">'+icon('rack')+'떼어 선반에</button></div>';
  Depth.controls(l);syncHeight();
  const h=byId('height');
  h.oninput=()=>{if(!sliderStart)sliderStart=snapState();adjust(+h.value)};
  h.onchange=()=>{if(sliderStart){const before=sliderStart;sliderStart=null;commit(before);sound()}};
  action('lower',()=>edit(()=>adjust(l.gap-.1)));action('higher',()=>edit(()=>adjust(l.gap+.1)));
  action('raise',()=>shift(l,1));action('sink',()=>shift(l,-1));action('detachPiece',()=>detach(l))
 }
 return {loose,mounting,members,flatten,all,owner,grouped,editing,pick,available,translate,bounds,support,thumbnail,attach,detach,picker,bar,trayButton,inspector,choose,position}
})();
