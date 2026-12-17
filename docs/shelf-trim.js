'use strict';
// A preview references two sets of disjoint pixel runs. Replace the selected
// paper in place when accepted. The offcut never consumes a shelf slot.
const ShelfTrim=(()=>{
 let proposal=null,pin=null,arming=null;
 const active=()=>!!isTray()&&(tool==='free'||tool==='cut');
 const pending=()=>!!proposal;
 const picking=()=>!!(proposal||arming);
 function sync(){
  const layer=active()?Assembly.pick():null;
  if(proposal&&(proposal.l!==layer||proposal.tool!==tool||proposal.rev!==layer.rev))proposal=null;
  if(arming&&arming!==layer)arming=null;
  if(pin){
   const m=pin.id===layer?.id?S.sprite(layer):null;
   if(!m||!Pieces.pick(m.tex,pin.x-m.x,pin.y-m.y))pin=null
  }
  if(S.trimView&&S.trimView.id!==layer?.id)S.trimView=null;
  main.classList.toggle('keepPreview',pending());
  main.classList.toggle('shelfCut',active())
 }
 function reset(){proposal=null;arming=null;pin=null;S.trimView=null}
 function cancel(){
  if(!picking())return false;
  proposal=null;arming=null;clearHover();render();return true
 }
 function sideAt(p,x,y){
  const u=Math.floor(x-p.m.x),v=Math.floor(y-p.m.y);
  if(u<0||v<0||u>=p.m.w||v>=p.m.h)return -1;
  const at=v*p.m.w+u;
  return p.parts.findIndex(({runs})=>{
   let lo=0,hi=runs.length/2;
   while(lo<hi){
    const k=(lo+hi)>>1,s=runs[2*k];
    if(at<s)hi=k;else if(at>=s+runs[2*k+1])lo=k+1;else return true
   }
   return false
  })
 }
 function offer(l,parts,onCut,keepFirst){
  const m=S.sprite(l);
  proposal={l,m,parts,onCut,keepFirst,rev:l.rev,tool,index:parts[1].area>parts[0].area?1:0};
  cancelPoints();S.focusUntil=0;S.anim=null;S.pour=null;
  main.classList.remove('panel','rackOpen');
  if(pin?.id===l.id){
   const index=sideAt(proposal,pin.x,pin.y);
   if(index>=0){proposal.index=index;commit();return}
   pin=null
  }
  // Keep texture and hit-testing in the same local coordinates, even for frames.
  const src=MaskTools.fromImage(m);
  proposal.views=parts.map(part=>{
   const mask=new Uint8Array(m.w*m.h);
   for(let j=0;j<part.runs.length;j+=2)mask.fill(255,part.runs[j],part.runs[j]+part.runs[j+1]);
   return MaskTools.showMask(src,mask)
  });
  if(proposal.views.some(v=>!v)){cancel();toast('조각의 가장자리를 가로질러 잘라 주세요.');return}
  render()
 }
 function choose(index){
  if(!proposal||!proposal.parts[index])return;
  proposal.index=index;renderProperties();renderContext();S.request()
 }
 function commit(){
  const p=proposal;
  if(!p||p.l!==Assembly.pick()||p.l.rev!==p.rev||!active()||gesture)return;
  const {l,m,parts,index,onCut}=p;
  // Bake manual sculpting once, then apply automatic pressure to the new contour.
  let input=m;
  if(onCut&&autoEdgeEnabled&&l.ops?.some(o=>o.auto)){
   const manual=l.ops.filter(o=>!o.auto&&['raise','dent','smooth','edge','unpress'].includes(o.mode));
   input={...m,field:(m.seed||manual.length)?EdgeField.build(m.tex,manual,m.seed):null}
  }
  const [piece]=Recut.children(l,input,[parts[index]],1);
  if(onCut)onCut(piece);
  proposal=null;
  edit(()=>{
   // Keep the current shelf slot and assembly links, name, gap and placement.
   if(!S.trimView)S.trimView={id:l.id,x:m.x,y:m.y,w:m.w,h:m.h};
   l.fragment=piece.fragment;l.ops=piece.ops;l.rev=piece.rev;
   for(const key of ['backOps','glaze','edgeStrokes'])if(piece[key])l[key]=piece[key];
   delete l.custom;delete l.frame;
   S.sprites.delete(l.id);S.joint=l.id;trayPick=S.solo.id;
   S.hover=null;S.brush=null;S.focusUntil=0;
   cancelPoints()
  });
  sound('cut')
 }
 function keepBoth(){
  if(!proposal||!capacity())return;
  const {parts,onCut,index}=proposal;proposal=null;pin=null;S.trimView=null;
  splitPiece(parts,index===0,onCut,true)
 }
 function togglePin(){
  if(!active()||proposal||gesture)return;
  if(pin||arming){pin=arming=null}
  else{arming=Assembly.pick();clearHover()}
  main.classList.remove('panel','rackOpen');
  renderProperties();renderContext();S.request()
 }
 function tap([x,y]){
  if(arming){
   const m=S.sprite(arming);
   if(!Pieces.pick(m.tex,x-m.x,y-m.y)){toast('계속 남길 종이 위를 찍어 주세요.');return}
   pin={id:arming.id,x,y};arming=null;renderProperties();renderContext();S.request();sound()
  }else if(proposal){
   const side=sideAt(proposal,x,y);
   if(side>=0){choose(side);sound()}else toast('남길 조각을 누르거나 남길 쪽 바꾸기를 누르세요.')
  }
 }
 function overlay(c,apply,scale){
  if(!active()||(!proposal&&!pin)||!apply(Assembly.pick().id))return;
  c.save();
  if(proposal){
   const {m,views,index}=proposal,discard=views[1-index],keep=views[index];
   if(!discard.tint){
    const tint=surface(m.w,m.h),g=tint.getContext('2d');
    g.drawImage(discard.canvas,0,0);g.globalCompositeOperation='source-in';
    g.fillStyle='#732a26aa';g.fillRect(0,0,m.w,m.h);
    g.globalCompositeOperation='source-atop';
    g.strokeStyle='#ffc0a0bb';g.lineWidth=3;g.beginPath();
    for(let x=-m.h;x<m.w;x+=15){g.moveTo(x,0);g.lineTo(x+m.h,m.h)}
    g.stroke();discard.tint=tint
   }
   c.translate(m.x,m.y);c.drawImage(discard.tint,0,0);
   if(keep.curve){
    if(!keep.border||keep.zoom!==scale){
     keep.border=surface(m.w,m.h);keep.zoom=scale;
     const g=keep.border.getContext('2d');
     g.lineCap='round';g.lineJoin='round';
     g.lineWidth=3.6/scale;g.strokeStyle='#10453c';g.stroke(keep.curve);
     g.lineWidth=1.9/scale;g.strokeStyle='#9bffcd';g.stroke(keep.curve)
    }
    c.drawImage(keep.border,0,0)
   }
  }else if(pin){
   const [x,y]=S.project(S.sprite(Assembly.pick()),pin.x,pin.y);
   c.translate(x,y);c.scale(1/scale,1/scale);
   c.beginPath();c.arc(0,0,8,0,TAU);c.fillStyle='#166451';c.fill();c.lineWidth=2;c.strokeStyle='#fcffe6';c.stroke();
   c.beginPath();c.moveTo(-3,0);c.lineTo(-1,2.4);c.lineTo(3.5,-2.3);c.stroke()
  }
  c.restore()
 }
 function properties(box){
  const {index,m,views}=proposal;
  box.innerHTML='<div class="propTitle">남길 조각 고르기</div><div class="remainChoices"></div><p>빗금 친 부분은 버려요. 다른 쪽을 남기려면 그림이나 미리보기를 누르세요.</p>';
  views.forEach((v,i)=>{
   const el=document.createElement('button');
   el.setAttribute('aria-pressed',String(i===index));
   el.innerHTML='<canvas width="200" height="150"></canvas><span>'+icon(i===index?'check':'x')+(i===index?'남김':'버림')+'</span>';
   el.setAttribute('aria-label',(i+1)+'번 조각 남기기');
   const g=el.firstChild.getContext('2d'),s=Math.min(188/v.w,138/v.h);
   g.translate((200-s*v.w)/2,(150-s*v.h)/2);g.scale(s,s);g.translate(-v.x,-v.y);
   g.drawImage(v.canvas,0,0);g.globalCompositeOperation='source-in';g.drawImage(m.tex,0,0);
   el.onclick=()=>choose(i);
   box.querySelector('.remainChoices').append(el)
  })
 }
 function context(){
  if(!active()||S.orbit||S.compare)return;
  const ctx=byId('context'),bar=byId('soloBar'),hint=byId('hint').querySelector('span');
  if(proposal){
   ctx.innerHTML='<div class="choice trimChoice"><button id="flipKeep">'+icon('compare')+'남길 쪽 바꾸기</button><button id="bothKeep">'+icon('rack')+'둘 다 보관</button></div>';
   hint.textContent='남길 쪽을 누르세요 · 빗금 친 쪽은 버려요';
   bar.innerHTML='<button id="cancelKeep">취소</button><button id="saveKeep">'+icon('check')+'선택만 남기기</button>';
   action('flipKeep',()=>choose(1-proposal.index));action('cancelKeep',cancel);action('saveKeep',commit);action('bothKeep',keepBoth);
   byId('undo').disabled=false;byId('redo').disabled=true;
   canvas.style.cursor='pointer';return
  }
  if(arming){
   ctx.innerHTML='<div class="choice"><button id="pinCancel">기준점 취소</button></div>';
   action('pinCancel',cancel);hint.textContent='계속 남길 부분의 안쪽을 한 번 찍어 주세요';
   canvas.style.cursor='crosshair';return
  }
  if(corners.length||main.classList.contains('findingAction'))return;
  const choices=ctx.querySelector('.choice');
  if(!choices)return;
  const el=document.createElement('button');el.id='keepPin';el.setAttribute('aria-pressed',String(!!pin));
  el.innerHTML=icon(pin?'check':'center')+'<span>'+(pin?'기준점 해제':'기준점 찍기')+'</span>';
  el.title='기준점이 있는 쪽만 자동으로 남기기';
  el.onclick=togglePin;choices.append(el);
  if(pin)hint.textContent='기준점이 있는 쪽만 자동으로 남겨요'
 }
 function shortcut(k,mod){
  if(!picking())return false;
  if(k==='escape'||(mod&&k==='z')){cancel();return true}
  if(proposal&&k==='enter'){commit();return true}
  if(proposal&&(k==='arrowleft'||k==='arrowright')){choose(1-proposal.index);return true}
  return k==='backspace'||k==='delete'||mod&&['d','y'].includes(k)
 }
 return {active,pending,picking,sync,reset,offer,cancel,choose,commit,tap,context,properties,overlay,shortcut}
})();
