'use strict';
// A selection is a temporary stencil, in the selected print's unscaled
// coordinates. Keep its undo history separate until the user inserts it.
const AreaTool=(()=>{
 let enabled=false,state=null,method='lasso',brush=12,automatic=true;
 const active=()=>enabled&&tool==='cross';
 const pending=()=>active()&&!!state?.mask;
 const drafting=()=>active()&&!!(state?.mask||state?.editing);
 const regions=l=>(l?.ops||[]).filter(o=>o.mode==='tuck'&&o.region);
 const leave=()=>{enabled=false;state=null};
 function suspend(){
  const saved=[enabled,state,method,brush,automatic];leave();
  return ()=>{[enabled,state,method,brush,automatic]=saved}
 }
 function sheet(){
  const l=BendTool.target();
  return BendTool.valid(l)?l:null
 }
 function session(){
  const l=sheet();
  if(!l){state=null;return null}
  if(!state||state.l!==l||state.rev!==l.rev){
   const existing=BendTool.chosen(l);
   state={l,rev:l.rev,mask:null,editing:null,history:[],redo:[],restore:false,
    receiver:'',height:existing?.height??.45,feather:existing?.feather??12}
  }
  return state
 }
 function enter(){
  enabled=true;method='lasso';state=null;
  if(Practice.active())automatic=true;
  S.targetSpread=S.explode=0;S.bendHover=null;S.focusUntil=0;
  session()
 }
 function redraw(){
  S.bendHover=null;S.focusUntil=0;
  renderProperties();renderContext();S.request();
  if(typeof Practice!=='undefined'&&Practice.active())Practice.sync()
 }
 function reset(){state=null;method='lasso';redraw()}
 function mode(value){
  if(gesture)return;
  method=value;redraw()
 }
 function restore(value){
  const s=session();if(!s||s.restore===value)return;
  // Turning off expansion really does exclude the missing material.
  const next=!value&&s.mask?clip(s.l,s.mask):s.mask;
  if(s.mask)push(s,next);
  s.restore=value;redraw()
 }
 const snapshot=s=>({mask:s.mask,editing:s.editing,restore:s.restore,receiver:s.receiver});
 function push(s,mask){
  s.history.push(snapshot(s));
  if(s.history.length>20)s.history.shift();
  s.redo=[];s.mask=mask
 }
 function travel(forward=false){
  if(!active()||gesture)return false;
  const s=session();if(!s)return false;
  const from=forward?s.redo:s.history,to=forward?s.history:s.redo;
  if(!from.length)return !!(s.mask||s.editing);
  to.push(snapshot(s));Object.assign(s,from.pop());
  if(!s.mask)method='lasso';
  redraw();return true
 }
 function history(){
  if(!active())return;
  const s=session();
  if(!s)return;
  const u=byId('undo'),r=byId('redo');
  if(u)u.disabled=!s.history.length&&(!!(s.mask||s.editing)||!undo.length);
  if(r)r.disabled=!s.redo.length&&(!!(s.mask||s.editing)||!redo.length)
 }
 const bytes=m=>{const a=new Uint8Array(m.w*m.h);Recut.decode(m.data,a,0,1);return a};
 function pack(x,y,w,h,a){
  let x0=w,x1=-1,y0=h,y1=-1;
  for(let j=0,i=0;j<h;j++)for(let u=0;u<w;u++,i++)if(a[i]){
   if(u<x0)x0=u;if(u>x1)x1=u;if(j<y0)y0=j;if(j>y1)y1=j
  }
  if(x1<0)return null;
  const W=x1-x0+1,H=y1-y0+1,b=new Uint8Array(W*H);
  for(let j=0;j<H;j++){
   const i=(y0+j)*w+x0;b.set(a.subarray(i,i+W),j*W)
  }
  return {x:x+x0,y:y+y0,w:W,h:H,data:Recut.encode(b)}
 }
 function clip(l,mask){
  const {x,y,w,h}=mask,a=bytes(mask),m=S.sprite(l);
  for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
   if(a[k]&&!Pieces.pick(m.tex,x+i,y+j))a[k]=0
  }
  return pack(x,y,w,h,a)
 }
 function all(){
  if(gesture)return;
  const s=session();if(!s){toast('먼저 윗조각을 선택하세요.');return}
  const m=S.sprite(s.l),{w,h,a}=Pieces.mapFor(m.tex);
  const mask=pack(0,0,w,h,a.map(v=>v>=8?255:0));if(!mask)return;
  push(s,mask);method='subtract';redraw()
 }
 function edit(op){
  const s=session();if(!s||!op?.region||!s.l.ops.includes(op))return;
  push(s,op.region);s.editing=op;s.restore=!!op.mask;
  s.height=op.height;s.feather=op.feather??12;s.receiver=op.targetId;
  method='subtract';redraw()
 }
 // Compute once per selection/placement, never while orbiting. Both the
 // inspector and the gesture use the same receiver and actual printable mask.
 function plan(s,list=BendTool.lowerPieces(s.l)){
  if(!s.mask)return null;
  const key=JSON.stringify([s.restore,s.receiver,...[s.l,...list].map(p=>[p.id,p.rev,p.x,p.y])]);
  if(s.cache?.mask!==s.mask||s.cache.key!==key){
   const value=Interlock.planArea(s.l,s.mask,list,s.restore,s.receiver);
   s.cache={key,mask:s.mask,value}
  }
  return s.cache.value
 }
 function advice(s,list){
  if(!list.length)return S.solo?'선반에서 다른 조각을 붙인 뒤 윗조각을 고르세요.':'배경 외에 조각 두 장을 놓고 위쪽 조각을 고르세요.';
  if(s.restore)return '복원할 부분을 윗조각부터 아래 조각까지 이어 그리세요.';
  if(s.receiver)return '아래 조각을 자동 선택으로 바꾸거나 두 조각의 위치를 맞춰 주세요.';
  return '윗조각 끝까지 둘러 그리세요. 틈이 크면 두 조각을 더 가까이 놓으세요.'
 }
 function apply(){
  if(gesture)return false;
  const s=session();if(!s?.mask)return false;
  const {l,editing}=s,list=BendTool.lowerPieces(l),fit=plan(s,list);
  if(!fit){
   if(!Practice.active())toast(advice(s,list),3100);
   return false
  }
  const before=snapState();
  const op=Interlock.area(l,editing,fit.mask,fit.lower,{height:s.height,feather:s.feather,restore:fit.restore});
  if(!op)return false;
  if(!editing)BendTool.seedSeam(op);
  BendTool.remember(l,op);state=null;method='lasso';
  main.classList.remove('panel');clearHover();commit(before);sound();
  if(!S.solo)reveal();
  return true
 }
 // Draw only the bounded area being edited. The original mask is never
 // resampled through a screen capture or expanded into a bounding box.
 function draw(g){
  const {l,points,action,radius:r}=g,s=session();
  if(!s||s.l!==l)return;
  const loop=g.loop;
  if(loop&&points.length<3){toast('끼울 부분을 선으로 둘러 주세요.');return}
  const m=S.sprite(l),paper=s.restore?RestorePaper.stock(l):m;
  if(!paper)return;
  const src=Pieces.mapFor(paper.tex),ox=Math.round(paper.x-m.x),oy=Math.round(paper.y-m.y);
  const prev=action==='replace'?null:s.mask;
  const pad=loop?1:r+1;
  let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity;
  for(const [u,v] of points){x=Math.min(x,u);y=Math.min(y,v);right=Math.max(right,u);bottom=Math.max(bottom,v)}
  x=Math.max(ox,Math.floor(x-pad));y=Math.max(oy,Math.floor(y-pad));
  right=Math.min(ox+src.w,Math.ceil(right+pad));bottom=Math.min(oy+src.h,Math.ceil(bottom+pad));
  if(right<=x||bottom<=y){toast('선택한 조각에 닿게 그려 주세요.');return}
  if(prev){
   x=Math.min(x,prev.x);y=Math.min(y,prev.y);
   right=Math.max(right,prev.x+prev.w);bottom=Math.max(bottom,prev.y+prev.h)
  }
  const w=right-x,h=bottom-y;if(w>2048||h>2048)return;
  const ctx=surface(w,h).getContext('2d');
  ctx.translate(-x,-y);ctx.beginPath();
  if(loop){
   for(const p of points)ctx.lineTo(...p);
   ctx.closePath();ctx.fill('evenodd')
  }else if(points.length===1){
   ctx.arc(...points[0],r,0,TAU);ctx.fill()
  }else{
   ctx.lineWidth=2*r;ctx.lineCap=ctx.lineJoin='round';
   for(const p of points)ctx.lineTo(...p);ctx.stroke()
  }
  const ink=ctx.getImageData(0,0,w,h).data,a=new Uint8Array(w*h);
  if(prev){
   const old=bytes(prev);
   for(let j=0;j<prev.h;j++)a.set(old.subarray(j*prev.w,(j+1)*prev.w),(j+prev.y-y)*w+prev.x-x)
  }
  let touched=false;
  for(let j=0,i=0;j<h;j++)for(let k=0;k<w;k++,i++){
   if(ink[4*i+3]<96)continue;
   const u=k+x-ox,v=j+y-oy;
   if(u<0||v<0||u>=src.w||v>=src.h||src.a[v*src.w+u]<8)continue;
   const value=action==='subtract'?0:255;
   if(a[i]!==value){a[i]=value;touched=true}
  }
  if(!touched){
   if(!prev)toast('선택한 조각에 닿게 그려 주세요.');
   return
  }
  push(s,pack(x,y,w,h,a));if(!s.mask)method='lasso';
  return !!s.mask
 }
 function begin(g,x,y,hit,shift,alt){
  let l=sheet();
  const choose=BendTool.valid(hit)&&hit!==l&&S.ports.has(hit.id)&&!pending()&&
   (!l||BendTool.lowerPieces(hit).length&&(!BendTool.lowerPieces(l).length||
    !Pieces.pick(S.sprite(l).tex,...S.pixel(x,y,l))&&BendTool.lowerPieces(hit).includes(l)));
  if(choose){
   l=hit;BendTool.pickArea(l);state=null;renderLayers()
  }
  const s=session();
  if(!s||!S.ports.has(l.id)){gesture=null;toast('먼저 윗조각을 선택하세요.');return}
  const proj=BendTool.projection(l);
  if(!proj){gesture=null;return}
  const loop=method==='lasso',action=alt?'subtract':shift?'add':loop?'replace':method;
  Object.assign(g,{type:'bend',kind:'area',l,proj,action,loop,radius:brush,points:[S.pixel(x,y,l)]});
  S.anim=null;S.focusUntil=0;S.bendHover=null;S.request()
 }
 function extend(g,x,y){
  const p=S.pixel(x,y,g.l),a=g.points.at(-1);
  if(Math.hypot(p[0]-a[0],p[1]-a[1])>=.55){
   g.points.push(p);S.request()
  }
 }
 // Allow a few pixels of imprecision at the cut edge. Only extend through
 // existing, connected ink to that edge, never across a hole. Hand-edited
 // masks and selections that already have contact are kept pixel-exact.
 function catchEdge(s){
  if(s.restore||plan(s)||!BendTool.lowerPieces(s.l).length)return;
  const m=s.mask,src=bytes(m),paper=Pieces.mapFor(S.sprite(s.l).tex),pad=4;
  const ink=(x,y)=>x>=0&&x<paper.w&&y>=0&&y<paper.h&&paper.a[x+y*paper.w]>=96;
  const w=m.w+pad*2,h=m.h+pad*2,a=new Uint8Array(w*h);
  const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
  let grew=false;
  for(let j=0,k=0;j<m.h;j++)for(let i=0;i<m.w;i++,k++){
   if(src[k]<96)continue;
   const p=i+pad+(j+pad)*w;a[p]=255;
   if(i&&j&&i+1<m.w&&j+1<m.h&&src[k-1]&&src[k+1]&&src[k-m.w]&&src[k+m.w])continue;
   for(const [dx,dy] of dirs){
    if(i+dx>=0&&i+dx<m.w&&j+dy>=0&&j+dy<m.h&&src[k+dx+dy*m.w])continue;
    let d=1;
    while(d<=pad+1&&ink(m.x+i+dx*d,m.y+j+dy*d))d++;
    if(d<2||d>pad+1)continue;
    for(let t=1;t<d;t++)a[p+t*(dx+dy*w)]=255;
    grew=true
   }
  }
  if(!grew)return;
  const candidate={...s,mask:pack(m.x-pad,m.y-pad,w,h,a)};
  if(plan(candidate)){s.mask=candidate.mask;s.cache=candidate.cache}
 }
 function complete(g){
  if(draw(g)&&g.loop&&g.action==='replace'&&automatic&&!state.editing){
   catchEdge(state);
   if(apply())return true
  }
  redraw();return false
 }
 function end(g,x,y){extend(g,x,y);complete(g)}
 function trace(points){
  if(!active()||gesture||!Practice.active())return false;
  state=null;automatic=true;method='lasso';
  const l=sheet();if(!l)return false;
  const m=S.sprite(l);
  return complete({l,loop:true,action:'replace',radius:brush,points:points.map(([x,y])=>[x-m.x,y-m.y])})
 }
 function hover(x,y){
  const l=sheet();
  canvas.style.cursor='crosshair';
  S.bendHover=l&&S.ports.has(l.id)?{l,point:S.pixel(x,y,l)}:null;S.request()
 }
 function hint(){
  const s=session();
  if(!s)return '레이어나 선반에서 윗조각을 고르세요.';
  if(s.mask&&!plan(s))return advice(s,BendTool.lowerPieces(s.l));
  if(s.mask||s.editing||method!=='lasso')return '추가와 빼기로 다듬고 영역 끼우기 또는 Enter를 누르세요';
  return automatic?'윗조각에서 끼울 끝을 둘러 그린 뒤 놓으세요.':'한 가닥을 둘러 그리거나 조각 전체 선택으로 시작하세요'
 }
 const loopIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M7 17C-2 13 3 4 14 4c11 0 10 11 0 13M9 19c-1 3-4 3-5 1"/><ellipse cx="10" cy="17" rx="3.5" ry="2.3"/></svg>';
 function toolbar(){
  const s=session(),draft=s?.mask||s?.editing;
  return (s&&!draft&&BendTool.chosen(s.l)?'':'<button id="areaAll" title="조각 전체 선택" aria-label="조각 전체 선택" '+(s?'':'disabled')+'>'+icon('layers')+'전체 선택</button>')+
   (draft?'<button id="areaApply" '+(plan(s)?'':'disabled')+'>'+icon('check')+'영역 끼우기</button>':
    '<button id="areaAuto" aria-pressed="'+automatic+'" class="'+(automatic?'active':'')+'" title="올가미를 놓으면 바로 끼우기">'+(automatic?icon('check'):'')+'자동 끼우기</button>')
 }
 function bind(){
  action('areaAuto',()=>{if(!gesture){automatic=!automatic;redraw()}});
  action('areaAll',all);action('areaApply',apply);history()
 }
 function size(delta=0){
  if(gesture||!active()||method==='lasso')return;
  brush=clamp(brush+delta,1,100);redraw()
 }
 function shortcut(k,mod,shift){
  if(!active()||gesture)return false;
  if(mod&&k==='a'){all();return true}
  if(mod&&(k==='z'||k==='y'))return travel(k==='y'||shift);
  if(k==='escape'&&(pending()||state?.editing)){reset();return true}
  if(k==='enter'&&pending()){apply();return true}
  if((k==='backspace'||k==='delete')&&pending()){reset();return true}
  if(!mod&&(k==='['||k===']')){size(k===']'?1:-1);return true}
  return false
 }
 function panel(box){
  const s=session(),l=s?.l,list=l?BendTool.lowerPieces(l):[],ops=regions(l);
  const live=l&&!s.mask&&!s.editing&&BendTool.chosen(l);
  const slider=(id,title,max,step,val,min=0)=>'<label class="propSlider">'+title+'<input id="'+id+'" type="range" aria-label="'+title+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+val+'"><output id="'+id+'Out"></output></label>';
  const button=(id,label,svg)=>'<button id="area_'+id+'" class="'+(method===id?'active':'')+'" aria-pressed="'+(method===id)+'">'+svg+label+'</button>';
  const target=l?'<label class="crossSelect">아래 조각<select id="crossTarget"></select></label>':'';
  const title='<div class="bendTitle"><b>자유 영역</b><span id="bendName"></span></div>';
  const editControls=live?'<div class="stencilActions"><button id="editSelection">'+icon('pen')+'영역 수정</button><button id="bendDelete">'+icon('undo')+'끼움 풀기</button></div>':'';
  const fit=s?.mask?plan(s,list):null;
  const instructions=!s?'레이어나 선반에서 윗조각을 고르세요.':
    !list.length||s.mask&&!fit?advice(s,list):
    live?.seam?'경계 폭을 넓히면 더 완만하게 이어져요. 다시 누르면 원래 끼움으로 돌아가요.':
    live?'경계 잇기로 단차를 줄이고 영역 수정으로 모양을 다듬으세요.':
    fit?.extended?'원본 그림에서 짧은 날개를 복원해 아래로 끼워요.':
    s.restore?'윗조각에서 아랫조각까지 이어서 선택하면 그 모양대로 원본을 복원해요.':
    s.mask?'색이 칠해진 부분만 끼워요. 추가와 빼기로 범위를 조절하세요.':
    automatic&&method==='lasso'?'윗조각 끝만 둘러 그리면 바로 아래로 들어가요. 맞닿은 곳은 원본을 조금 복원해요.':
    '오려 둔 윤곽 안에서만 선택돼요. Shift로 더하고 Alt로 뺄 수 있어요.';
  const fine=s?BendTool.options(
    (live?target+'<button class="bendExtra" id="areaAll" aria-label="조각 전체 선택">전체 선택</button>':
      '<label class="tabSwitch"><input type="checkbox" id="areaRestore" '+(s.restore?'checked':'')+'>선택한 곳의 잘린 부분 복원</label>')+
    slider('areaSoft','접힘 폭',100,1,live?live.feather??12:s.feather)+
    slider('areaDepth','깊이',5,.01,((live?live.height:s.height)/15).toFixed(2)),live):'';
  const html=s?
    (ops.length>1&&!s.editing&&!s.mask?'<label class="crossSelect">끼운 영역<select id="areaSaved"></select></label>':'')+
    (live?BendTool.seamControl(live):target+
    '<div class="stencilModes">'+button('lasso','올가미',loopIcon)+button('add','추가',icon('plus'))+button('subtract','빼기',icon('minus'))+'</div>'+
    (method!=='lasso'?slider('areaBrush','붓 크기',100,1,brush,1):''))+
    (s.mask||s.editing?'<div class="stencilActions"><button id="areaCancel">취소</button><button id="areaCommit" '+(fit?'':'disabled')+'>영역 끼우기</button></div>':editControls)+fine:'';
  box.innerHTML=(S.back?Reverse.prefix():'')+title+html+'<p id="bendHelp">'+instructions+'</p>'+
   (Practice.active()?'':'<button id="areaPractice">자유 영역 끼우기 연습</button>')+(S.back?Reverse.controls():'');
  action('areaPractice',()=>{if(!gesture)Practice.freeform()});
  if(S.back){Reverse.bindPanel();box.querySelector('.rearHint')?.remove();byId('rearPick').value=S.rearTarget||''}
  const name=byId('bendName');name.textContent=l?.name||'조각 선택';name.title=name.textContent;
  if(!s)return;
  function option(menu,value,name){
   const o=document.createElement('option');o.value=value;o.textContent=name;menu.append(o)
  }
  BendTool.bindOptions(l,live);
  const saved=byId('areaSaved');
  if(saved&&live){
   ops.forEach((o,i)=>option(saved,i,(i+1)+' · '+(list.find(p=>p.id===o.targetId)?.name||'—')));
   saved.value=String(ops.indexOf(live));
   saved.onchange=()=>{BendTool.remember(l,ops[+saved.value]);reset()}
  }
  const menu=byId('crossTarget');
  const auto=!s.receiver?fit?.lower:null;
  option(menu,'',auto?English.ui('자동 선택')+' · '+auto.name:'자동 선택');
  for(const [i,p] of list.entries())option(menu,p.id,(i+1)+' · '+p.name);
  const id=live?live.targetId:s.receiver;
  menu.value=list.some(p=>p.id===id)?id:'';
  menu.disabled=!!live||!list.length;
  menu.onchange=()=>{s.receiver=menu.value;redraw()};
  for(const key of ['lasso','add','subtract'])action('area_'+key,()=>{
   if(live&&key!=='lasso')edit(live);
   mode(key)
  });
  function range(id,key,unit,scale=1){
   const el=byId(id);if(!el)return;
   const output=byId(id+'Out');
   function read(){
    output.textContent=(scale===1?el.value:(+el.value).toFixed(2))+unit;
    el.style.setProperty('--val',100*(el.value-el.min)/(el.max-el.min)+'%')
   }
   read();let before;
   el.oninput=()=>{
    if(gesture)return;
    read();
    if(!key)brush=+el.value;
    else{
     s[key]=+el.value*scale;
     if(live){
      before||=snapState();live[key]=s[key];l.rev=s.rev=makeid()
     }
    }
    S.request()
   };
   el.onchange=()=>{if(before){const b=before;before=null;commit(b)}}
  }
  range('areaBrush',null,'px');range('areaSoft','feather','px');range('areaDepth','height',' mm',15);
  const toggle=byId('areaRestore');if(toggle)toggle.onchange=()=>restore(toggle.checked);
  action('areaCommit',apply);action('areaCancel',reset);
  if(live){action('editSelection',()=>edit(live));action('bendDelete',()=>BendTool.remove())}
 }
 // Walk the exposed pixel edges once, including holes. The same polylines
 // are reprojected through the paper height field on each camera movement.
 const contours=new WeakMap();
 function lines(m){
  if(contours.has(m))return contours.get(m);
  const {x,y,w,h}=m,a=bytes(m),stride=w+1,edges=new Map();
  const edge=(p,q)=>{
   let targets=edges.get(p);
   if(targets)targets.push(q);else edges.set(p,[q])
  };
  for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
   if(a[k]<8)continue;
   const p=i+j*stride;
   if(!j||a[k-w]<8)edge(p,p+1);
   if(i===w-1||a[k+1]<8)edge(p+1,p+1+stride);
   if(j===h-1||a[k+w]<8)edge(p+1+stride,p+stride);
   if(!i||a[k-1]<8)edge(p+stride,p)
  }
  const paths=[];
  for(const [start] of edges){
   while(edges.has(start)){
    let p=start,prior=0;const line=[];
    do{
     const next=edges.get(p),q=next.pop();
     if(!next.length)edges.delete(p);
     if(q-p!==prior||line.length===0||Math.abs(line.at(-1)-p)>=stride*6||Math.abs(line.at(-1)-p)>=6&&Math.abs(prior)===1)line.push(p);
     prior=q-p;p=q
    }while(p!==start&&edges.has(p));
    if(line.length>2)paths.push(line.map(n=>[n%stride+x,Math.floor(n/stride)+y]))
   }
  }
  contours.set(m,paths);return paths
 }
 function overlay(c){
  const s=session();if(!s)return;
  const l=s.l,g=gesture?.kind==='area'?gesture:null,q=g?.proj||BendTool.projection(l);
  if(!q)return;
  const op=!s.editing&&BendTool.chosen(l);
  const mask=s.mask||(!BendTool.clean(op)&&op?.region);
  const preview=S.bendHover?.l===l?S.bendHover.point:null;
  if(!g&&!mask&&!preview)return;
  c.save();S.poseCtx(c,S.dpr);c.lineCap=c.lineJoin='round';
  const outline=(color,weight)=>{
   c.lineWidth=weight+2;c.strokeStyle='#123633ad';c.stroke();
   c.lineWidth=weight;c.strokeStyle=color;c.stroke()
  };
  if(mask){
   c.beginPath();
   for(const line of lines(mask)){
    c.moveTo(...q.screen(line[0]));
    for(let i=1;i<line.length;i++)c.lineTo(...q.screen(line[i]));
    c.closePath()
   }
   if(s.mask){
    const ready=!!s.cache?.value;
    c.fillStyle=ready?'#41dfc26e':'#ff96765c';c.fill('evenodd');outline(ready?'#eaffeb':'#ffbe96',1.5)
   }
   else{c.setLineDash([5,5]);outline('#eaffeb',1.25);c.setLineDash([])}
  }
  const pts=g?.points;
  if(pts?.length){
   c.beginPath();for(const p of pts)c.lineTo(...q.screen(p));
   if(g.loop){
    outline('#ffefad',1.7);
    if(pts.length>2){
     c.fillStyle=g.action==='subtract'?'#e26b5366':'#4fe7c359';c.fill('evenodd');
     c.beginPath();c.moveTo(...q.screen(pts[0]));c.lineTo(...q.screen(pts.at(-1)));
     c.setLineDash([4,4]);outline('#ffe6a6',1);c.setLineDash([])
    }
   }else{
    c.lineWidth=Math.max(1,2*g.radius*Math.sqrt(Math.abs(q.p.a*q.p.d)));
    c.strokeStyle=g.action==='subtract'?'#ff856d99':'#46dabb99';c.stroke()
   }
  }
  const last=pts?.at(-1)||preview;
  if(last){
   c.beginPath();
   if(method==='lasso')c.arc(...q.screen(last),3,0,TAU);
   else{
    for(let i=0;i<36;i++){
     const angle=TAU*i/36;
     c.lineTo(...q.screen([last[0]+brush*Math.cos(angle),last[1]+brush*Math.sin(angle)]))
    }c.closePath()
   }
   c.fillStyle=method==='subtract'?'#fb724e6e':'#6ef5bd85';c.fill();outline('#fffce8',1.3)
  }
  c.restore()
 }
 return {active,pending,drafting,enter,leave,suspend,all,mode,edit,apply,reset,restore,travel,history,shortcut,begin,extend,end,trace,hover,overlay,hint,toolbar,bind,panel}
})();
English.add({
 '자동 끼우기':'Auto tuck','올가미를 놓으면 바로 끼우기':'Tuck on lasso release',
 '자유 영역 끼우기 연습':'Practice freeform tuck',
 '윗조각에서 끼울 끝을 둘러 그린 뒤 놓으세요.':'Outline a tip on the upper piece and release.',
 '윗조각 끝만 둘러 그리면 바로 아래로 들어가요. 맞닿은 곳은 원본을 조금 복원해요.':'Lasso the upper tip to tuck it. If the edges meet, a short tab is restored from the original print.',
 '윗조각 끝까지 둘러 그리세요. 틈이 크면 두 조각을 더 가까이 놓으세요.':'Include the cut edge of the upper piece. If there is a wide gap, move the pieces closer.',
 '복원할 부분을 윗조각부터 아래 조각까지 이어 그리세요.':'Draw the restored tab from the upper piece onto the lower one.',
 '아래 조각을 자동 선택으로 바꾸거나 두 조각의 위치를 맞춰 주세요.':'Choose Auto for the lower piece or bring the two pieces closer.',
 '선반에서 다른 조각을 붙인 뒤 윗조각을 고르세요.':'Attach another piece on the shelf, then select the upper one.',
 '배경 외에 조각 두 장을 놓고 위쪽 조각을 고르세요.':'Place two pieces above the background and select the upper one.',
 '원본 그림에서 짧은 날개를 복원해 아래로 끼워요.':'A short tab from the original print will slide behind the lower piece.',
 '빠른 끼움':'Quick tuck','자유 영역':'Freeform','조각 전체 선택':'Select entire piece','전체 선택':'Select all',
 '영역 끼우기':'Tuck selection','영역 숨기기':'Hide selection','영역 표시':'Show selection',
 '추가':'Add','빼기':'Subtract','올가미':'Lasso','접힘 폭':'Fold width','영역 수정':'Edit selection',
 '끼운 영역':'Saved tuck','선택한 곳의 잘린 부분 복원':'Restore cut paper in selection',
 '먼저 윗조각을 선택하세요.':'Select the upper piece first.',
 '끼울 부분을 선으로 둘러 주세요.':'Draw a loop around the part to tuck.',
 '선택한 조각에 닿게 그려 주세요.':'Draw over the selected piece.',
 '추가와 빼기로 다듬고 영역 끼우기 또는 Enter를 누르세요':'Refine with Add or Subtract, then click Tuck selection or press Enter',
 '한 가닥을 둘러 그리거나 조각 전체 선택으로 시작하세요':'Outline a strand or start with Select all',
 '레이어나 선반에서 윗조각을 고르세요.':'Choose the upper piece in Layers or on the shelf.',
 '영역 수정으로 다시 다듬거나 다른 부분을 둘러 그려 끼움을 추가하세요.':'Edit the selection or lasso a different area to add a tuck.',
 '윗조각에서 아랫조각까지 이어서 선택하면 그 모양대로 원본을 복원해요.':'Extend the selection from the upper piece to the lower one to restore the original print inside it.',
 '색이 칠해진 부분만 끼워요. 추가와 빼기로 범위를 조절하세요.':'Only the highlighted area will tuck under. Use Add and Subtract to refine it.',
 '오려 둔 윤곽 안에서만 선택돼요. Shift로 더하고 Alt로 뺄 수 있어요.':'Selection stays inside the cut outline. Hold Shift to add or Alt to subtract.',
 '윗조각 끝을 둘러 그린 뒤 놓으면 아래 조각을 찾아 자동으로 끼워요. 전체 선택이나 영역 수정으로 모양을 다듬을 수도 있어요.':'Outline the upper tip and release to tuck it behind the piece underneath. Use Select all or Edit selection to refine the shape.'
});
