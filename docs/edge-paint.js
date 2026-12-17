'use strict';
// Side colors are stored separately from both prints. The whole visible stack
// can be dyed in one undo step. A brush stroke always stays on one sheet.
const EdgePaint=(()=>{
 let wide=false;
 const active=()=>tool==='paint'&&modes.paint==='side';
 const target=()=>S.back?Reverse.target():cur();
 function visible(){
  if(S.back&&S.rearTarget&&!S.rearTogether)return [target()].filter(Boolean);
  if(S.solo)return Assembly.members(S.solo).filter(l=>l===S.solo||!l.hidden);
  return Assembly.flatten(S.layers.filter(l=>!l.hidden)).filter(l=>!l.hidden)
 }
 const applied=l=>l.edgeInk||l.edgeMatch||l.edgeStrokes?.length||l.edgeSupports;
 const scope=()=>wide&&visible().length>1?visible():[target()].filter(l=>l&&(!l.hidden||S.solo===l));
 function fill(kind){
  if(!active()||gesture||S.flipping)return;
  const list=scope();
  if(!list.length){toast('먼저 보이는 조각을 선택하세요.');return}
  const color=kind==='black'?'#000000':ink;
  const changes=list.filter(l=>kind==='plain'?applied(l):!l.edgeSupports||l.edgeStrokes?.length||
   (kind==='match'?!l.edgeMatch:l.edgeInk!==color||l.edgeMatch));
  if(!changes.length)return;
  edit(()=>{
   for(const l of changes){
    delete l.edgeStrokes;delete l.edgeInk;delete l.edgeMatch;delete l.edgeSupports;
    if(kind!=='plain'){
     l.edgeSupports=true;
     if(kind==='match')l.edgeMatch=true;else l.edgeInk=color
    }
    l.rev=makeid()
   }
   S.focusUntil=0;clearHover()
  });
  sound();toast(kind==='plain'?'종이 옆면을 원래 색으로 되돌렸어요.':kind==='match'?'잘린 곳마다 가까운 그림 색을 입혔어요.':'옆면을 칠했어요. 우클릭으로 돌려 보세요.',1750)
 }
 function tools(){
  const options=visible(),many=options.length>1,all=many&&wide,targets=scope();
  const pressed=k=>targets.length>0&&targets.every(l=>!l.edgeStrokes?.length&&l.edgeSupports&&
    (k==='match'?l.edgeMatch:!l.edgeMatch&&l.edgeInk===(k==='black'?'#000000':ink)));
  return '<section class="edgePanel">'+
   '<div class="edgeHeader"><strong>옆면 칠하기</strong><button id="tiltInk">'+icon('turn')+'옆에서 보기</button></div>'+
   (many?'<div class="edgeScope"><button id="oneEdge" aria-pressed="'+!all+'">선택 조각</button>'+
   '<button id="allEdges" aria-pressed="'+all+'"><span>보이는 전체</span><b>'+options.length+'</b></button></div>':'')+
   '<div class="edgeSummary"><span>'+(all?'전체 적용':'칠할 조각')+'</span><b id="edgeName"></b></div>'+
   '<div class="edgeChips">'+['black','match','custom'].map((kind,i)=>'<button id="edge_'+kind+'" aria-pressed="'+!!pressed(kind)+'"'+
   (targets.length?'':' disabled')+'><i class="dye '+kind+'"'+(i===2?' style="background:'+ink+'"':'')+'></i>'+
   ['검은색','주변 색','내 색'][i]+'</button>').join('')+'</div>'+
   '<div class="edgeReset"><span>전체 둘레에 적용</span><button id="edgeClear" '+(targets.some(applied)?'':'disabled')+'>색 초기화</button></div></section>'
 }
 function bind(){
  const label=byId('edgeName');
  if(!label)return;
  label.textContent=wide&&visible().length>1?'보이는 종이와 받침':target()?.name||'';
  for(const k of ['black','match','custom'])action('edge_'+k,()=>fill(k));
  action('edgeClear',()=>fill('plain'));
  for(const [key,value] of [['allEdges',true],['oneEdge',false]])action(key,()=>{
   if(gesture)return;wide=value;renderProperties()
  });
  action('tiltInk',()=>{
   if(gesture)return;
   stopOrbit();clearHover();S.focusUntil=0;
   S.yaw=.23;S.pitch=-.98;main.classList.remove('panel');render();sound()
  })
 }
 function change(){
  const el=byId('edge_custom');
  if(el){
   el.querySelector('i').style.background=ink;
   el.setAttribute('aria-pressed',String(scope().length>0&&scope().every(l=>l.edgeSupports&&!l.edgeStrokes?.length&&l.edgeInk===ink)))
  }
 }
 function hit(l,x,y){
  if(!l||!S.ports.has(l.id)||l.hidden&&!S.solo)return null;
  return EdgeInk.hit(S,l,x,y,Math.max(6,Math.min(36,sizes.paint*S.unit)))
 }
 function cursor(l,h){
  S.brush=h?{id:l.id,screen:h.screen,r:sizes.paint,color:ink}:null;
  canvas.style.cursor=h?'crosshair':'default';S.request()
 }
 function hover(x,y){
  const l=target();cursor(l,hit(l,x,y))
 }
 function add(g,h){
  if(!h){g.gap=true;return}
  const p=[Math.round(h.x*2)/2,Math.round(h.y*2)/2],prev=g.op?.points.at(-1);
  const d=prev?Math.hypot(prev[0]-p[0],prev[1]-p[1]):Infinity;
  if(d<.6)return;
  // Never bridge a gap between separate contours, e.g. a frame and its window.
  if(!prev||g.gap||d>Math.max(6,sizes.paint*1.7)){
   g.op={points:[],color:ink,radius:sizes.paint,opacity};
   (g.l.edgeStrokes||=[]).push(g.op)
  }
  g.gap=false;g.op.points.push(p);g.dirty=true
 }
 function begin(g,x,y,top){
  const l=target(),h=hit(l,x,y);
  if(!h){
   if(top&&!S.back&&top!==l){
    if(S.solo)S.joint=top.id;else selected=Assembly.owner(top).id;
    wide=false;render();if(!S.solo)reveal()
   }else toast('레이어에서 조각을 고르고 잘린 가장자리를 따라 그려 주세요.',2000);
   return false
  }
  Object.assign(g,{type:'wall',before:snapState(),l,lastTick:performance.now()});
  add(g,h);g.l.rev=makeid();g.dirty=false;cursor(l,h);return true
 }
 function extend(g,x,y,end=false){
  const h=hit(g.l,x,y);add(g,h);
  if(g.dirty&&(end||performance.now()-g.lastTick>42)){
   g.l.rev=makeid();g.lastTick=performance.now();g.dirty=false
  }
  if(end){S.brush=null;commit(g.before);return}
  cursor(g.l,h)
 }
 return {active,tools,fill,bind,change,hover,begin,extend}
})();
English.add({
 '옆면 칠하기':'Paint Edges','검은색':'Black','주변 색':'Match Art','내 색':'My Color',
 '선택 조각':'Selected','보이는 전체':'All Visible','전체 적용':'Fill','칠할 조각':'Target','보이는 종이와 받침':'Paper and spacers',
 '전체 둘레에 적용':'Fill all edges','색 초기화':'Reset Color','직접 칠하기':'Brush Details',
 '잘린 가장자리를 따라 그려요 · 우클릭으로 회전':'Brush the cut edge · Right-drag to rotate',
 '옆면을 칠했어요. 우클릭으로 돌려 보세요.':'Edges painted. Right-drag to inspect them.',
 '종이 옆면을 원래 색으로 되돌렸어요.':'Restored the original paper edges.',
 '잘린 곳마다 가까운 그림 색을 입혔어요.':'Matched each edge to the nearest print color.',
 '먼저 보이는 조각을 선택하세요.':'Select a visible piece first.',
 '레이어에서 조각을 고르고 잘린 가장자리를 따라 그려 주세요.':'Select a layer, then brush along its cut edge.',
 '선택한 조각의 옆면을 따라 그려요. 앞뒷면의 그림은 그대로예요.':'Trace the selected edge. The front and back prints stay intact.',
 '옆면 칠하기에서 검은색, 주변 색, 내 색으로 둘레를 채워요. 가장자리를 따라 그리면 그 부분만 칠해요.':'Use Paint Edges to fill with Black, Match Art or My Color. Brush the outline to color just one section.'
});
