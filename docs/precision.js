'use strict';
// Tweezers constrain motion to the selected paper. Travel is in original
// artwork pixels, independent of camera zoom. The loupe never enters exports.
const Tweezers=(()=>{
 let pinned=null,lens,raf=0,focus,timer;
 const paths={arrowleft:[-1,0,'왼쪽'],arrowup:[0,-1,'위'],arrowdown:[0,1,'아래'],arrowright:[1,0,'오른쪽']};
 const active=()=>tool==='move'&&!!pinned&&pinned===cur()?.id&&canMove(cur());
 const canMove=l=>!!l&&l!==S.solo&&!l.hidden&&l.id!=='base'&&!Tape.locked(l);
 function hide(){
  clearTimeout(timer);focus=null;
  if(lens)lens.hidden=true
 }
 function reset(){pinned=null;hide()}
 function panel(el){
  if(!active())reset();
  if(S.solo&&!Assembly.editing())return;
  const ready=canMove(cur()),on=active();
  el.innerHTML='<div class="pinRow"><button id="pinTools" aria-pressed="'+on+'" '+(ready?'':'disabled')+'><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8"><path d="M2 22l3-6L15 3a3 3 0 0 1 5 5L7 19l-4 3M18 6 5 19"/></svg>핀셋<i class="switchMark"></i></button><div>'+
   Object.entries(paths).map(([k,[x,y,desc]])=>'<button data-fine="'+k+'" title="'+desc+' 1px" aria-label="'+desc+' 1px" '+(ready?'':'disabled')+' style="--spin:'+(y>0?180:y<0?0:x*90)+'deg">'+icon('up')+'</button>').join('')+'</div></div>'+
   (on?'<div id="pinPos"></div><div class="pinNote">선택한 조각만 ¼ 속도로 움직여요.</div>':'');
  action('pinTools',()=>{
   if(gesture||!canMove(cur()))return;
   if(active())reset();else pinned=cur().id;
   stopOrbit();S.anim=null;S.focusUntil=0;clearHover();renderProperties();renderContext();sound()
  });
  el.querySelectorAll('[data-fine]').forEach(b=>b.onclick=()=>nudge(b.dataset.fine));
  update()
 }
 function update(){
  if(!active())return;
  const l=cur(),panel=byId('pinPos');
  if(!panel)return;
  function fmt(n){n=Math.round(n*10)/10;return (n>0?'+':'')+n}
  panel.textContent='X '+fmt(l.x-(S.solo?.x||0))+' px     Y '+fmt(l.y-(S.solo?.y||0))+' px'
 }
 function center(l){
  const b=Assembly.bounds([l]);
  return [b.x-l.x+b.w/2,b.y-l.y+b.h/2]
 }
 function begin(g,l,x,y){
  g.type='drag';g.fine=true;g.l=l;g.before=snapState();g.plane=S.ports.get(l.id);
  g.initial=[l.x,l.y];g.match=S.atLayer(x,y);
  const near=g.match&&Assembly.members(l).includes(g.match);
  if(!near)g.match=l;
  g.point=near?S.pos(x,y,g.match):center(l);
  S.anim=null;S.hover=null;S.focusUntil=0;
  canvas.style.cursor='grabbing';showLens(g.match,g.point)
 }
 function showLens(l,point,brief=false){
  clearTimeout(timer);focus={l,point};S.request();
  if(!raf)raf=requestAnimationFrame(draw);
  if(brief)timer=setTimeout(hide,780)
 }
 function draw(){
  raf=0;if(!focus||tool!=='move')return;
  const {l,point}=focus,p=S.ports.get(l.id);
  if(!p)return hide();
  if(!lens){
   lens=surface(300,300);lens.id='pinLens';lens.setAttribute('aria-hidden','true');main.appendChild(lens)
  }
  const [u,v]=S.project(S.viewSprites?.get(l.id)||S.sprite(l),...point);
  const [x,y]=S.spin(p.a*u+p.c*v+p.e,p.d*v+p.f);
  const size=S.cw<650?92:136,r=size/2;
  lens.hidden=false;
  lens.style.left=clamp(x+(x>S.mx?-1:1)*(r+32),r+4,S.cw-r-4)+'px';
  lens.style.top=clamp(y-r*.75,r+32,S.ch-r-10)+'px';
  const c=lens.getContext('2d'),s=size*S.dpr/3.5;
  c.fillStyle='#2f655a';c.fillRect(0,0,300,300);
  c.drawImage(canvas,x*S.dpr-s/2,y*S.dpr-s/2,s,s,0,0,300,300);
  c.save();c.translate(150,150);
  for(let i=0;i<4;i++){
   c.beginPath();c.moveTo(12,0);c.lineTo(46,0);
   c.strokeStyle='#102f30ac';c.lineWidth=6;c.stroke();
   c.strokeStyle='#fffbe9';c.lineWidth=2.4;c.stroke();c.rotate(Math.PI/2)
  }
  c.restore()
 }
 function nudge(key,fast=false,repeat=false){
  if(!paths[key]||tool!=='move'||S.auto||S.orbit||S.compare||gesture||!canMove(cur()))return false;
  const l=cur(),[x,y]=S.spinDelta(paths[key][0],paths[key][1],true),step=fast?10:1,old=[l.x,l.y];
  const before=snapState();S.anim=null;S.focusUntil=0;clearHover();
  moveLayer(l,l.x+x*step,l.y+y*step,false,true);
  if(old[0]!==l.x||old[1]!==l.y){
   if(repeat&&undo.length&&!redo.length)save();else commit(before,false);
   byId('undo').disabled=false;byId('redo').disabled=true;
   if(S.solo)renderTray();
   update();HeightBrowser.refresh();showLens(l,center(l),true)
  }
  return true
 }
 function key(e,k){
  if(e.altKey||e.metaKey||e.ctrlKey||['SELECT','INPUT','TEXTAREA'].includes(e.target.tagName)||e.target.isContentEditable)return false;
  return nudge(k,e.shiftKey,e.repeat)
 }
 return {key,panel,nudge,active,reset,hide,begin,drag:g=>{update();showLens(g.match,g.point)}}
})();
