'use strict';
// These exercises use the regular tools and real paper. Their temporary
// documents never enter the designs list, autosave store or artwork gallery.
const Practice=(()=>{
 let original=null,lesson=null,complete=false;
 const active=()=>!!original;
 const part=id=>Assembly.all().find(l=>l.id===id);
 const op=(id,mode)=>part(id)?.ops?.some(o=>o.mode===mode);
 const allPieces=()=>Assembly.all().filter(l=>l.id!=='base');
 const loop=[[277,155],[235,160],[211,177],[220,198],[233,215],[244,240],[246,266],[242,295],[228,330],[200,362],[199,379],[220,378],[254,368],[289,350],[318,328],[340,296],[352,262],[362,212],[359,187],[344,169],[320,159]];
 // The guide clears the shared edge by four pixels for hand tracing.
 // The lasso clips it to the upper paper's last row at y=281.
 const seam=[[429,213],[394,220],[379,246],[379,286],[479,286],[479,246],[465,222]];
 function tuckedSeam(){
  const upper=part('night'),lower=part('dawn');
  if(!upper||!lower||!upper.ops?.some(o=>o.mode==='tuck'&&o.region&&o.mask&&o.targetId===lower.id))return false;
  return Depth.layout([lower,upper]).sprites?.[1]?.tuckTargetId===lower.id
 }
 function tuckedStrand(){
  const hair=part('fringe'),face=part('cheeks');
  if(!hair||!face||!hair.ops?.some(o=>o.mode==='tuck'&&o.region&&o.targetId===face.id))return false;
  const m=S.sprite(hair);
  // Check the selected, surviving centre curl, not just any new operation.
  // A whole-piece selection leaves the neighboring curls tucked too.
  const valid=hair.ops.some(o=>{
   if(o.mode!=='tuck'||!o.region||o.targetId!==face.id)return false;
   const {x,y,w,h,data}=o.region,alpha=new Uint8Array(w*h);Recut.decode(data,alpha,0,1);
   const selected=(u,v)=>{
    const i=Math.floor(u-m.x-x),j=Math.floor(v-m.y-y);
    return i>=0&&j>=0&&i<w&&j<h&&alpha[i+j*w]>32&&Pieces.pick(m.tex,u-m.x,v-m.y)
   };
   return (selected(288,265)||selected(284,303)||selected(250,341))&&!selected(181,260)&&!selected(402,264)
  });
  return valid&&Depth.layout([face,hair]).sprites?.[1]?.tuckTargetId===face.id
 }
 const strandIcon='<svg viewBox="0 0 56 56" fill="none" stroke="#4c324c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+
  '<path d="M9 15Q26 2 41 13T46 43L34 36L37 20Q29 37 16 34Q21 27 9 15Z" fill="#9b639c"/>'+
  '<path d="M13 11Q46 6 37 31Q32 46 12 49Q29 25 13 11Z" fill="#ed829e"/>'+
  '<path d="M25 15Q37 26 24 40" stroke="#ffddba"/><path d="M17 16C21 42 1 47 9 52C18 57 44 42 41 25Q40 11 17 16Z" stroke-dasharray="2 4"/>'+
  '<circle cx="17" cy="16" r="4" fill="#ffa453"/></svg>';
 const exercises={
  strand:{
   tool:'cross',step:1,art:strandIcon,label:'자유 영역 끼우기',brief:'두 단계로 연습해요. 겹친 앞머리와 끝만 맞닿은 종이를 끼워 보세요.',
   task:'주황 점에서 시작해 점선을 따라 가운데 앞머리만 둘러 그리고 손을 떼세요.',
   result:'가운데 가닥만 얼굴 뒤로 들어갔어요. 이번에는 맞닿은 끝을 끼워 볼까요?',
   cues:loop.map(([x,y])=>['fringe',x,y]),test:tuckedStrand,next:'seam'
  },
  seam:{
   tool:'cross',step:2,label:'자유 영역 끼우기',
   task:'점선을 따라 청록색 끝과 경계선을 함께 둘러 그리세요. 주황색 조각은 자동으로 찾아요.',
   result:'날개가 주황색 뒤로 들어갔어요. 위쪽 경계 잇기를 눌러 보세요.',
   cues:seam.map(([x,y])=>['night',x,y]),test:tuckedSeam
  },
  cross:{
   label:'빠른 끼우기',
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
  strand:['Start at the orange dot. Trace around the middle lock and release.','Only the middle lock is behind the face. Next, try two edges that just touch.'],
  seam:['Trace the teal tip including the seam. The orange sheet is picked automatically.','The tab is behind the orange piece. Try Blend seam at the top.'],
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
  '자유 영역 끼우기':'Freeform tuck','두 단계로 연습해요. 겹친 앞머리와 끝만 맞닿은 종이를 끼워 보세요.':'Two steps. Tuck a lock of hair, then join two edges that just touch.',
  '예시로 끼우기':'Try example','다음 단계':'Next step','내 작업으로':'My project',
  '접힌 단차가 줄었어요. 경계 잇기를 다시 누르면 차이를 볼 수 있어요.':'The join is softer. Toggle Blend seam again to compare.',
  '점선 안쪽을 보면 종이 끝이 경계선을 조금 넘었어요.':'Inside the dotted outline, the paper tab extends just past the seam.',
  '앞면으로 돌리면 점선을 다시 볼 수 있어요.':'Flip to the front to see the guide again.',
  '다시 자유 영역을 선택하고 점선을 따라 그리세요.':'Choose Freeform again and follow the dotted line.',
  '실행 취소한 뒤 가운데 앞머리만 점선을 따라 그려 보세요.':'Undo and trace only the middle lock along the dotted line.',
  '보랏빛 앞머리':'Violet bangs','얼굴':'Face','빠른 끼우기':'Quick tuck',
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
 const canPractice=()=>active()||!corners.length&&!Finder.progress()&&!ShelfTrim.picking()&&!S.stroke.length;
 function freeform(){
  if(!canPractice()){toast('진행 중인 재단을 마치거나 취소한 뒤 연습을 시작하세요.');return}
  return start(exercises.strand)
 }
 function menu(){
  const list=byId('lessons'),box=document.createElement('section');
  box.id='practiceMenu';
  const canStart=canPractice();
  const intro=list.previousElementSibling;
  intro.textContent=canStart?active()?'연습 조각은 저장되지 않아요.':'연습용 조각으로 해 보세요. 끝내면 내 작업으로 돌아와요.':'진행 중인 재단을 마치거나 취소한 뒤 연습을 시작하세요.';
  if(active())byId('ok').textContent='연습 계속하기';
  box.innerHTML='<h3>'+(active()?'다른 도구 연습':'도구별 미니 연습')+'</h3><div></div>';
  for(const item of Object.values(exercises)){
   if(item.step>1)continue;
   const b=document.createElement('button'),title=item.label||tools[item.tool];
   b.type='button';b.dataset.practice=item.id;b.disabled=!canStart;
   b.setAttribute('aria-label',title);
   if(lesson===item||item.next&&lesson?.id===item.next)b.setAttribute('aria-current','true');
   b.innerHTML=(item.art||toolArt[item.tool])+'<span><b>'+title+'</b>'+(item.brief?'<small>'+item.brief+'</small>':'')+'</span>'+(item.brief?icon('play'):'');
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
 // The two pieces come from distinct areas of one print. Once layered,
 // the complete forehead is still underneath each independently cut lock.
 const fringe='M76 470C14 434 10 315 40 253C44 122 164 23 309 34C447 29 562 135 544 286C578 365 553 433 494 487Q503 453 476 408C446 372 466 295 444 244Q439 296 359 314Q393 265 353 206C347 282 327 342 211 368C273 297 253 226 221 189Q226 265 145 308Q163 272 133 239C105 314 140 414 75 490Q79 471 76 470Z';
 const cheeks='M95 343C95 210 156 186 288 186C438 186 485 240 485 343C511 325 541 351 527 387Q518 416 477 414C448 507 356 554 290 554C212 554 123 503 103 414Q64 416 53 384C40 353 66 327 95 343Z';
 function portrait(){
  const art=surface(1160,590),c=art.getContext('2d'),plum='#452a55',gold='#ffe5a1';
  function ramp(y,v,stops){
   const g=c.createLinearGradient(0,y,0,v);
   stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s));return g
  }
  function path(d,fill,line,width){
   const p=new Path2D(d);
   if(fill){c.fillStyle=fill;c.fill(p)}
   if(line){c.lineWidth=width;c.strokeStyle=line;c.stroke(p)}
  }
  function oval(x,y,rx,ry,color){
   c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fillStyle=color;c.fill()
  }
  c.lineCap=c.lineJoin='round';
  c.fillStyle=ramp(38,465,['#5c397c','#b85ba1','#733b7f','#432d62']);c.fillRect(0,0,580,590);
  c.save();c.clip(new Path2D(fringe));
  path('M54 265Q38 138 194 63Q133 112 132 232Q116 316 81 469L48 510ZM332 35Q534 75 525 298C477 223 503 108 332 35','#49275377');
  path('M171 98Q214 101 240 151C228 226 238 286 142 312Q215 240 171 98',ramp(142,288,['#c76baf','#e67d9e','#994882']));
  path('M289 59C385 72 468 175 431 313L350 319Q385 266 329 213Z',ramp(124,319,['#ad5eac','#dc79a6','#803372']));
  path('M147 84Q244 1 315 76C406 172 336 360 204 376C283 268 248 139 147 84',ramp(49,354,['#984994','#fe96a0','#e25d85','#a23e75']));
  path('M214 76Q373 105 302 293C335 155 269 115 214 76M349 87Q422 149 402 246Q391 138 349 87M137 88Q57 150 63 262Q87 150 137 88','#fff3db63');
  path('M191 133Q151 186 171 251M91 162Q40 245 71 374M458 146Q517 228 489 339M272 252Q273 309 237 347',null,'#602f674d',6);
  path('M174 72C235 49 323 88 323 198M352 106Q379 148 371 188M442 116Q487 160 492 237M86 212Q76 254 83 305',null,'#ffbfba99',4);
  path('M96 201C185 41 345 193 468 114M119 186C257 52 339 238 493 143',null,'#fff3b889',2.5);
  path(fringe,null,plum,9);c.restore();
  c.fillStyle=gold;for(const [x,y,r] of [[125,151,25],[157,130,8],[148,177,10],[198,92,7],[443,164,14],[105,186,6]])glint(c,x,y,r);
  c.translate(580,0);c.fillStyle=ramp(195,550,['#fcad6b','#ffd896','#ffe5b7','#ffb774']);c.fillRect(0,0,580,590);
  c.clip(new Path2D(cheeks));path(cheeks,null,'#a9594b',9);
  for(const dir of [1,-1]){
   c.save();c.translate(290,0);c.scale(dir,1);
   oval(210,376,14,22,'#e88469');oval(135,446,38,17,'#f69e7a');
   for(const x of [125,138,151])path('M'+x+' 441l-4 10',null,'#fdd3aa',4);
   path('M64 339Q104 313 135 336',null,'#9f525e',8);
   oval(100,390,33,38,plum);oval(100,391,26,31,ramp(360,424,['#301e4a','#436586','#46acbe']));
   oval(95,382,17,24,'#30223d');oval(88,374,10,10,'#fffcec');oval(111,406,5,5,'#fffbda');
   path('M64 379Q79 341 124 359L148 351L133 372Q111 345 64 379',plum);
   c.restore()
  }
  path('M264 464Q290 485 316 464',null,'#994b4c',7);
  path('M280 436Q288 431 294 436',null,'#d6795e',5);
  c.fillStyle='#fff9db';glint(c,290,265,21);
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
  if(item.id==='strand'){
   const pieceOf=(id,name,outline,offset)=>{
    const w=580,h=590,mask=surface(w,h);
    mask.getContext('2d').fill(new Path2D(outline));
    return {...paper(id,name),x:-offset,fragment:{x:offset,y:0,w,h,data:Recut.encode(Pieces.mapFor(mask).a)}}
   };
   design={w:art.width,h:art.height,start:[],cuts:[]};
   onShelf(pieceOf('cheeks','얼굴',cheeks,580),pieceOf('fringe','보랏빛 앞머리',fringe,0))
  }else if(item.id==='cross'||item.id==='seam'){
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
  byId('hint').insertAdjacentHTML('beforeend','<div id="practiceHint" role="status" aria-live="polite"><b></b><span></span><button id="practiceAct" type="button" hidden></button></div>');
  action('practiceReset',()=>start(lesson));action('practiceExit',exit);action('practiceAct',advance);
  for(const k of ['dragover','drop','paste'])window.addEventListener(k,stopFile,true)
 }
 function advance(){
  if(gesture||loading||!lesson?.step)return;
  if(complete)return lesson.next?start(exercises[lesson.next]):exit();
  // Start the same exercise afresh if the user picked another layer,
  // changed the paper, or left a draft. Trace through the real lasso so
  // Undo, editing the region and checking the back work as usual.
  if(undo.length||AreaTool.pending()||!AreaTool.active()||BendTool.target()?.id!==lesson.cues[0][0]||S.back||S.orbit||S.compare)return start(lesson,true);
  example(lesson)
 }
 function example(item){AreaTool.trace(item.cues.map(([,x,y])=>[x,y]))}
 async function start(item,demo=false){
  if(gesture||loading||!current)return;
  loading=true;
  try{
   const art=item.id==='strand'?portrait():item.tool==='cross'?strips():current.src===designs.fox.src?S.art:await imageLoad(designs.fox.src);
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
   byId('practiceName').innerHTML=(item.art||toolArt[item.tool])+'<span>'+(item.label||tools[item.tool])+'</span>';
   if(item.tool==='cross')Interlock.reset(!item.step);
   restore(state);
   if(item.tool==='cross'||item.id==='bend'){
    BendTool.enter();
    if(item.step)AreaTool.enter();
    render();
    if(demo&&item.step)example(item)
   }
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
  const button=byId('practiceAct');
  button.hidden=!lesson.step;
  if(lesson.step)button.textContent=complete?(lesson.next?'다음 단계':'내 작업으로'):'예시로 끼우기';
  const title=lesson.step?lesson.step+' / 2':complete?'완료':lesson.label||tools[lesson.tool];
  hint.querySelector('b').innerHTML=(complete?icon('check'):'')+title;
  let msg=complete?lesson.result:lesson.task;
  if(complete&&lesson.id==='seam'&&part('night')?.ops?.some(o=>o.mode==='tuck'&&o.seam))msg='접힌 단차가 줄었어요. 경계 잇기를 다시 누르면 차이를 볼 수 있어요.';
  else if(complete&&lesson.id==='seam'&&S.back)msg='점선 안쪽을 보면 종이 끝이 경계선을 조금 넘었어요.';
  if(!complete&&lesson.step){
   if(S.back)msg='앞면으로 돌리면 점선을 다시 볼 수 있어요.';
   else if(!AreaTool.active())msg='다시 자유 영역을 선택하고 점선을 따라 그리세요.';
   else if(AreaTool.pending())msg=AreaTool.hint();
   else if(lesson.id==='strand'&&op('fringe','tuck'))msg='실행 취소한 뒤 가운데 앞머리만 점선을 따라 그려 보세요.'
  }
  if(!complete&&lesson.id==='free'&&ShelfTrim.pending())msg='남길 부분을 고르고 재단 확정을 누르세요.';
  if(!complete&&lesson.tool!==tool&&!['frame','border'].includes(lesson.id))msg='선택한 연습 도구로 돌아가세요.';
  hint.querySelector('span').textContent=msg
 }
 // Project these marks through the current camera, even at a tilt. They are
 // never drawn on the paper texture, on the back, or into export images.
 function overlay(c){
  const guide=lesson?.step;
  if(!lesson?.cues||complete||(guide?!AreaTool.active():gesture)||tool!==lesson.tool||S.back||S.orbit||S.compare||S.stroke.length||ShelfTrim.picking())return;
  const points=[];
  for(const [id,x,y] of lesson.cues){
   const p=S.ports.get(id),m=S.viewSprites.get(id);if(!p||!m)return;
   const [u,v]=S.project(m,x,y);points.push([p.a*u+p.c*v+p.e,p.d*v+p.f])
  }
  c.save();S.poseCtx(c,S.dpr);
  const [[x,y],end]=points;
  c.translate(x,y);c.lineCap='round';c.lineJoin='round';
  c.shadowColor='#153a38b0';c.shadowBlur=3*S.dpr;
  if(guide){
   c.beginPath();
   for(const [u,v] of points)c.lineTo(u-x,v-y);
   c.closePath();
   if(!gesture&&!AreaTool.pending()){c.fillStyle='#ffe78933';c.fill()}
   c.strokeStyle='#36243f70';c.lineWidth=3.5;c.stroke();
   c.strokeStyle='#fff9df';c.lineWidth=2.2;c.setLineDash([4,5]);c.stroke();c.setLineDash([])
  }else if(end){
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
 return {active,menu,sync,overlay,freeform}
})();
