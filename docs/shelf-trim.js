'use strict';
// A preview references two sets of disjoint pixel runs. Replace the selected
// paper in place when accepted. Only explicitly saved offcuts need a slot.
const ShelfTrim=(()=>{
 let proposal=null,pin=null,arming=null;
 const active=()=>cuttingPaper()||!!isTray()&&tool==='cut';
 const pending=()=>!!proposal;
 const picking=()=>!!(proposal||arming);
 function sync(){
  const layer=active()?cutPlane():null;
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
  const placed=!isTray()&&l.id!=='base';
  const index=placed?(keepFirst?0:1):(parts[1].area>parts[0].area?1:0);
  proposal={l,m,parts,onCut,rev:l.rev,tool,index,both:placed};
  cancelPoints();S.focusUntil=0;S.anim=null;S.pour=null;
  main.classList.remove('panel','rackOpen');
  if(pin?.id===l.id){
   const index=sideAt(proposal,pin.x,pin.y);
   if(index>=0){proposal.index=index;proposal.both=false}else pin=null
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
 // The backing keeps its dimensions, original artwork and stable layer ID.
 // A reversible mask exposes the desk without painting over the cutout.
 function commitBase(p){
  const {l,m,parts,index,onCut,both}=p;
  if(both&&!capacity())return;
  const removed=new Uint8Array(m.w*m.h).fill(255),runs=parts[index].runs;
  for(let i=0;i<runs.length;i+=2)removed.fill(0,runs[i],runs[i]+runs[i+1]);
  const op={mode:'trim',points:[],radius:1,mask:{x:0,y:0,w:m.w,h:m.h,data:Recut.encode(removed)}};
  let child;
  if(both){
   const n=1+Math.max(0,...Assembly.all().map(a=>a.index||0));
   [child]=Recut.children(l,m,[parts[1-index]],n);
   child.part='cut-'+child.id;child.name='배경 조각 '+n;child.rootName='배경 조각';
   if(onCut)onCut(child)
  }
  proposal=null;pin=null;S.trimView=null;
  edit(()=>{
   (l.ops||=[]).push(op);l.rev=makeid();S.sprites.delete(l.id);
   selected='base';S.hover=null;S.brush=null;S.focusUntil=0;
   if(child){S.tray.unshift(child);trayPick=child.id}
   cancelPoints()
  });
  if(child){newInTray();toast('떼어 낸 조각을 선반에 뒀어요.')}
  sound('cut')
 }
 function confirm(){
  const p=proposal;
  if(!p||p.l!==cutPlane()||p.l.rev!==p.rev||!active()||gesture)return;
  if(p.l.id==='base')commitBase(p);
  else if(p.both)keepBoth();
  else commit()
 }
 function commit(){
  const p=proposal;
  const {l,m,parts,index,onCut}=p;
  // Bake manual sculpting once, then apply automatic pressure to the new contour.
  let input=m;
  if(onCut&&autoEdgeEnabled&&l.ops?.some(o=>o.auto)){
   const manual=l.ops.filter(o=>!o.auto&&['raise','dent','smooth','edge','compress','unpress'].includes(o.mode));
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
   S.sprites.delete(l.id);S.joint=l.id;if(isTray())trayPick=S.solo.id;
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
  if(!active()||(!proposal&&!pin)||!apply(cutPlane().id))return;
  c.save();
  if(proposal){
   const {m,views,index,both}=proposal,discard=views[1-index];
   // Combine the hatch and both borders before projecting so a tilted
   // preview only needs a single extra mesh, even when keeping both pieces.
   const key=scale+':'+(both?'both':index);
   if(proposal.inkKey!==key){
    const ink=surface(m.w,m.h),g=ink.getContext('2d');
    if(!both){
     g.drawImage(discard.canvas,0,0);g.globalCompositeOperation='source-in';
     g.fillStyle='#732a26aa';g.fillRect(0,0,m.w,m.h);
     g.globalCompositeOperation='source-atop';
     g.strokeStyle='#ffc0a0bb';g.lineWidth=3;g.beginPath();
     for(let x=-m.h;x<m.w;x+=15){g.moveTo(x,0);g.lineTo(x+m.h,m.h)}
     g.stroke();g.globalCompositeOperation='source-over'
    }
    g.lineCap='round';g.lineJoin='round';
    for(const keep of (both?views:[views[index]])){
     if(!keep.curve)continue;
     g.lineWidth=3.6/scale;g.strokeStyle='#10453c';g.stroke(keep.curve);
     g.lineWidth=1.9/scale;g.strokeStyle='#9bffcd';g.stroke(keep.curve)
    }
    proposal.inkKey=key;proposal.ink=ink
   }
   c.translate(m.x,m.y);
   S.cutMask(c,S.viewSprites?.get(proposal.l.id)||m,proposal.ink)
  }else if(pin){
   const [x,y]=S.project(S.viewSprites?.get(pin.id)||S.sprite(Assembly.pick()),pin.x,pin.y);
   c.translate(x,y);c.scale(1/scale,1/scale);
   c.beginPath();c.arc(0,0,8,0,TAU);c.fillStyle='#166451';c.fill();c.lineWidth=2;c.strokeStyle='#fcffe6';c.stroke();
   c.beginPath();c.moveTo(-3,0);c.lineTo(-1,2.4);c.lineTo(3.5,-2.3);c.stroke()
  }
  c.restore()
 }
 function properties(box){
  const {index,m,views,both,l}=proposal;
  const info=!both?'빗금 친 부분은 버려요. 다른 쪽을 남기려면 그림이나 미리보기를 누르세요.':
   l.id==='base'?'선택한 쪽은 배경에 남고 다른 쪽은 선반으로 가요.':
   isTray()&&!Assembly.editing()?'두 조각 모두 선반에 남겨요. 편집할 쪽을 고르세요.':'선택한 쪽은 제자리에 남고 다른 쪽은 선반으로 가요.';
  box.innerHTML='<div class="propTitle">'+(both?'기준 조각 고르기':'남길 조각 고르기')+'</div><div class="remainChoices"></div><p>'+info+'</p>';
  views.forEach((v,i)=>{
   const el=document.createElement('button');
   el.setAttribute('aria-pressed',String(i===index));
   el.classList.toggle('saved',both);
   const label=i===index?(both?(l.id==='base'?'배경 카드':'기준 조각'):'남김'):both?'선반':'버림';
   el.innerHTML='<canvas width="200" height="150"></canvas><span>'+icon(i===index?'check':both?'rack':'x')+label+'</span>';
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
   const both=proposal.both;
   const opt=(id,on,name)=>'<button id="'+id+'" class="'+(on?'active':'')+'" aria-pressed="'+on+'">'+name+'</button>';
   ctx.innerHTML='<div class="choice trimChoice">'+opt('keepOne',!both,'선택만 남기기')+opt('keepBoth',both,'둘 다 보관')+'</div>';
   hint.textContent=both?(proposal.l.id==='base'?'배경에 남길 쪽을 누르세요 · 나머지는 선반으로':'기준 조각을 누르세요 · 두 조각 모두 보관해요'):'남길 쪽을 누르세요 · 빗금 친 쪽은 버려요';
   bar.innerHTML='<button id="cancelKeep">취소</button><button id="flipKeep">'+icon('compare')+(both?'기준 조각 바꾸기':'남길 쪽 바꾸기')+'</button><button id="saveKeep">'+icon('check')+'재단 확정</button>';
   const change=value=>{proposal.both=value;choose(proposal.index)};
   action('keepOne',()=>change(false));action('keepBoth',()=>change(true));
   action('flipKeep',()=>choose(1-proposal.index));action('cancelKeep',cancel);action('saveKeep',confirm);
   byId('undo').disabled=false;byId('redo').disabled=true;
   canvas.style.cursor='pointer';return
  }
  if(arming){
   ctx.innerHTML='<div class="choice"><button id="pinCancel">기준점 취소</button></div>';
   action('pinCancel',cancel);hint.textContent='계속 남길 부분의 안쪽을 한 번 찍어 주세요';
   canvas.style.cursor='crosshair';return
  }
  if(!isTray()||corners.length||main.classList.contains('findingAction'))return;
  const choices=ctx.querySelector('.choice');
  if(!choices)return;
  const el=document.createElement('button');el.id='keepPin';el.setAttribute('aria-pressed',String(!!pin));
  el.innerHTML=icon(pin?'check':'center')+'<span>'+(pin?'기준점 해제':'기준점 찍기')+'</span>';
  el.title='기준점이 있는 쪽을 먼저 선택하기';
  el.onclick=togglePin;choices.insertBefore(el,byId('finishCut'));
  if(pin)hint.textContent='기준점이 있는 쪽을 먼저 선택해요'
 }
 function shortcut(k,mod){
  if(!picking())return false;
  if(k==='escape'||(mod&&k==='z')){cancel();return true}
  if(proposal&&(k==='arrowleft'||k==='arrowright')){choose(1-proposal.index);return true}
  return k==='backspace'||k==='delete'||mod&&['d','y'].includes(k)
 }
 return {active,pending,picking,sync,reset,offer,cancel,choose,confirm,tap,context,properties,overlay,shortcut}
})();
