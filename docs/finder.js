'use strict';
// Temporary selections are separate from saved paper. Accepting one creates a
// normal fragment: the shelf, stylus, colouring, splitting and undo all work.
const Finder=(()=>{
 let d=null,worker=null,serial=0,scheduled=0;
 const modes={subject:'피사체',color:'비슷한 색',wire:'자석 올가미',parts:'파츠 추천'};
 const shelfWire=()=>!!S.solo&&tool==='free'&&splitMode==='wire';
 const active=()=>!!current&&(shelfWire()||tool==='cut'&&(!current.cuts.length||!!Assembly.pick()?.external));
 const progress=()=>!!d&&(!!d.preview||d.busy||d.anchors.length>0||d.chosen.length>0);
 function stop(){
  serial++;clearTimeout(scheduled);worker?.terminate();worker=null;d=null;
  main.classList.remove('finding','findingAction')
 }
 function sync(){
  if(!active()){if(d)stop();return}
  const l=Assembly.pick(),source=l?S.sprite(l):null,key=l?source.tex:S.art;
  if(key===d?.key&&d.id===(l?.id||'base')&&d.fromFree===shelfWire())return;
  stop();
  const m=source||{x:0,y:0,w:S.w,h:S.h,tex:surface(S.w,S.h)};
  if(!l)m.tex.getContext('2d',{willReadFrequently:true}).drawImage(S.art,0,0,m.w,m.h);
  const src=MaskTools.fromImage(m);
  d={...src,m,key,id:l?.id||'base',mode:'subject',act:'pick',preview:null,base:null,
    anchors:[],segments:[],next:null,history:[],marks:[],busy:false,seed:null,
    parts:null,batch:false,chosen:[],focus:-1,radius:Math.max(4,Math.round(Math.max(src.w,src.h)/65)),range:{subject:45,color:45,wire:73,parts:50}};
  d.fromFree=shelfWire();
  if(l){d.mode=d.fromFree?'wire':'color';d.range.wire=get('wireStrength',73)}
  main.classList.add('finding')
 }
 function clear(mode=d.mode){
  serial++;clearTimeout(scheduled);
  Object.assign(d,{mode,chosen:[],focus:-1,act:'pick',preview:null,base:null,anchors:[],segments:[],next:null,history:[],seed:null,busy:false,marks:[],pen:null});
  clearHover()
 }
 function update(){
  if(!d)return;
  renderProperties();renderContext();S.request()
 }
 function saveStep(){
  const {preview,act,seed,base,marks,anchors,segments,range}=d;
  d.history.push({chosen:d.chosen,mask:preview?.mask,act,seed,base,marks,anchors,segments,range:{...range}});
  if(d.history.length>10)d.history.shift()
 }
 function back(){
  if(!d||!progress())return false;
  serial++;clearTimeout(scheduled);
  const old=d.history.pop();
  if(!old)clear(d.mode==='parts'&&!d.parts?'subject':d.mode);
  else{
   const {mask,...rest}=old;
   Object.assign(d,rest,{busy:false,pen:null,next:null,preview:mask?MaskTools.showMask(d,mask):null})
  }
  update();return true
 }
 function applyMask(out){
  const view=MaskTools.showMask(d,out);d.busy=false;
  if(!view||view.n<(isTray()?1:8)){
   if(d.history.length){const previous=d.history.pop();const {mask,...rest}=previous;Object.assign(d,rest);d.preview=mask?MaskTools.showMask(d,mask):null}
   else clear();
   toast('영역이 너무 작아요. 다른 곳을 찍거나 비슷한 색을 골라 보세요.',2300)
  }else d.preview=view;
  update()
 }
 function compose(base){
  d.base=base;
  if(!d.marks.length){applyMask(base);return}
  const out=base.slice();
  for(const mark of d.marks)paint(out,mark);
  applyMask(out)
 }
 function analyze(){
  const state=d,id=++serial;
  clearTimeout(scheduled);
  const {rgba,w,h,mode,seed}=state;
  if(!seed)return;
  const {x,y,positive,negative}=seed,range=d.range[mode];
  if(mode==='color'||(mode==='subject'&&d.alpha&&!positive.length&&!negative.length)){
   compose(MaskTools.flood(rgba,w,h,x,y,range,mode==='subject'));return
  }
  function localFind(){
   if(state!==d||serial!==id)return;
   try{
    state.model??=Subject.prepare(rgba,w,h);
    compose(Subject.select(state.model,x,y,range,positive,negative))
   }catch{
    compose(MaskTools.flood(rgba,w,h,x,y,30));
    toast('비슷한 색을 기준으로 선택했어요.')
   }
  }
  d.busy=true;update();
  try{
   const first=!worker;
   if(!worker)worker=new Worker('subject-worker.js');
   worker.onmessage=({data})=>{
    if(state!==d||serial!==id||data.id!==id)return;
    if(data.error)localFind();else compose(data.mask)
   };
   worker.onerror=e=>{e.preventDefault();worker?.terminate();worker=null;localFind()};
   worker.postMessage({id,rgba:first?rgba:null,w,h,x,y,range,positive,negative})
  }catch{scheduled=setTimeout(localFind,1)}
 }
 function paint(out,{points,radius,include}){
  const {w,h}=d;
  const val=include?255:0;
  let [a,b]=points[0];
  for(const [x,y] of points){
   const dist=Math.hypot(a-x,b-y),steps=Math.max(1,Math.ceil(dist/Math.max(.85,radius*.25)));
   for(let j=1;j<=steps;j++){
    const u=a+(x-a)*j/steps,v=b+(y-b)*j/steps;
    for(let row=Math.max(0,Math.ceil(v-radius));row<=Math.min(h-1,v+radius);row++){
     const span=Math.sqrt(Math.max(0,radius*radius-(row-v)**2));
     const x0=Math.max(0,Math.ceil(u-span)),x1=Math.min(w-1,Math.floor(u+span));
     if(x0<=x1)out.fill(val,row*w+x0,row*w+x1+1)
    }
   }
   a=x;b=y
  }
 }
 function at([u,v]){return [Math.round(u-d.m.x),Math.round(v-d.m.y)]}
 function inBounds([x,y]){return x>=0&&x<d.w&&y>=0&&y<d.h}
 const rimPoint=()=>!!S.solo&&d.mode==='wire'&&!d.preview;
 function snap(p){
  d.wire??=LiveWire.prepare(d.rgba,d.w,d.h);
  // Allow the ends of the blade to lie outside the sheet.
  if(!d.range.wire||rimPoint()&&(!inBounds(p)||!d.rgba[(p[1]*d.w+p[0])*4+3]))return p;
  return LiveWire.snap(d.wire,...p,clamp(Math.round(7/S.unit),2,20))
 }
 const link=(a,b)=>LiveWire.path(d.wire,a,b,d.range.wire);
 const closing=([x,y])=>d.anchors.length>=3&&Math.hypot(x-d.anchors[0][0],y-d.anchors[0][1])*S.unit<14;
 // Keep one native-pixel path for the live outline, open cut and closed mask.
 const blade=(segments=d.segments)=>[d.anchors[0],...segments.flatMap(line=>line.slice(1))];
 function sever(){
  if(!S.solo||d.anchors.length<2||gesture)return;
  const pts=blade().map(([x,y])=>[d.m.x+x,d.m.y+y]);
  const original=d;
  drawCut(pts,true,true);
  if(original===d&&ShelfTrim.pending()){clear();update()}
 }
 function seal(){
  if(d.anchors.length<3)return;
  saveStep();
  const close=link(d.anchors.at(-1),d.anchors[0]);
  const path=new Path2D();
  blade([...d.segments,close]).forEach((pt,i)=>i?path.lineTo(...pt):path.moveTo(...pt));
  path.closePath();
  const mask=MaskTools.raster(d.w,d.h,path);
  d.anchors=[];d.segments=[];d.next=null;
  compose(mask)
 }
 function suggest(){
  if(d.parts?.detail===d.range.parts){update();return}
  const state=d,id=++serial;
  d.parts=null;d.busy=true;update();
  scheduled=setTimeout(()=>{
   if(d!==state||serial!==id)return;
   try{d.parts=PartGallery.prepare(d,d.range.parts)}
   catch{clear('color');toast('파츠를 찾지 못했어요. 비슷한 색으로 골라 보세요.')}
   d.busy=false;update()
  },24)
 }
 function partFocus(i){
  if(!d||d.mode!=='parts'||d.preview||d.focus===i)return;
  const mark=n=>byId('suggestion'+n)?.classList;
  if(d.focus>=0)mark(d.focus)?.remove('over');
  if(i>=0)mark(i)?.add('over');
  d.focus=i;S.request()
 }
 function selectPart(i){
  if(!d.parts||d.busy)return;
  if(!d.parts.items[i]){toast('밝게 표시된 영역이나 추천 목록에서 골라 주세요.');return}
  const remove=d.chosen.includes(i);
  if(d.batch&&!remove&&!capacity(d.chosen.length+1))return;
  saveStep();d.focus=-1;
  if(d.batch){
   d.chosen=remove?d.chosen.filter(n=>n!==i):[...d.chosen,i];
   if(!d.chosen.length)d.history=[];
   update()
  }else{
   d.marks=[];d.seed=null;compose(d.parts.mask(i))
  }
  sound()
 }
 function acceptBatch(){
  if(!d.chosen.length||!capacity(d.chosen.length))return;
  const pieces=Recut.children({part:makeid(),name:'추천 파츠',x:0,y:0,gap:0,resin:0},d.m,d.parts.separate(d.chosen),1);
  const names=new Set(Assembly.all().map(l=>l.name));
  let n=1;
  for(const piece of pieces){
   while(names.has('추천 파츠 '+n))n++;
   piece.name='추천 파츠 '+n++;piece.part=makeid();delete piece.index;finishCutEdge(piece)
  }
  clear();
  edit(()=>{S.tray.unshift(...pieces);trayPick=pieces[0].id});
  newInTray();sound('cut');toast(pieces.length+'개를 각각 오려 선반에 뒀어요.')
 }
 function tap(p){
  if((!inBounds(p)&&!rimPoint())||d.busy)return;
  let [x,y]=p;
  if(d.mode==='parts'&&d.act==='pick'){selectPart(d.parts?.pick(x,y));return}
  if(d.mode==='wire'&&!d.preview){
   if(closing(p)){seal();return}
   const point=snap(p),last=d.anchors.at(-1);
   if(last&&Math.hypot(point[0]-last[0],point[1]-last[1])<1.5)return;
   saveStep();
   if(last)d.segments=[...d.segments,link(last,point)];
   d.anchors=[...d.anchors,point];d.next=null;sound();update();return
  }
  if(d.mode==='wire')return;
  if(!d.rgba[4*(y*d.w+x)+3]){toast('그림이 있는 곳을 눌러 주세요.');return}
  saveStep();
  if(d.act==='pick'||!d.preview){
   d.marks=[];d.seed={x,y,positive:[],negative:[]}
  }else if(d.mode==='subject'&&d.seed&&!d.alpha){
   const group=d.act==='add'?'positive':'negative';
   d.seed={...d.seed,[group]:[...d.seed[group],p]}
  }else{
   const a=MaskTools.flood(d.rgba,d.w,d.h,x,y,d.range.color,d.alpha&&d.mode==='subject');
   const out=d.preview.mask.slice(),val=d.act==='add'?255:0;
   for(let i=0;i<out.length;i++)if(a[i])out[i]=val;
   d.seed=null;d.marks=[];compose(out);return
  }
  analyze()
 }
 function begin(g,p){
  if(!d)return false;
  const q=at(p);
  if(!inBounds(q)&&!rimPoint())return false;
  if(d.busy){g.type='waitSelection';return true}
  if(d.preview&&d.act!=='pick'){
   g.type='retouch';
   d.pen={points:[q],include:d.act==='add',radius:d.radius}
  }else g.type='finding';
  return true
 }
 function move(g,p){
  if(!d||!d.pen)return;
  const q=at(p),last=d.pen.points.at(-1);
  if(Math.hypot(q[0]-last[0],q[1]-last[1])>=1)d.pen.points.push(q);
  S.request()
 }
 function finish(g,p){
  if(!d||d.busy)return;
  if(g.type==='retouch'&&d.pen){
   move(g,p);
   const mark=d.pen;d.pen=null;
   if(d.mode==='wire'||d.mode==='parts'||mark.points.length>5||Math.hypot(mark.points[0][0]-at(p)[0],mark.points[0][1]-at(p)[1])*S.unit>3){
    saveStep();d.marks=[...d.marks,mark];
    const out=d.preview.mask.slice();paint(out,mark);applyMask(out);return
   }
  }
  tap(at(p))
 }
 function hover(p){
  if(!d)return;
  const q=at(p);
  const ok=inBounds(q)||rimPoint();canvas.style.cursor=ok?'crosshair':S.zoom>1?'grab':'default';
  if(d.mode==='parts'&&!d.preview&&d.parts){
   const i=ok?d.parts.pick(...q):-1;partFocus(i);
   if(i>=0)canvas.style.cursor='pointer'
  }
  if(d.preview&&d.act!=='pick'){
   const [x,y]=S.project(S.viewSprites?.get(d.id)||d.m,...p);
   S.brush=ok?{id:d.id,x,y,r:d.radius,color:d.act==='add'?'#78ffb9':'#ff7655'}:null;S.request()
  }
  if(d.anchors.length){
   d.target=ok?q:null;
   if(!d.frame){
    const state=d;
    d.frame=requestAnimationFrame(()=>{
     state.frame=null;
     if(state!==d||!d.anchors.length)return;
     // Show the exact closing segment inside the first anchor's hit area.
     const p=d.target&&(closing(d.target)?d.anchors[0]:snap(d.target)),last=d.next?.at(-1);
     if(p&&last&&p[0]===last[0]&&p[1]===last[1])return;
     d.next=p?link(d.anchors.at(-1),p):null;S.request()
    })
   }
  }
 }
 function invert(){
  if(!d.preview||d.busy)return;
  saveStep();d.seed=null;d.marks=[];
  const out=d.preview.mask.map(v=>v?0:255);compose(out)
 }
 function accept(){
  if(!d||d.busy||gesture)return;
  if(d.mode==='parts'&&d.batch){acceptBatch();return}
  if(!d.preview)return;
  const parts=MaskTools.split(d,d.preview.mask);
  if(S.solo){
   if(parts[1].area<(isTray()?1:8)){toast('조각 일부만 선택해야 둘로 나눌 수 있어요.');return}
   const cleaned=shelfWire()?SplitLine.regions(d.m.tex,parts,!isTray()):parts;
   if(!cleaned){toast('조각의 일부만 둘러 그려 주세요.');return}
   clear();splitPiece(cleaned,false,finishCutEdge);return
  }
  if(!capacity())return;
  const layers=[...S.layers,...S.tray];
  let n=1;while(layers.some(l=>l.name==='윤곽 조각 '+n))n++;
  const [piece]=Recut.children({part:makeid(),name:'윤곽 조각',x:0,y:0,gap:0,resin:0},d.m,[parts[0]],1);
  piece.name='윤곽 조각 '+n;delete piece.index;finishCutEdge(piece);
  clear();
  edit(()=>{
   if(sendToTray){S.tray.unshift(piece);trayPick=piece.id}
   else{Depth.insert(S.layers,piece,cur());selected=piece.id;pop(piece)}
  });
  if(sendToTray)newInTray();else reveal();
  sound('cut');toast(sendToTray?'오린 조각을 선반에 뒀어요.':'카드에 한 겹 올렸어요.')
 }
 function overlay(c,apply,scale,outline){
  if(!d||!active()||S.compare||!apply(d.id))return;
  const m=S.viewSprites?.get(d.id)||d.m;
  const path=points=>S.cutPath(m,points,d.m.x,d.m.y);
  c.save();c.translate(d.m.x,d.m.y);
  if(d.mode==='parts'&&!d.preview&&d.parts?.items.length)c.drawImage(d.parts.shade(d.chosen,d.focus),0,0,d.w,d.h);
  if(d.preview){
   const view=d.preview;
   if(!view.shade||view.scale!==scale){
    const shade=surface(d.w,d.h),g=shade.getContext('2d');
    g.drawImage(d.m.tex,0,0);g.globalCompositeOperation='source-in';
    g.fillStyle='#082a36a6';g.fillRect(0,0,d.w,d.h);
    g.globalCompositeOperation='destination-out';g.drawImage(view.canvas,0,0);
    // Rasterise the rim once per zoom level. Re-stroking a highly textured
    // photograph's outline every time the pointer moves can stall the brush.
    if(view.curve){
     g.globalCompositeOperation='source-over';
     g.lineCap='round';g.lineJoin='round';g.lineWidth=Math.max(1,3.3/scale);
     g.strokeStyle='#173b36';g.stroke(view.curve);
     g.lineWidth=Math.max(.65,1.85/scale);g.strokeStyle='#ffeda7';g.stroke(view.curve)
    }
    view.scale=scale;view.shade=shade
   }
   S.cutMask(c,m,view.shade);
  }
  if(d.anchors.length){
   outline(path(blade()),1,true);
   if(d.next){c.strokeStyle='#ffca56';c.lineWidth=2.6/scale;c.stroke(path(d.next))}
   for(const [i,pt] of d.anchors.entries()){
    const [x,y]=S.project(m,pt[0]+d.m.x,pt[1]+d.m.y);
    c.beginPath();c.arc(x-d.m.x,y-d.m.y,(i?3.8:6)/scale,0,TAU);c.fillStyle=i?'#fff5bd':'#fd8048';c.fill();
    c.strokeStyle='#194c40';c.lineWidth=1.7/scale;c.stroke()
   }
  }
  if(d.pen){
   c.beginPath();c.lineCap=c.lineJoin='round';c.lineWidth=2*d.pen.radius;
   c.strokeStyle=d.pen.include?'#64f9afaa':'#ff714fbb';
   c.stroke(path(d.pen.points))
  }
  c.restore()
 }
 function context(){
  if(!d||S.orbit||S.compare)return;
  if(!S.solo)byId('soloBar').innerHTML='';
  byId('undo').disabled=!progress()&&!undo.length;
  const ctx=byId('context');
  const tune='<button id="tune" aria-label="윤곽 설정">'+icon('tune')+'</button>';
  const tracing=d.mode==='wire'&&progress();
  if(!shelfWire()&&!tracing)ctx.innerHTML='<div class="choice">'+Object.entries(modes).filter(([key])=>key!=='parts'||!S.solo).map(([id,label])=>
   '<button data-finder="'+id+'" class="'+(d.mode===id?'active':'')+'">'+label+'</button>').join('')+
   tune+'</div>';
  ctx.querySelectorAll('[data-finder]').forEach(el=>el.onclick=()=>{
   const mode=el.dataset.finder;if(d.mode===mode)return;
   clear(mode);
   if(mode==='parts'){
    if(matchMedia('(max-width:880px), (max-height:570px)').matches){main.classList.add('panel');main.classList.remove('rackOpen')}
    suggest()
   }else update();
   sound()
  });
  const browsing=d.mode==='parts'&&!d.preview;
  const hint=browsing?(d.busy?'색 경계를 따라 파츠를 찾고 있어요…':!d.parts?.items.length?'분할 정도를 조절하거나 다른 재단 방식을 골라 보세요':d.batch?'원하는 파츠를 모두 고르세요 · 다시 누르면 해제돼요':'밝은 영역이나 추천 목록에서 파츠를 고르세요'):d.busy?'그림에서 윤곽을 찾고 있어요…':d.anchors.length?(S.solo?'끝까지 그어 자르거나 시작점을 눌러 닫으세요':'경계를 따라 점을 찍고 시작점을 눌러 닫으세요'):
   d.preview?(d.act!=='pick'?(d.mode==='wire'||d.mode==='parts'?'드래그로 선택 범위를 다듬으세요':'클릭으로 영역 수정 · 드래그로 직접 칠하기'):'선택 영역을 확인하고 오려 보세요'):
   d.mode==='wire'&&S.solo?'경계선을 따라 점을 찍으세요 · 바깥에서도 시작할 수 있어요':d.mode==='wire'?'경계에 점을 찍으면 윤곽을 따라 이어요':d.mode==='color'?'같은 색으로 이어진 부분을 클릭하세요':'오리고 싶은 대상 안쪽을 클릭하세요';
  byId('hint').querySelector('span').textContent=hint;
  const bar=byId('soloBar');
  main.classList.toggle('findingAction',progress());
  if(browsing&&d.busy)bar.innerHTML='';
  else if(progress()){
   const batch=browsing&&d.batch;
   const valid=batch?!!d.chosen.length:!!d.preview&&(!S.solo||d.total-d.preview.n>=(isTray()?1:8));
   const undoButtons='<button id="traceCancel">취소</button><button id="traceBack" title="선택 한 단계 뒤로">'+icon('undo')+(d.anchors.length?'한 점 뒤로':'되돌리기')+'</button>';
   const destination=sendToTray?'오려서 선반에':'오려서 겹치기';
   if(tracing){
    // The primary action occupies the same slot as free cutting. Joining
    // a loop is optional when cutting across an existing piece.
    const drawing=d.anchors.length>0;
    const sealButton='<button id="traceSeal" '+(S.solo?'':'class="active cutConfirm" ')+(d.anchors.length<3?'disabled':'')+'>'+(S.solo?'둘레 닫기':'선 연결')+'</button>';
    const primary=drawing
     ?(S.solo?'<button class="active cutConfirm" id="traceSlice" title="선을 따라 자르기" '+(d.anchors.length<2?'disabled':'')+'>'+icon('scissors')+'자르기</button>':sealButton)
     :'<button class="active cutConfirm" id="traceGo" '+(!valid||d.busy?'disabled ':'')+(S.solo?'':'title="'+destination+'"')+'>'+icon('scissors')+(S.solo?'자르기':'조각 떼기')+'</button>';
    ctx.innerHTML='<div class="choice">'+undoButtons+primary+'</div>';
    bar.innerHTML=(drawing&&S.solo?sealButton:'')+tune;
    action('traceSlice',sever);action('traceSeal',seal)
   }else{
    const label=batch?d.chosen.length+'개 선반에':isTray()?'자르기':S.solo?'조각 나누기':destination;
    bar.innerHTML=undoButtons+'<button id="traceGo" '+(!valid||d.busy?'disabled':'')+'>'+icon('scissors')+label+'</button>'
   }
   action('traceCancel',()=>{clear();update()});action('traceBack',back);
   action('traceGo',accept)
  }
  action('tune',()=>{main.classList.add('panel');main.classList.remove('rackOpen')});
  canvas.style.cursor=space?'grab':'crosshair'
 }
 function gallery(box,slide){
  const items=d.parts?.items||[];
  let html='<div class="partsHeading"><strong>추천 파츠 '+(d.busy?'':items.length+'개')+'</strong><span>'+(d.batch?d.chosen.length+'개 선택':'색 경계 기준')+'</span></div>';
  html+=slide('partsDetail','분할 정도',d.range.parts,0);
  if(d.busy)html+='<p role="status">그림에서 색 경계를 찾고 있어요…</p>';
  else if(!items.length)html+='<p>뚜렷하게 나뉘는 영역이 없어요. 분할 정도를 높이거나 비슷한 색을 써 보세요.</p>';
  else{
   html+='<div class="partsTabs"><button aria-pressed="'+!d.batch+'" id="partSingle">하나씩 다듬기</button><button aria-pressed="'+d.batch+'" id="partMany">여러 개 오리기</button></div>'+
    '<p class="partsHelp">'+(d.batch?'고른 파츠를 각각 오려 선반에 담아요.':'그림이나 목록에서 골라 추가·제외로 다듬으세요.')+'</p>'+
    '<div class="partsGrid">'+items.map((a,i)=>'<button id="suggestion'+i+'" data-part-index="'+i+'" aria-label="추천 파츠 '+(i+1)+'" aria-pressed="'+d.chosen.includes(i)+'"><small>'+(i+1)+'</small></button>').join('')+'</div>';
   if(d.batch)html+='<button class="outlineBtn" id="partsTake" '+(!d.chosen.length?'disabled':'')+'>'+icon('rack')+d.chosen.length+'개 선반에 담기</button>'
  }
  box.innerHTML=html;
  const detail=byId('partsDetail');
  if(detail){
   detail.disabled=d.busy||!!d.chosen.length;
   if(d.chosen.length)detail.title='선택을 해제하면 분할 정도를 바꿀 수 있어요.';
   detail.oninput=()=>{detail.nextElementSibling.textContent=detail.value+'%';detail.style.setProperty('--val',detail.value+'%')};
   detail.onchange=()=>{if(!d.chosen.length){d.range.parts=+detail.value;d.history=[];d.focus=-1;suggest()}}
  }
  action('partSingle',()=>{if(d.batch){clear();d.batch=false;update()}});
  action('partMany',()=>{if(!d.batch){clear();d.batch=true;update()}});
  action('partsTake',accept);
  box.querySelectorAll('[data-part-index]').forEach(el=>{
   const i=+el.dataset.partIndex;
   el.appendChild(d.parts.thumbnails[i]);
   el.onclick=()=>selectPart(i);
   el.onmouseenter=el.onfocus=()=>partFocus(i);
   el.onmouseleave=el.onblur=()=>partFocus(-1)
  })
 }
 function panel(box){
  if(!d)return;
  const mode=d.mode,slide=(id,name,value,min=1,max=100,unit='%')=>'<label class="propSlider">'+name+
   '<input id="'+id+'" type="range" min="'+min+'" max="'+max+'" aria-label="'+name+'" value="'+value+'" style="--val:'+((value-min)*100/(max-min))+'%"><output>'+value+unit+'</output></label>';
  if(mode==='parts'&&!d.preview){gallery(box,slide);return}
  let html=mode==='parts'?'<button class="outlineBtn" id="partReturn">추천 파츠 목록</button>':'';
  if(d.preview){
   html+='<div class="maskView"><canvas id="maskSample" width="480" height="244" aria-label="오릴 조각 미리보기"></canvas></div>'
  }else{
   const message=mode==='subject'?(d.alpha?'투명한 배경을 감지했어요. 오릴 그림을 클릭하면 연결된 부분만 골라요.':'대상 안을 클릭하면 배경과의 경계를 찾아요. 배경이 복잡하면 자석 올가미를 써 보세요.'):
    mode==='color'?'클릭한 색과 비슷하고 서로 이어진 곳을 골라요. 선택 범위를 키우면 더 많은 색을 포함해요.':'가장자리를 따라 점을 찍으세요. 점 사이를 윤곽에 맞게 잇고 시작점을 누르면 닫혀요.';
   html+='<p class="findExplain">'+(S.solo&&mode==='wire'?'선을 따라 점을 찍고 양쪽 끝을 잇거나, 둘레를 닫아 오리세요. 기준점을 찍어 두면 그쪽만 남아요.':message)+'</p>'
  }
  if(!d.preview||d.seed){
   if(mode!=='subject'||!d.alpha)html+=slide('findRange',mode==='wire'?'자석 세기':'선택 범위',d.range[mode],0)
  }
  if(d.preview){
   html+='<div id="correct">'+Object.entries({pick:mode==='wire'?'보기':'새 선택',add:'추가',remove:'제외'}).map(([id,label])=>
    '<button data-correct="'+id+'" class="'+(d.act===id?'active':'')+'">'+(id==='pick'?'':icon(id==='add'?'plus':'minus'))+label+'</button>').join('')+'</div>';
   if(d.act!=='pick')html+=slide('findRadius','붓 반경',d.radius,1,120,'px');
   if(d.total-d.preview.n>=(isTray()?1:8))html+='<button class="outlineBtn" id="switchMask">'+icon('compare')+'선택 반전</button>';
   else html+='<p>그림 전체가 선택됐어요. 제외로 일부를 덜어낼 수 있어요.</p>'
  }
  if(d.alpha&&!S.solo&&mode==='subject')html+='<button class="outlineBtn" id="allAlpha">'+icon('spark')+'투명 배경 빼고 모두 선택</button>';
  if(!S.solo)html+='<div class="destination"><button data-route="tray" class="'+(sendToTray?'active':'')+'">'+icon('rack')+'선반</button><button data-route="card" class="'+(!sendToTray?'active':'')+'">'+icon('layers')+'카드</button></div>';
  box.innerHTML=html;
  if(d.preview){
   action('partReturn',()=>{clear();update()});
   const el=byId('maskSample'),c=el.getContext('2d'),{x,y,w,h,canvas}=d.preview;
   const s=Math.min((el.width-26)/w,(el.height-26)/h),l=(el.width-w*s)/2,t=(el.height-h*s)/2;
   c.drawImage(canvas,x,y,w,h,l,t,w*s,h*s);c.globalCompositeOperation='source-in';c.drawImage(d.m.tex,x,y,w,h,l,t,w*s,h*s)
  }
  box.querySelectorAll('[data-route]').forEach(el=>el.onclick=()=>{
   sendToTray=el.dataset.route==='tray';put('sendToTray',sendToTray);sound();update()
  });
  box.querySelectorAll('[data-correct]').forEach(el=>el.onclick=()=>{
   d.act=el.dataset.correct;S.brush=null;main.classList.remove('panel');update()
  });
  action('switchMask',invert);action('allAlpha',()=>{
   saveStep();serial++;d.seed=null;d.marks=[];compose(new Uint8Array(d.w*d.h).fill(255))
  });
  for(const id of ['findRange','findRadius']){
   const el=byId(id);if(!el)continue;
   el.oninput=()=>{
    el.nextElementSibling.textContent=el.value+(id==='findRadius'?'px':'%');
    el.style.setProperty('--val',(el.value-el.min)*100/(el.max-el.min)+'%');
    if(id==='findRadius')d.radius=+el.value
   };
   if(id==='findRange')el.onchange=()=>{
    if(d.seed||d.anchors.length)saveStep();
    d.range[mode]=+el.value;if(S.solo&&mode==='wire')put('wireStrength',d.range.wire);
    if(d.seed)analyze();
    if(d.anchors.length){
     d.segments=d.anchors.slice(1).map((p,i)=>link(d.anchors[i],p));d.next=null;S.request()
    }
   }
  }
 }
 function shortcut(k,mod){
  if(!progress())return false;
  if(k==='escape'){clear(d.mode==='parts'&&!d.parts?'subject':d.mode);update();return true}
  if(k==='backspace'||k==='delete'||mod&&k==='z')return back();
  if(k==='enter'){if(S.solo&&d.anchors.length>=2)sever();else if(d.anchors.length)seal();else accept();return true}
  return false
 }
 return {active,progress,sync,stop,begin,move,finish,hover,overlay,panel,context,shortcut,
  cancel:()=>{if(d){d.pen=null;d.next=null}},leave:()=>{if(d){d.target=null;d.next=null;partFocus(-1)}}}
})();
