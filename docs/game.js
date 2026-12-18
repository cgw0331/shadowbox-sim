'use strict';
const S=new Studio(), main=byId('desk'),modal=byId('modal'),canvas=S.canvas;
const tools={cut:'자동 재단',free:'자유 재단',move:'옮기기',trim:'다듬기',restore:'복원',press:'엠보싱',bend:'구부리기',cross:'끼워 맞춤',paint:'색칠',glue:'붙이기',resin:'레진',border:'테두리',frame:'프레임'};
const adhesives=['종이풀','양면테이프','검은 양면테이프','폼 보드'],materials=['코팅 제거','투명 레진','오팔 레진'];
const steps=[0,.5,1,2.5],bonds=['paste','tape','black','foam'];
const btn=(id,key,desc,disabled=false)=>'<button id="'+id+'" class="round" title="'+desc+'" aria-label="'+desc+'" '+(disabled?'disabled':'')+'>'+icon(key)+'</button>';
let current,tool='cut',selected='base',glue=2,resin=1,undo=[],redo=[],sliderStart=null,gesture=null,space=false,toastID,loading=false;
let muted=false,audio,db,localCache={},savedWorks=[],corners=[];
const normal=v=>JSON.parse(JSON.stringify(v));
const makeid=()=>Math.random().toString(36).slice(2,11)+Date.now().toString(36);
const cur=()=>Assembly.pick()||S.layers.find(l=>l.id===selected)||S.layers[0],base=()=>cur()?.id==='base';
const storeKey='shadowbox-sim.2:';
function get(k,f){try{return JSON.parse(localStorage.getItem(storeKey+k))??f}catch{return f}}
function put(k,v){if(Practice.active()&&['sendToTray','snap','autoEdge','wireStrength'].includes(k))return true;try{localStorage.setItem(storeKey+k,JSON.stringify(v));return true}catch{return false}}
const unavailableLists=new Set();
async function initDB(){
 unavailableLists.clear();
 try{
  db=await new Promise((resolve,reject)=>{
   const req=indexedDB.open('shadowbox_sim_v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('crafts');
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
   req.onblocked=()=>{req.onsuccess=()=>req.result.close();reject(Error('Storage busy'))}
  });
 }catch{return}
 // A temporary failure reading one list must not clear it on the next write.
 try{await MyArt.init()}catch{unavailableLists.add('imports')}
 try{savedWorks=await file('shelf')||[]}catch{unavailableLists.add('shelf')}
 if(unavailableLists.size)toast('일부 그림이나 보관함을 읽지 못했어요. 브라우저 저장 공간을 확인하고 다시 열어 주세요.',5000)
}
function file(k,value){
 return new Promise((resolve,reject)=>{
  try{
   if(value!==undefined&&unavailableLists.has(k))throw Error('Storage list unavailable')
   if(!db){if(value!==undefined)localCache[k]=value;resolve(localCache[k]);return}
   let t=db.transaction('crafts',value===undefined?'readonly':'readwrite'),os=t.objectStore('crafts');
   let r=value===undefined?os.get(k):os.put(value,k);
   t.oncomplete=()=>resolve(r.result);t.onabort=()=>reject(t.error)
  }catch(e){reject(e)}
 })
}
function sound(kind='click'){
 if(muted||!GameMusic.effects())return;
 try{
  audio=audio||new (window.AudioContext||window.webkitAudioContext)(); if(audio.state==='suspended')audio.resume();
  const t=audio.currentTime;
  function pluck(f,d,volume,type='sine',delay=0){
   const a=audio.createOscillator(),g=audio.createGain();a.type=type;a.frequency.value=f;
   a.connect(g);g.connect(audio.destination);g.gain.setValueAtTime(.0001,t+delay);g.gain.exponentialRampToValueAtTime(volume,t+delay+.006);g.gain.exponentialRampToValueAtTime(.0001,t+delay+d);a.start(t+delay);a.stop(t+delay+d+.01)
  }
  if(kind==='cut'){
   const b=audio.createBuffer(1,Math.round(audio.sampleRate*.16),audio.sampleRate),ch=b.getChannelData(0);
   for(let i=0;i<ch.length;i++){let v=i/ch.length;ch[i]=(Math.random()-.5)*(.15*Math.exp(-v*13)+.23*Math.exp(-Math.abs(v-.42)*23))}
   const src=audio.createBufferSource(),filter=audio.createBiquadFilter();filter.type='bandpass';filter.frequency.value=4200;src.buffer=b;src.connect(filter).connect(audio.destination);src.start();pluck(1370,.055,.024,'triangle',.07)
  }else if(kind==='finish'){[523.25,659.25,783.99,1046.5].forEach((f,i)=>pluck(f,.68,.082,'sine',i*.098))}
  else if(kind==='resin'){pluck(540,.23,.066);pluck(810,.27,.05,'sine',.085)}
  else if(kind==='glue'){pluck(250,.12,.075,'triangle');pluck(430,.075,.04,'sine',.04)}
  else pluck(680,.067,.044,'sine')
 }catch{}
}
function toast(msg,duration=1900){
 clearTimeout(toastID);let el=byId('toast');el.textContent=msg;el.classList.add('show');
 toastID=setTimeout(()=>el.classList.remove('show'),duration)
}
function show(title,html){
 byId('tip').style.display='none';S.hover=null;S.request();main.classList.remove('panel');
 byId('modalTitle').textContent=title;byId('content').innerHTML=html;
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
function hide(){modal.close()}
const action=(id,fn)=>{let el=byId(id);if(el)el.onclick=fn};
function confirmBox(title,msg,label,act){
 show(title,'<p>'+msg+'</p><div class="dialogActions"><button class="secondary" id="no">취소</button><button class="cta" id="yes">'+label+'</button></div>');
 action('no',hide);action('yes',()=>{hide();act()})
}
function starter(d){
 let ls=[{id:'base',part:'base',name:'배경 카드',fullBleed:true,x:0,y:0,gap:0,resin:0,hidden:false}];
 if(d.id==="foxshow"||d.id==="foxlab")return Lesson.build(d,ls[0]);
 for(let [i,p] of d.start.entries())ls.push({id:p,part:p,name:d.cuts.find(k=>p===k.id).name,x:0,y:0,gap:[.5,1,2,1.5][i],resin:0,hidden:false})
 return {layers:ls,selected:d.hero||'base'}
}
function snapState(){return {...ExternalArt.snapshot(),...(S.paperMm!=null?{paperMm:S.paperMm}:{}),...(S.holds?{holds:normal(S.holds)}:{}),backStyle:S.backStyle,customBack:S.customBack,layers:normal(S.layers),tray:normal(S.tray),selected,solo:S.solo?.id,soloTool:S.solo?tool:undefined,joint:S.joint,trayPick}}
// Older built-in drafts live in localStorage. Use the same IndexedDB store as
// imported art for large paper masks, and keep reading either storage format.
const draftError='이전 작업을 읽지 못해 덮어쓰지 않았어요. 새 작업은 .SB 파일로 저장해 주세요.';
const draftWarning='자동 저장할 수 없어요. 창을 닫기 전에 완성하기에서 .SB 파일을 저장해 주세요.';
English.add({
 '일부 그림이나 보관함을 읽지 못했어요. 브라우저 저장 공간을 확인하고 다시 열어 주세요.':'Some artwork or gallery items could not be loaded. Check browser storage and reopen the app.',
 [draftError]:'Your previous draft could not be read and was left untouched. Save any new edits as an .SB file.',
 [draftWarning]:'Autosave is unavailable. Use Finish to save an .SB file before closing this tab.'
});
const unreadableDrafts=new Set();
let lastDesign=null;
function rememberDesign(id){
 if(lastDesign===id)return;
 lastDesign=id;
 if(!put('current',id)&&db)file('current',id).catch(()=>{})
}
async function readDraft(id){
 if(localCache[id])return localCache[id];
 const local=get('desk.'+id,null);
 const stored=db?await file('draft.'+id):null;
 const draft=!stored||(local?.savedAt||0)>(stored.savedAt||0)?local:stored;
 if(draft&&(!Array.isArray(draft.layers)||draft.layers[0]?.id!=='base'||!Array.isArray(draft.tray||[])))throw Error('Invalid draft');
 return draft
}
async function save(){
 if(Practice.active())return true;
 if(!current)return false;
 const id=current.id,s=snapState(),canFallback=!!db||!MyArt.own(current);
 rememberDesign(id);
 // Only storage copies carry the timestamp. Project files stay portable.
 s.savedAt=Math.max(Date.now(),(localCache[id]?.savedAt||0)+1);
 localCache[id]=s;
 if(!unreadableDrafts.has(id)){
  if(db)try{await file('draft.'+id,s);return true}catch{}
  // A newer edit may already be queued, or the image may have been removed.
  if(localCache[id]!==s)return false;
  if(canFallback&&put('desk.'+id,s))return true
 }
 toast(draftWarning,4500);return false
}
function restore(state){
 S.externals=new Map((state.externals||[]).map(r=>[r.id,r]));
 S.paperMm=Depth.validPaper(state.paperMm)?state.paperMm:null;
 Gravity.reset(state.holds);corners=[];S.stroke=[];S.layers=normal(state.layers);S.tray=normal(state.tray||[]);
 const card=S.layers[0];
 if(!card.fullBleed&&S.b){
  MatFrame.offsetInk(card,-S.b);
  card.fullBleed=true
 }
 S.backStyle=state.backStyle||'default';S.customBack=state.customBack||null;Reverse.ensure();
 selected=state.selected;trayPick=state.trayPick||S.tray[0]?.id;
 const was=S.solo?.id;S.solo=[...S.layers,...S.tray].find(l=>l.id===state.solo)||null;
 S.joint=state.joint||S.solo?.id;S.soloBox=null;
 if(was!==S.solo?.id)S.home();
 if(S.solo&&Object.hasOwn(tools,state.soloTool))tool=state.soloTool;
 if(S.solo&&['frame','border'].includes(tool))tool='trim';
 if(S.solo&&!Assembly.editing()&&tool==='move')tool='free';
 if(S.solo&&!Assembly.editing())S.explode=S.targetSpread=0;
 S.focusUntil=0;S.brush=null;S.bendHover=null;S.strokeId=null;S.hover=null;S.anim=null;S.pour=null;sliderStart=null;render()}
function commit(before,update=true){
 ExternalArt.prune();Gravity.commit(before);S.dropped=null;undo.push(before);if(undo.length>45)undo.shift();redo=[];if(update)render();save()
}
function edit(fn){let b=snapState();fn();commit(b)}
function travel(from,to){
 if(!from.length||gesture)return;
 to.push(snapState());restore(from.pop());save();sound();
}
function imageLoad(src){return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src})}
async function openCard(d,state=null,fresh=false,remember=true){
 if(Practice.active())return false;
 if(loading||!d)return;
 loading=true;
 try{
  let art=await imageLoad(d.src);
  let draft;
  if(!fresh&&!state)try{
   draft=await readDraft(d.id);
   if(!localCache[d.id])unreadableDrafts.delete(d.id)
  }catch{
   // A failed read is not a first visit. Never autosave a blank starter over it.
   toast(draftError,5000);
   if(current)return;
   unreadableDrafts.add(d.id)
  }
  const chosen=state||draft||starter(d);
  // Decode source prints before replacing the active project. Failure leaves it intact.
  await ExternalArt.prepare(chosen);
  if(draft)localCache[d.id]=draft;
  Tweezers.reset();ShelfTrim.reset();Finder.stop();current=d;corners=[];lastMode='cut';S.load(art,d);undo=[];redo=[];flatPose();
  tool='cut';restore({...chosen,solo:null});
  byId('cardName').toggleAttribute?.('data-no-i18n',MyArt.own(d));byId('cardName').textContent=d.title;LessonGuide.opened();Reverse.prewarm();
  // Viewing or leaving a design must not overwrite another tab's edits.
  if(remember)rememberDesign(d.id);
  return state?await save():true
 }catch(e){console.error(e);toast('그림을 열 수 없어요. 다른 도안을 골라 주세요.')}
 finally{loading=false}
}
let trayPick=null,sendToTray=get('sendToTray',true),lastMode='cut',dragItem=null;
let splitMode='line',snapEnabled=get('snap',true),autoEdgeEnabled=get('autoEdge',false);
function updateSnap(){
 const button=byId('snapToggle');
 button.setAttribute('aria-pressed',String(snapEnabled));
 button.title=snapEnabled?'자동 맞춤 켜짐 · 끄면 원하는 위치에 놓을 수 있어요':'자동 맞춤 꺼짐 · 켜면 원래 위치 근처에서 맞춰져요';
}
action('gravityToggle',Gravity.toggle);
action('snapToggle',()=>{
 snapEnabled=!snapEnabled;put('snap',snapEnabled);updateSnap();sound();
 toast(snapEnabled?'자동 맞춤 켜짐 · 원래 위치 가까이에서 맞춰져요.':'자동 맞춤 꺼짐 · 놓은 자리에 그대로 둬요.',1500)
});
updateSnap();
function verticalSwitch(box){
 if(tool!=='free'||Finder.active())return;
 const tip='종이 기준으로 세로선을 그려요. Shift로 한 선만 고정할 수도 있어요.';
 box.insertAdjacentHTML('beforeend','<button id="verticalCut" aria-pressed="'+verticalCut+'" title="'+tip+'"><svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 2v16M6 6l4-4 4 4M6 14l4 4 4-4"/></svg>수직선 고정<kbd>Shift</kbd><i class="switchMark"></i></button>');
 action('verticalCut',()=>{
  if(gesture)return;
  verticalCut=!verticalCut;
  byId('verticalCut').setAttribute('aria-pressed',String(verticalCut));
  sound();renderContext()
 })
}
function edgeSwitch(box){
 box.insertAdjacentHTML('beforeend','<button id="autoEdge" aria-pressed="'+autoEdgeEnabled+'" title="다음 재단부터 적용">'+icon('pen')+'재단 시 자동 엠보싱<i class="switchMark"></i></button>');
 action('autoEdge',()=>{
  autoEdgeEnabled=!autoEdgeEnabled;put('autoEdge',autoEdgeEnabled);
  byId('autoEdge').setAttribute('aria-pressed',String(autoEdgeEnabled));sound();
  toast(autoEdgeEnabled?'다음 재단부터 가장자리를 바로 눌러요.':'다음 재단부터 가장자리를 그대로 둬요.')
 })
}
function finishCutEdge(l){
 if(!autoEdgeEnabled)return;
 const shape=l.fragment||l.custom||S.masks?.find(m=>m.id===l.part);
 const width=shape?Math.min(shape.w,shape.h):320;
 const radius=Math.max(6,Math.min(33,Math.round(width*.11)));
 (l.ops||=[]).push({mode:'edge',face:'front',instant:true,sculpt:true,auto:true,all:true,force:.56,radius,points:[]});
 l.rev=makeid()
}
const cutPlane=()=>Assembly.pick()||S.layers[0],cutCoords=(x,y)=>S.pos(x,y,cutPlane());
// The backing keeps its identity and origin: only its silhouette is editable.
// Cutting a copy from the original artwork stays available when locked.
const editingBase=()=>!S.solo&&base()&&!!S.layers[0]?.cutUnlocked;
const cuttingPaper=()=>tool==='free'&&(!!S.solo||editingBase());
const openCut=()=>cuttingPaper()&&splitMode==='line';
let verticalCut=false,cutHover=null;
const cutPoint=p=>cuttingPaper()?p.map(Math.round):[clamp(Math.round(p[0]),0,S.w),clamp(Math.round(p[1]),0,S.h)];
const shapeEdit=op=>['inside','outside','erasePart','trim','restore'].includes(op.mode);
function toggleBaseCut(){
 if(S.solo||gesture||ShelfTrim.pending())return;
 const card=S.layers[0],unlock=!card.cutUnlocked;
 cancelPoints();ShelfTrim.reset();stopOrbit();if(S.back)Reverse.leave();main.classList.remove('panel','rackOpen');
 edit(()=>{
  selected='base';S.focusUntil=0;
  if(unlock){
   card.cutUnlocked=true;
   if(tool!=='free'&&tool!=='restore'){tool='trim';modes.trim='trim'}
   if(splitMode==='wire')splitMode='loop'
  }else delete card.cutUnlocked
 });
 reveal();sound();
 toast(unlock?'배경 재단을 열었어요. 다듬기나 자유 재단으로 오려 보세요.':'배경 카드의 모양을 잠갔어요.')
}
function restoreBaseCut(){
 if(!editingBase()||gesture||ShelfTrim.pending())return;
 cancelPoints();ShelfTrim.reset();
 edit(()=>{
  const card=S.layers[0];
  card.ops=(card.ops||[]).filter(op=>!shapeEdit(op));
  card.rev=makeid();S.focusUntil=0
 });
 sound();toast('배경 카드의 원래 윤곽을 복원했어요.')
}
const brushLimit=()=>tool==='press'?100:120;
const edgeTool=()=>tool==='press'&&modes.press==='edge';
let modes={trim:'trim',restore:'restore',press:'raise',paint:'paint'};
let spot=true;
let sizes={trim:16,restore:32,press:72,paint:21,resin:28},opacity=.8,force=.72,ink='#ff8a70';
const palette=['#fff2d7','#ffd163','#ff8a70','#d84b50','#693a32','#273b50','#3880bb','#53ad9b','#99c963','#ae91ec','#000000'];
const brushTool=()=>['trim','restore','press','paint'].includes(tool)||(tool==='resin'&&spot),lasso=()=>tool==='trim'&&['inside','outside'].includes(modes.trim);
const isTray=(l=S.solo)=>l&&S.tray.includes(l);
const clearHover=()=>{cutHover=null;S.bendHover=null;byId('tip').style.display='none';S.hover=null;S.brush=null;S.request()};
function cancelPoints(){corners=[];S.stroke=[];S.strokeId=null;clearHover()}
function chooseTool(t){
 if(!current||gesture)return;
 Reverse.settle();
 if(S.back&&!['press','paint','bend','cross'].includes(t))Reverse.leave();
 if(ShelfTrim.picking())ShelfTrim.cancel();
 cancelPoints();stopOrbit();main.classList.remove('panel','rackOpen');
 if(Assembly.editing()&&(['cut','free'].includes(t)||S.single))S.home();
 if(t==='frame'||t==='border'){render();frameDialog(t);return}
 if(t==='free'&&editingBase()&&splitMode==='wire')splitMode='loop';
 if(t!=='move')Tweezers.reset();
 tool=t;
 if(t==='bend'||t==='cross')BendTool.enter();else AreaTool.leave();
 S.focusUntil=0;sound();render()
}
English.add({'도구 이름 숨기기':'Hide tool names','도구 이름 표시':'Show tool names'});
let compactTools=get('compactTools',false)===true;
function renderTools(){
 const box=byId('tools'),activeName=tools[tool]||'공예 도구';
 // The numbered shortcuts and tutorial both depend on the original button order.
 const item=id=>{
  const on=id===tool&&!S.orbit;
  const rule=id==='press'||id==='paint'?'<i class="toolRule" aria-hidden="true"></i>':'';
  return rule+'<button class="tool '+(on?'active':'')+'" aria-pressed="'+on+'" aria-label="'+tools[id]+'" data-tool="'+id+'">'+toolArt[id]+'<span>'+tools[id]+'</span></button>'
 };
 box.innerHTML='<button type="button" id="toolNames"><span></span><svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path/></svg></button>'+
  Object.keys(tools).map(item).join('');
 const toggle=byId('toolNames'),label=toggle.querySelector('span');
 function layout(){
  box.classList.toggle('compactTools',compactTools);
  const name=compactTools?'도구 이름 표시':'도구 이름 숨기기';
  toggle.title=name;toggle.setAttribute('aria-label',name);
  toggle.setAttribute('aria-expanded',String(!compactTools));
  toggle.querySelector('path').setAttribute('d',compactTools?
   'M3 4h1m4 0h9M3 10h1m4 0h9M3 16h1m4 0h9':
   'M3 3h5v5H3zM12 3h5v5h-5zM3 12h5v5H3zM12 12h5v5h-5z');
  label.textContent=compactTools?activeName:'공예 도구'
 }
 layout();
 toggle.onclick=()=>{
  if(gesture)return;
  compactTools=!compactTools;put('compactTools',compactTools);layout();
  // Refit the front preview above the tray without touching the camera.
  if(S.back)window.dispatchEvent(new Event('resize'));
  Tutorial.sync()
 };
 box.querySelectorAll('[data-tool]').forEach(el=>{
  const id=el.dataset.tool;
  el.onclick=()=>chooseTool(id);
  el.onpointerenter=el.onfocus=()=>{if(compactTools)label.textContent=tools[id]};
  el.onpointerleave=el.onblur=()=>{if(compactTools)label.textContent=activeName}
 })
}
// Adhesive presets set an initial height. Fine adjustments keep the material.
function setBond(l,index){
 l.bond=bonds[index];l.gap=steps[index];Depth.sync(l)
}
function bondLabel(l){
 const i=bonds.indexOf(l.bond);
 return (l.tapedTo?'<b class="tapeMark">'+(Tape.anchored(l)?'고정':'연결')+'</b>':'')+Depth.badge(l)+(i<0?'':'<i class="bondDot '+bonds[i]+'" title="'+adhesives[i]+'"></i>'+['풀','양면','검은 양면','폼'][i]+' · ')+l.gap.toFixed(1)+' mm'+(l.resin?icon('drop'):'')
}
function bondChoices(active,attr){
 return adhesives.map((name,i)=>{
  const chosen=i===active;
  return '<button '+attr+'="'+i+'" class="bondOption '+(chosen?'active chosen':'')+'" aria-pressed="'+chosen+'" aria-label="'+name+' '+steps[i].toFixed(1)+' mm"><i class="bondSample '+bonds[i]+'" aria-hidden="true"></i><span>'+name+'<small>'+steps[i].toFixed(1)+' mm</small></span></button>'
 }).join('')
}
function bondPanel(box){
 const l=cur(),stack=S.solo?Assembly.members(S.solo).filter(m=>m===S.solo||!m.hidden):Assembly.flatten(S.layers.filter(m=>!m.hidden)).filter(m=>!m.hidden);
 const i=stack.indexOf(l),valid=i>0;
 const under=valid?(Tape.measure(l,stack,true)?.parent||S.layers[0]):null;
 const available=Assembly.available().length>0;
 const display=valid?l:S.solo||S.layers[0];
 const targetName=PieceNames.display(display)+(display!==S.solo&&Assembly.carried(display).length>1?' 묶음':'');
 box.innerHTML='<div class="bondInfo"><canvas width="120" height="120"></canvas><div><small>'+(valid?'붙일 조각':S.solo?'바탕 조각':'배경 카드')+'</small><b></b><span></span></div></div>'+
  (valid?'<button id="applyBond"><i class="bondDot '+bonds[glue]+'"></i>'+adhesives[glue]+' 붙이기</button>':'')+
  '<div class="layerActions bondActions">'+(available?'<button id="fromTray">'+icon('rack')+'선반에서 붙이기</button>':'')+(valid?'<button id="bondSide">'+icon('turn')+(S.yaw||S.pitch?'평면 보기':'옆에서 보기')+'</button>':'')+'</div>';
 box.querySelector('b').textContent=targetName;
 const message=box.querySelector('span');
 message.textContent=valid?(l.tapedTo?'붙인 곳 · ':'붙일 곳 · ')+under.name:l.hidden?'숨김을 해제해 주세요.':available?'선반에서 조각을 골라 보세요.':stack.length>1?'붙일 조각을 골라 주세요.':'먼저 조각을 오려 주세요.';
 message.title=message.textContent;
 S.thumbnail(display,box.querySelector('canvas'));
 action('applyBond',()=>{if(valid)applyBond(l)});
 action('fromTray',Assembly.picker);
 action('bondSide',()=>{
  const tilted=S.yaw||S.pitch||S.auto;
  stopOrbit();clearHover();S.focusUntil=0;S.targetSpread=S.explode=0;
  if(tilted)flatPose();else{S.yaw=-1.04;S.pitch=-.23}
  main.classList.remove('panel');render();sound()
 })
}
function applyBond(target){Tape.apply(target,glue)}
function renderContext(){
 if(!current)return;
 const ctx=byId('context');ctx.innerHTML='';
 const hints={
  cut:S.solo?'겹치는 도안이나 떨어진 파편을 눌러 나누세요':'눌러서 오리기 · 우클릭 드래그로 회전',
  free:cuttingPaper()?(corners.length?corners.length<(openCut()?2:3)?'점을 더 찍어 주세요':'자르기 또는 Enter로 결과 미리보기':openCut()?'조각을 가로질러 그리거나 양쪽에 점을 찍으세요':'오려낼 부분을 둘러 그리세요'):corners.length?'시작점을 누르거나 조각 떼기를 눌러 주세요':'둘러 그리거나 꼭짓점을 하나씩 찍어 보세요',
  move:Tape.locked(cur())?'고정된 조각 · 접착을 풀면 옮길 수 있어요':!S.solo&&Assembly.grouped(cur())?'묶음 이동 · 연결을 골라 테이프를 뗄 수 있어요':Tweezers.active()?'핀셋 고정 · 아무 곳이나 끌어 미세 이동 · 방향키 1px':S.solo&&!Assembly.editing()?'선반의 다른 조각을 가져와 붙이세요':'조각 드래그 · 방향키 1px · Shift + 방향키 10px',
  glue:S.solo&&!Assembly.editing()?'위에서 재료를 고르고 선반의 조각을 누르세요':'조각을 누르면 바로 아래 받침에 고정 · '+adhesives[glue]+' '+steps[glue].toFixed(1)+' mm',
  resin:spot?(resin?'빛을 줄 곳만 칠하세요 · 우클릭으로 기울여 광택 확인':'문지른 곳의 레진만 지워요'):(resin?'한 번 누르면 그 종이 전체를 코팅해요':'한 번 누르면 그 종이의 레진이 모두 지워져요'),
  restore:'조각의 잘린 가장자리에서 바깥으로 문질러 원본을 되살리세요',
  trim:editingBase()?'배경 카드 다듬는 중 · 안쪽 제거로 구멍을 낼 수 있어요':lasso()?'둘러 그려 잘라내기 · Shift + 클릭으로 파편 삭제':'가장자리를 문지르세요 · Shift + 클릭으로 파편 삭제',
  bend:tool==='bend'?BendTool.hint():'',
  cross:tool==='cross'?BendTool.hint():'',
  press:modes.press==='unpress'?'문지른 곳의 엠보싱만 지워요':S.back?'앞면 미리보기에서 위치를 확인하며 뒷면을 눌러 보세요':edgeTool()?'조각 끝을 누르거나 쓸어 주세요 · 우클릭으로 회전':'문질러 볼록하게 · Alt를 누르고 문질러 지우기',
  paint:EdgePaint.active()?'잘린 가장자리를 따라 그려요 · 우클릭으로 회전':S.back?'뒷면에 색칠해요 · F로 앞면으로 돌아가기':'보이는 표면을 따라 칠해요 · 우클릭으로 회전'
 };
 if(tool==='free'&&verticalCut&&(!openCut()||corners.length<2)){
  hints.free=openCut()?'수직선 고정 · 조각 위에서 아래까지 선을 그으세요':'수직선 고정 · 다른 방향으로 이으려면 고정을 끄세요'
 }
 byId('hint').querySelector('span').textContent=S.compare?'원본을 보고 있어요. 원본 비교를 다시 누르세요':S.orbit?'드래그로 회전 · Shift를 누르고 좌우로 드래그하면 화면 회전 · R로 원래 각도':hints[tool];
 let html='';
 const cutButton=()=>'<button class="active cutConfirm" id="finishCut" '+(corners.length<(openCut()?2:3)?'disabled':'')+'>'+icon('scissors')+(cuttingPaper()?'자르기':'조각 떼기')+'</button>';
 if(tool==='free'&&corners.length){
  html='<button id="cancelCut">취소</button><button id="unpoint">'+icon('undo')+'한 점 뒤로</button>'+cutButton()
 }else if(cuttingPaper()||S.solo&&tool==='cut'){
  if(tool==='free'){
   const modes={line:'선으로 자르기',loop:'둘러 오리기'};
   if(S.solo)modes.wire='자석 올가미';
   html=Object.entries(modes).map(([k,v])=>'<button data-split="'+k+'" aria-pressed="'+(splitMode===k)+'" class="'+(splitMode===k?'active':'')+'">'+v+'</button>').join('');
   html+=cutButton()
  }
  else html='<button class="active">도안 재단</button><button id="switchFree">자유 재단</button><button data-split="wire">자석 올가미</button>'
 }else if(tool==='free'||tool==='cut'){
  html='<button data-dest="tray" class="'+(sendToTray?'active':'')+'">'+icon('rack')+'선반에 두기</button><button data-dest="card" class="'+(!sendToTray?'active':'')+'">'+icon('layers')+'바로 겹치기</button>'
  if(tool==='free'&&!base()&&!cur().hidden)html+='<button id="cutLayer">선으로 자르기</button>'
 }else if(tool==='glue'){
  html=bondChoices(glue,'data-option')+'<button id="tune" aria-label="붙이기 설정">'+icon('tune')+'</button>'
 }else if(tool==='resin'){
  html=['부분','전체'].map((v,i)=>'<button data-pour="'+i+'" aria-pressed="'+(spot===!i)+'" class="'+(spot===!i?'active':'')+'">'+v+'</button>').join('')+'<i class="pourRule"></i>';
  html+=[1,2,0].map(i=>'<button data-option="'+i+'" title="'+materials[i]+'" aria-pressed="'+(i===resin)+'" class="'+(i===resin?'active':'')+'">'+(i?'<span class="dot '+(i===1?'clear':'pearl')+'"></span>':icon('x'))+['지우개','투명','오팔'][i]+'</button>').join('');
  if(spot)html+='<button id="tune" aria-label="레진 반경 설정">'+icon('tune')+'</button>'
 }else if(tool==='move'){
  if(S.solo)html=Assembly.editing()?'<button id="alignPart" '+(cur()===S.solo?'disabled':'')+'>'+icon('center')+'원래 위치</button><button id="centerPart" '+(cur()===S.solo?'disabled':'')+'>가운데로</button>':'<button id="startStack">'+icon('plus')+'선반에서 가져오기</button>';
  else html='<button id="recenter" '+(base()?'disabled':'')+'>'+icon('center')+'제자리로</button><button id="recenterAll">모두 정렬</button>';
  html+=Depth.button()
 }else if(tool==='bend'||tool==='cross'){
  html=BendTool.toolbar()
 }else if(tool==='restore'){
  html=RepairBrush.toolbar()
 }else if(brushTool()){
  const options={trim:{trim:'깎기',restore:'복원',inside:'안쪽 제거',outside:'바깥 제거'},press:{raise:S.back?'앞면 볼록':'볼록',edge:'가장자리'},paint:{paint:'붓',unpaint:'색 지우기',side:'옆면 칠하기'}}[tool];
  html=Object.entries(options).map(([k,v])=>'<button data-mode="'+k+'" class="'+(modes[tool]===k?'active':'')+'">'+(k==='paint'?'<i class="dot inkdot" style="background:'+ink+'"></i>':'')+v+'</button>').join('')+'<button id="tune" title="도구 설정">'+icon('tune')+'</button>'
 }
 if(S.orbit)html='<button class="active" id="resumeEdit">'+icon('pen')+'편집 계속하기</button>';
 if(S.compare)html='<button class="active" id="resumeEdit">'+icon('compare')+'작품 보기</button>';
 if(html)ctx.innerHTML='<div class="choice">'+html+'</div>';
 if((tool==='bend'||tool==='cross')&&!S.orbit&&!S.compare)BendTool.bind();
 action('restoreGuide',RepairBrush.toggle);
 action('resumeEdit',()=>{stopOrbit();render()});
 action('cancelCut',()=>{cancelPoints();renderContext()});
 action('unpoint',()=>{corners.pop();refreshPoints()});action('finishCut',finishPolygon);
 action('switchFree',()=>chooseTool('free'));
 action('cutLayer',()=>{
  if(gesture||base()||S.solo)return;
  splitMode='line';openSolo(cur());
  if(tool!=='free')chooseTool('free')
 });
 ctx.querySelectorAll('[data-split]').forEach(el=>el.onclick=()=>{
  if(splitMode===el.dataset.split&&tool==='free')return;
  splitMode=el.dataset.split;tool='free';cancelPoints();sound();render()
 });
 action('sameNext',Depth.toggle);
 action('alignPart',()=>Assembly.position('original'));
 action('centerPart',()=>Assembly.position('center'));
 action('startStack',Assembly.picker);
 action('recenter',()=>{if(!base()&&Tape.canMove(cur()))edit(()=>Interlock.move(cur(),0,0))});
 action('recenterAll',()=>edit(Interlock.alignAll));
 action('tune',()=>{main.classList.add('panel');main.classList.remove('rackOpen')});
 ctx.querySelectorAll('[data-pour]').forEach(el=>el.onclick=()=>{
  if(gesture)return;
  spot=el.dataset.pour==='0';clearHover();sound();render()
 });
 ctx.querySelectorAll('[data-option]').forEach(el=>el.onclick=()=>{
  if(gesture)return;
  if(tool==='glue')glue=Number(el.dataset.option);else resin=Number(el.dataset.option);
  clearHover();renderProperties();sound();renderContext()
 });
 ctx.querySelectorAll('[data-mode]').forEach(el=>el.onclick=()=>{
  if(gesture)return;
  if(tool==='trim'&&el.dataset.mode==='restore'){chooseTool('restore');return}
  modes[tool]=el.dataset.mode;cancelPoints();sound();renderProperties();renderContext();
  if(EdgePaint.active()){main.classList.add('panel');main.classList.remove('rackOpen');byId('inspector').scrollTop=0}
 });
 ctx.querySelectorAll('[data-dest]').forEach(el=>el.onclick=()=>{
  sendToTray=el.dataset.dest==='tray';put('sendToTray',sendToTray);sound();renderContext()
 });
 canvas.style.cursor=space||S.orbit||tool==='move'?'grab':tool==='free'||tool==='bend'||tool==='cross'||brushTool()?'crosshair':'default';
 const bar=byId('soloBar');bar.innerHTML='';
 if(S.solo){
  bar.innerHTML='<button id="backToCard">'+icon('x')+(isTray()?'선반에 두기':'편집 마치기')+'</button><button id="soloAction">'+icon(isTray()?'layers':'rack')+(isTray()?'카드에 올리기':'선반으로')+'</button>';
  Assembly.bar();
  action('backToCard',()=>exitSolo());action('soloAction',()=>isTray()?place(S.solo):park(S.solo))
 }
 if(tool==='free'&&!Finder.active()){
  byId('undo').disabled=!corners.length&&!undo.length;
  byId('redo').disabled=!!corners.length||!redo.length
 }
 if(!ShelfTrim.pending())Finder.context();
 ShelfTrim.context();LessonGuide.sync()
}
function renderProperties(){
 const box=byId('properties');box.innerHTML='';
 if(ShelfTrim.pending()){ShelfTrim.properties(box);return}
 if(Finder.active()){
  Finder.panel(box);edgeSwitch(box);
  if(!S.solo)MyArt.paperControl(box);
  return
 }
 if(tool==='glue'){bondPanel(box);return}
 if(tool==='move'){Tweezers.panel(box);LessonGuide.controls(box);return}
 if(cuttingPaper()||S.solo&&tool==='cut'){
  const note=tool==='cut'?'분리할 도안이나 떨어진 부분을 누르세요.':openCut()?'조각 바깥에서 반대쪽 바깥까지 선을 긋거나 두 점을 찍고 자르기를 누르세요.':'오려낼 부분을 둘러 그리거나 점을 찍고 자르기를 누르세요.';
  const title=editingBase()?'배경 카드 재단':isTray()?'선반에서 다듬기':'조각 재단';
  box.innerHTML='<div class="propTitle">'+title+'</div><p>'+note+'</p>';
  if(cuttingPaper()||isTray()){
   box.innerHTML+='<p>재단 미리보기에서 한쪽만 남기거나 두 조각을 모두 보관할 수 있어요.</p>';
   if(isTray())box.innerHTML+='<p>기준점을 찍으면 그쪽을 먼저 선택해요.</p>'
  }else box.innerHTML+='<p>한 조각은 카드에 남고 나머지는 선반으로 가요.</p>';
  verticalSwitch(box);edgeSwitch(box);return
 }
 if(tool==='free'||tool==='cut'){verticalSwitch(box);edgeSwitch(box);return}
 if(tool==='bend'||tool==='cross'){BendTool.panel(box);return}
 if(!brushTool())return;
 const slider=(id,name,min,max,val,unit)=>'<label class="propSlider">'+name+'<input type="range" aria-label="'+name+'" id="'+id+'" min="'+min+'" max="'+max+'" value="'+val+'" style="--val:'+100*(val-min)/(max-min)+'%"><output>'+val+unit+'</output></label>';
 const title={trim:'가장자리 다듬기',restore:'잘린 부분 복원',press:'볼 스타일러스',paint:'색상과 붓',resin:resin?'부분 레진':'레진 지우개'}[tool];
 let html=tool==='press'||S.back?Reverse.prefix():'';
 if(EdgePaint.active())html+=EdgePaint.tools()+'<div class="propTitle edgeDetail">직접 칠하기</div>';
 else if(!S.back)html+='<div class="propTitle">'+title+'</div>';
 if(tool==='paint')html+='<div id="swatches">'+palette.map(col=>'<button title="'+col+'" class="swatch '+(col===ink?'chosen':'')+'" data-ink="'+col+'" style="background:'+col+'"></button>').join('')+'<label id="customInk" title="직접 색 고르기">'+icon('plus')+'<input type="color" value="'+ink+'" aria-label="직접 색 고르기" id="color"></label></div>';
 if(tool==='trim'&&!S.solo&&base())html+='<p class="baseNote">'+(editingBase()?'배경만 다듬어요. 안쪽 제거로 구멍을 내거나 바깥 제거로 원하는 윤곽을 남기세요.':'배경 카드를 다듬으려면 레이어의 자물쇠를 풀어 주세요.')+'</p>';
 if(!lasso())html+=slider('size','반경',1,brushLimit(),sizes[tool],'px');
 else html+='<p>선을 그리면 양 끝이 연결돼요. 떨어진 파편은 Shift를 누르고 클릭해 지워요.</p>';
 if(tool==='restore')html+=RepairBrush.panel();
 if(tool==='resin')html+='<p>'+(resin?'점을 찍거나 선을 그려요. 처음 누른 종이 안에서만 반짝여요.':'전체 코팅 위에서도 원하는 부분만 지울 수 있어요.')+'</p>';
 if(tool==='press'&&modes.press!=='unpress')html+=slider('pressure','세기',5,100,Math.round(force*100),'%');
 if(tool==='press')html+='<div class="stockGauge"><span>종이 두께</span><b id="localGauge"></b><i></i></div>';
 if(tool==='press'&&modes.press==='raise'){
  const piece=S.back?Reverse.target():cur();
  html+='<button id="dome" class="reverseAction" '+(!piece||piece.hidden&&!S.solo?'disabled':'')+' title="세기에 맞춰 윤곽 안쪽을 둥글게 올려요">'+icon('pen')+'안쪽 전체 볼록</button>'+
   '<p class="raiseHint">테두리는 고정하고 기존 볼록 자국은 고른 곡면으로 바꿔요.</p>'
 }
 if(edgeTool()&&!S.back)html+='<button id="pressAll" '+(base()||(!S.solo&&cur().hidden)?'disabled':'')+'>'+icon('pen')+'테두리 전체 누르기</button><p>'+(base()?'선반이나 레이어에서 누를 조각을 고르세요.':'가장자리를 한 번 눌러 보세요. 안쪽 구멍의 단면도 둥글게 눌러요.')+'</p>';
 if(S.back&&edgeTool())html+='<button id="pressAll" class="reverseAction">테두리 전체 누르기</button>';
 if(tool==='press')html+='<div class="layerActions pressureView"><button id="edgeSide">'+icon('turn')+'옆에서 보기</button><button id="rawPaper" title="누르고 있는 동안 엠보싱 전 모습 보기" '+(!S.sprite(S.back?Reverse.target():cur()).field?'disabled':'')+'>'+icon('compare')+'꾹 눌러 비교</button></div>';
 if(tool==='press')html+=Reverse.controls();
 if(tool==='paint'){
  html+=slider('opacity','농도',5,100,Math.round(opacity*100),'%');
  html+=EdgePaint.active()?'<p class="edgeTip">선택한 조각의 옆면을 따라 그려요. 앞뒷면의 그림은 그대로예요.</p>':
   '<button id="edgeGo">'+icon('layers')+'옆면 칠하기'+icon('down')+'</button>'
 }
 if(S.back&&tool==='paint')html+=Reverse.controls();
 box.innerHTML=html;
 if(S.back&&tool==='paint')Reverse.bindPanel();
 if(tool==='press'){
  Reverse.bindPanel();measureStock(S.back?Reverse.target():cur(),S.brush?.probe);
  if(!S.back)edgeSwitch(box);
  if(!S.back&&cur().ops?.some(o=>o.auto)){
   box.insertAdjacentHTML('beforeend','<button id="unroll">'+icon('undo')+'이 조각의 자동 엠보싱 지우기</button>');
   action('unroll',()=>{const l=cur();edit(()=>{l.ops=l.ops.filter(o=>!o.auto);l.rev=makeid();clearHover()});sound()})
  }
 }
 action('edgeSide',()=>{
  stopOrbit();clearHover();S.focusUntil=0;
  S.yaw=1.12;S.pitch=-.14;
  main.classList.remove('panel');render();sound()
 });
 const compareButton=byId('rawPaper');
 if(compareButton){
  const before=()=>{S.rawPaper=(S.back?Reverse.target():cur()).id;clearHover();S.request()};
  const after=()=>{S.rawPaper=null;S.request()};
  compareButton.onpointerdown=e=>{if(e.button===0&&!compareButton.disabled){compareButton.setPointerCapture(e.pointerId);before()}};
  compareButton.onpointerup=compareButton.onpointercancel=compareButton.onlostpointercapture=compareButton.onblur=after;
  compareButton.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();e.stopPropagation();before()}};
  compareButton.onkeyup=after
 }
 action('pressAll',()=>{
  if(S.back){Reverse.all('edge');return}
  const l=cur();if(!l||base()||gesture||!edgeTool())return;
  edit(()=>{(l.ops||=[]).push({mode:'edge',face:'front',instant:true,sculpt:true,radius:sizes.press,force,points:[],all:true});l.rev=makeid();S.focusUntil=0;clearHover()});
  sound();toast('테두리를 눌렀어요. 우클릭으로 기울여 보세요.',1550)
 });
 const bind=(id,fn,u)=>{let el=byId(id);if(!el)return;el.oninput=()=>{fn(+el.value);el.style.setProperty('--val',(el.value-el.min)/(el.max-el.min)*100+'%');el.nextElementSibling.textContent=el.value+u}};
 bind('size',n=>sizes[tool]=n,'px');bind('pressure',n=>force=n/100,'%');bind('opacity',n=>opacity=n/100,'%');
 if(EdgePaint.active())EdgePaint.bind();
 action('edgeGo',()=>{if(!gesture){modes.paint='side';cancelPoints();renderProperties();renderContext();byId('inspector').scrollTop=0;sound()}});
 const changeColor=val=>{ink=val;if(EdgePaint.active())EdgePaint.change();else modes.paint='paint';box.querySelectorAll('.swatch').forEach(b=>b.classList.toggle('chosen',b.dataset.ink===ink));byId('color').value=ink;renderContext()};
 box.querySelectorAll('.swatch').forEach(b=>b.onclick=()=>changeColor(b.dataset.ink));
 if(byId('color'))byId('color').oninput=e=>changeColor(e.target.value)
}
function openSolo(l){
 if(!l||l.id==='base')return;
 ShelfTrim.reset();if(!S.solo)lastMode=tool;
 cancelPoints();stopOrbit();S.targetSpread=S.explode=0;
 if(isTray(l))trayPick=l.id;else selected=l.id;
 S.solo=l;S.joint=Assembly.handle(l.attached?.at(-1)||l).id;S.anim=null;S.pour=null;S.focusUntil=0;
 if(tool==='bend'||tool==='cross')BendTool.enter();
 else if(Assembly.grouped(l))tool='move';
 else if(!brushTool()&&tool!=='resin')tool=(isTray(l)||tool==='free')?'free':'trim';
 main.classList.remove('panel','rackOpen');S.home();render();sound()
}
function exitSolo(refresh=true){
 if(S.back)Reverse.leave();
 if(!S.solo)return;
 ShelfTrim.reset();S.solo=null;S.joint=null;S.single=null;S.targetSpread=S.explode=0;cancelPoints();tool=lastMode;S.home();main.classList.remove('panel','rackOpen');
 if(refresh)render()
}
function renderTray(){renderPieces();if(typeof Rack!=='undefined')Rack.sync()}
function renderPieces(){
 const holder=byId('pieces'),pos=holder.scrollTop;
 holder.innerHTML='';byId('rackAction').innerHTML='';
 byId('nr').textContent=byId('miniNr').textContent=S.tray.length;
 if(!S.tray.length){
  holder.innerHTML='<div class="emptyTray">'+icon('scissors')+'오린 조각을 여기에 모아요</div>';return
 }
 for(let l of S.tray){
  const el=document.createElement('button');el.className='piece'+(trayPick===l.id?' chosen':'');el.draggable=true;
  el.title=PieceNames.display(l)+' 크게 편집';el.setAttribute('aria-label',el.title);el.innerHTML='<canvas width="150" height="150"></canvas><span></span>';PieceNames.write(el.lastChild,l,true);
  if(l.external)el.classList.add('outsidePiece');
  S.thumbnail(l,el.firstChild);holder.appendChild(el);
  Assembly.trayButton(l,el,holder);
  el.onclick=()=>{
   if(gesture||!isTray(l))return;
   if(tool==='glue'&&!S.solo){Assembly.picker(l)}
   else if(S.solo&&l!==S.solo&&tool==='glue')Assembly.attach(l);
   else openSolo(l)
  };
  el.onpointerdown=e=>{if(e.button===0&&e.shiftKey){e.preventDefault();removeWhole(l)}};
  el.ondragstart=e=>{dragItem=l;e.dataTransfer.setData('text/plain',l.id);e.dataTransfer.effectAllowed='move';main.classList.add('draggingTray')};
  el.ondragend=()=>{dragItem=null;main.classList.remove('draggingTray');holder.querySelectorAll('.target').forEach(e=>e.classList.remove('target'))};
  el.ondragover=e=>{if(isTray(dragItem)&&dragItem!==l){e.preventDefault();el.classList.add('target')}};
  el.ondragleave=()=>el.classList.remove('target');
  el.ondrop=e=>{
   if(!isTray(dragItem))return;
   e.preventDefault();e.stopPropagation();
   if(dragItem!==l)edit(()=>{const idx=S.tray.indexOf(l);S.tray.splice(S.tray.indexOf(dragItem),1);S.tray.splice(idx,0,dragItem)});
   main.classList.remove('draggingTray');dragItem=null;sound()
  }
 }
 holder.scrollTop=pos;
 let piece=S.tray.find(l=>l.id===trayPick)||S.tray[0];
 byId('rackAction').innerHTML='<button id="placePiece">'+icon('layers')+'카드에 올리기</button>';
 if(tool==='glue'&&!S.solo){
  byId('placePiece').innerHTML=icon('layers')+'선반에서 붙이기';action('placePiece',Assembly.picker)
 }else action('placePiece',()=>place(piece));
 if(S.solo)byId('rackAction').innerHTML='<div class="editingNote">'+(Assembly.available().length?(tool==='glue'?'조각을 누르면 바로 붙어요':'＋로 붙이거나 작업대로 끌어오세요'):'선반의 조각을 편집 중이에요')+'</div>'
}
function park(l){
 if(!l||l.id==='base'||!S.layers.includes(l)||Tape.anchored(l)&&!Tape.canMove(l))return;
 edit(()=>{
  exitSolo(false);const i=S.layers.indexOf(l);S.layers.splice(i,1);l.hidden=false;Depth.leave(l);
  S.tray.unshift(l);trayPick=l.id;selected=S.layers[Math.max(0,i-1)].id;S.hover=null;S.focusUntil=0
 });newInTray();sound('glue')
}
function place(l,xy,material=null){
 if(!l||!S.tray.includes(l))return;
 edit(()=>{
  exitSolo(false);stopOrbit();S.tray.splice(S.tray.indexOf(l),1);trayPick=S.tray[0]?.id;
  if(xy&&(!l.frame||!snapEnabled)){
   let m=Assembly.bounds(Assembly.members(l));moveLayer(l,l.x+xy[0]-m.x-m.w/2,l.y+xy[1]-m.y-m.h/2,true)
  }
  if(material===null)Assembly.loose(l);
  l.hidden=false;Depth.insert(S.layers,l,cur());selected=l.id;tool='move';
  const parent=material!==null?Tape.connect(l,material):null;
  if(parent)toast(l.name+' → '+parent.name+' · 붙였어요.');
  else{pop(l);if(material!==null)toast('받침과 겹치지 않아 조각만 올렸어요.')}
 });reveal();main.classList.remove('rackOpen','draggingTray');sound('glue')
}
function newInTray(){
 byId('rack').classList.remove('folded');byId('pieces').scrollTop=0;
 for(let el of [byId('rack'),byId('rackMini')])el.animate([{filter:'brightness(1.23)'},{filter:'brightness(1)'}],{duration:500})
}
action('rackMini',()=>{main.classList.toggle('rackOpen');main.classList.remove('panel');byId('rack').classList.remove('folded')});
action('foldRack',()=>{if(main.classList.contains('rackOpen'))main.classList.remove('rackOpen');else byId('rack').classList.toggle('folded')});
let rack=byId('rack');
rack.ondragover=e=>{if(dragItem&&!isTray(dragItem)){e.preventDefault();rack.classList.add('over')}};
rack.ondragleave=()=>rack.classList.remove('over');
rack.ondrop=e=>{e.preventDefault();rack.classList.remove('over');if(dragItem)park(dragItem);dragItem=null};
canvas.ondragover=e=>{if(isTray(dragItem))e.preventDefault()};
canvas.ondrop=e=>{
 e.preventDefault();
 if(isTray(dragItem)){
  if(S.solo){
   const plane=S.single||S.solo,p=S.pos(...local(e),plane,true);
   const drop=[p[0]+plane.x-S.solo.x,p[1]+plane.y-S.solo.y];
   if(dragItem!==S.solo)Assembly.attach(dragItem,drop)
  }else{const p=S.pos(...local(e));place(dragItem,snapEnabled&&!S.atBase(p)?null:p,tool==='glue'?glue:null)}
 }
 dragItem=null;main.classList.remove('draggingTray')
};
function select(l,flash=false){
 if(!l)return;
 if(S.solo&&S.solo!==l)exitSolo(false);
 if(!S.solo&&selected!==l.id&&tool==='free'){
  cancelPoints();
  if(l.cutUnlocked&&splitMode==='wire')splitMode='loop'
 }
 selected=l.id;if(tool==='bend'||tool==='cross')BendTool.selectLayer();if(flash)highlight(l);
 render()
}
function highlight(l){S.focus=l;S.focusUntil=performance.now()+750;S.request()}
function renderLayers(){
 if(S.solo){Assembly.inspector();Assembly.mounting();Tape.controls(cur());return}
 const holder=byId('layers'),old=holder.scrollTop;
 holder.innerHTML='';byId('count').textContent=S.layers.length;
 for(let i=S.layers.length-1;i>=0;i--){
  const l=S.layers[i],el=document.createElement('div');el.dataset.index=i;
  el.className='layer'+(l.id===selected?' picked':'')+(l.hidden?' buried':'');
  el.draggable=i!==0;
  let label=l.hidden?'표시':'숨기기';
  const lock=btn('baseLock',l.cutUnlocked?'unlocked':'lock',l.cutUnlocked?'배경 카드 잠그기':'배경 카드 잠금 해제');
  el.innerHTML=(i?icon('grip'):lock)+'<canvas width="100" height="100" class="thumb"></canvas><button class="layername"><b></b><small>'+(i?bondLabel(l):l.cutUnlocked?'재단 가능':'잠김')+'</small></button>'+(i?'<button class="round" title="'+label+'" aria-label="'+label+'">'+icon(l.hidden?'hidden':'eye')+'</button>':'');
  PieceNames.stackLabel(el.querySelector('b'),l);S.thumbnail(l,el.querySelector('canvas'));holder.appendChild(el);
  el.onclick=()=>{select(l,true);sound()};
  if(!i){
   el.classList.toggle('baseOpen',!!l.cutUnlocked);
   el.querySelector('#baseLock').onclick=e=>{e.stopPropagation();toggleBaseCut()}
  }
  if(i)el.onpointerdown=e=>{if(e.button===0&&e.shiftKey){e.preventDefault();removeWhole(l)}};
  if(i){
   el.querySelector('.round').setAttribute('aria-label',PieceNames.display(l)+' '+label);
   el.querySelector('.round').onclick=e=>{e.stopPropagation();edit(()=>{l.hidden=!l.hidden});sound()};
   el.querySelector('.layername').after(PieceNames.button(l,Assembly.grouped(l)));
   el.ondragstart=e=>{dragItem=l;e.dataTransfer.setData('text/plain',String(i));e.dataTransfer.effectAllowed='move';el.classList.add('dragging')};
   el.ondragover=e=>{if(holder.querySelector('.dragging')){e.preventDefault();el.classList.add('target')}};
   el.ondragleave=()=>el.classList.remove('target');
   el.ondrop=e=>{e.preventDefault();if(holder.querySelector('.dragging'))reorder(Number(e.dataTransfer.getData('text/plain')),i)};
   el.ondragend=()=>{dragItem=null;rack.classList.remove('over');holder.querySelectorAll('.layer').forEach(v=>v.classList.remove('dragging','target'))}
  }
 }
 holder.scrollTop=old;
 byId('settings').innerHTML='<div class="keyline">'+icon('height')+'층간 간격<strong id="gap"></strong></div><div class="controlRow">'+btn('lower','minus','간격 줄이기')+'<input id="height" aria-label="층간 간격 mm" type="range" min="0" max="5" step="0.1" value="'+cur().gap+'" '+(base()?'disabled':'')+'>'+btn('higher','plus','간격 늘리기')+'</div><div class="bar">'+btn('raise','up','한 층 위로',base()||S.layers.at(-1)===cur())+btn('sink','down','한 층 아래로',base()||S.layers[1]===cur())+'<i class="vr"></i>'+btn('copy','copy','조각 복제',base())+btn('del','trash','조각 삭제',base())+'</div>';
 byId('settings').insertAdjacentHTML('beforeend','<div class="layerActions"><button id="solo" '+(base()?'disabled':'')+'>'+icon('solo')+'크게 편집</button><button id="putAway" '+(base()?'disabled':'')+'>'+icon('rack')+'선반으로</button></div>');
 if(base()){
  const open=editingBase(),row=byId('settings').querySelector('.layerActions');
  row.innerHTML='<button id="baseEdit">'+icon(open?'lock':'unlocked')+(open?'다시 잠그기':'잠금 해제')+'</button>'+
   '<button id="baseReset" '+(!open||!cur().ops?.some(shapeEdit)?'disabled':'')+'>'+icon('refresh')+'윤곽 복원</button>';
  action('baseEdit',toggleBaseCut);action('baseReset',restoreBaseCut)
 }else{action('solo',()=>openSolo(cur()));action('putAway',()=>park(cur()))}
 Depth.controls(cur());syncHeight();Tape.controls(cur());
 if(!Finder.active())MyArt.paperControl(byId('settings'),base());
 const h=byId('height');
 h.oninput=()=>{if(!sliderStart)sliderStart=snapState();adjust(+h.value)};
 h.onchange=()=>{if(sliderStart){commit(sliderStart);sliderStart=null;sound()}};
 action('lower',()=>edit(()=>adjust(cur().gap-.1)));
 action('higher',()=>edit(()=>adjust(cur().gap+.1)));
 action('raise',()=>reorder(S.layers.indexOf(cur()),S.layers.indexOf(cur())+1));
 action('sink',()=>reorder(S.layers.indexOf(cur()),S.layers.indexOf(cur())-1));
 action('copy',()=>duplicate(cur()));action('del',removeSelected);
 HeightBrowser.decorate()
}
function adjust(value){
 if(base())return;cur().gap=Math.round(clamp(value,0,5)*10)/10;Depth.sync(cur());syncHeight();
 const note=byId('layers').querySelector('.picked small');if(note)note.innerHTML=bondLabel(cur());
 highlight(cur());HeightBrowser.refresh()
}
function syncHeight(){
 const g=cur().gap;byId('gap').innerHTML=g.toFixed(1)+' <small>mm</small>';
 byId('height').value=g;byId('height').style.setProperty('--val',g*20+'%');
 byId('lower').disabled=base()||g<=0;byId('higher').disabled=base()||g>=5
}
function reorder(from,to){
 if(from<1||to<1||to>=S.layers.length||from===to)return;
 edit(()=>{exitSolo(false);const [v]=S.layers.splice(from,1);S.layers.splice(to,0,v);selected=v.id;highlight(v)});sound();reveal()
}
function reveal(){
 const box=byId('layers'),child=box.querySelector('.picked');if(!child)return;
 const r=box.getBoundingClientRect(),target=child.getBoundingClientRect();
 if(target.top<r.top)box.scrollTop+=target.top-r.top-3;
 else if(target.bottom>r.bottom)box.scrollTop+=target.bottom-r.bottom+3
}
function removeWhole(l){
 if(!l||l.id==='base')return;
 const parent=Assembly.owner(l);
 if(l!==parent){
  if(Tape.descendants(l).length){toast('이 조각 위의 테이프를 먼저 떼어 주세요.');return}
  edit(()=>{
   parent.attached.splice(parent.attached.indexOf(l),1);
   if(!parent.attached.length)delete parent.attached;
   if(parent===S.solo){
    S.joint=parent.attached?.at(-1)?.id||parent.id;
    tool=Assembly.grouped(parent)?'move':'free';
    if(!Assembly.grouped(parent))S.explode=S.targetSpread=0;
    S.home()
   }
   clearHover();S.focusUntil=0
  });sound('cut');toast('붙인 조각 삭제 · Ctrl/⌘ Z로 복구',1350);return
 }
 if(l===S.solo&&Assembly.grouped(l)){
  toast('바탕 조각이에요. 위에 붙인 조각부터 떼어내세요.');return
 }
 edit(()=>{
  if(l===S.solo)exitSolo(false);
  const list=isTray(l)?S.tray:S.layers,i=list.indexOf(l);if(i<0)return;
  list.splice(i,1);if(selected===l.id)selected=S.layers[Math.max(0,i-1)]?.id||'base';
  if(trayPick===l.id)trayPick=S.tray[0]?.id;
  S.focusUntil=0;clearHover()
 });sound('cut');toast('조각 삭제 · Ctrl/⌘ Z로 복구',1350)
}
function removeSelected(){removeWhole(cur())}
function removeAt(x,y){
 const l=S.atLayer(x,y);
 if(!l)return;
 if(l.id==='base'&&!editingBase()){toast('배경 카드를 다듬으려면 레이어의 자물쇠를 풀어 주세요.',1800);return}
 if(!S.solo&&Assembly.owner(l)!==l){removeWhole(Assembly.owner(l));return}
 const [u,v]=S.pixel(x,y,l);
 if(Pieces.disconnect(S.sprite(l).tex,u,v)){
  edit(()=>{(l.ops||=[]).push({mode:'erasePart',points:[[Math.floor(u),Math.floor(v)]]});l.rev=makeid();clearHover()});
  sound('cut');toast('파편만 지웠어요. · Ctrl/⌘ Z로 복구',1400)
 }else if(l.id==='base')toast('마지막 배경 조각은 지울 수 없어요.');else removeWhole(l)
}
function duplicate(l){
 if(ShelfTrim.picking()||gesture||!l||l.id==='base'||!capacity(Assembly.members(l).length))return;
 const d=normal(l),ids=new Map();
 for(const part of Assembly.members(d)){const id=makeid();ids.set(part.id,id);part.id=id}
 for(const part of Assembly.members(d)){
  if(ids.has(part.back))part.back=ids.get(part.back);
  for(const op of part.ops||[])if(op.mode==='tuck'&&ids.has(op.targetId))op.targetId=ids.get(op.targetId);
  if(part.tapedTo){
   if(ids.has(part.tapedTo))part.tapedTo=ids.get(part.tapedTo);
   else Tape.clear(part)
  }
 }
 Depth.copy(d);d.hidden=false;
 if(isTray(l)){
  const name=PieceNames.display(l).replace(/^복제 [0-9]+ · /,''),taken=new Set(Assembly.all().map(PieceNames.display));
  let n=1;while(taken.has('복제 '+n+' · '+name))n++;
  if(Assembly.grouped(l))d.groupName='복제 '+n+' · '+name;
  else d.name='복제 '+n+' · '+name;
  edit(()=>{S.tray.unshift(d);if(!isTray())trayPick=d.id});
  newInTray();sound();toast('선반에 복사본을 만들었어요. · Ctrl/⌘ Z로 취소');return
 }
 edit(()=>{
  if(Assembly.owner(l)!==l){
   Depth.insert(S.solo.attached,d,l,0);S.joint=d.id;tool='move';S.soloBox=null
  }else{exitSolo(false);Depth.insert(S.layers,d,l);selected=d.id;pop(d)}
 });sound('cut');reveal()
}
function pop(l){S.anim=Gravity.enabled()?{id:l.id,start:performance.now()}:null;S.focusUntil=0;S.hover=null;S.request()}
function capacity(n=1){const limit=current?.pieceLimit||32;if(Assembly.all().length+n<=limit+1)return true;toast('이 도안은 조각을 '+limit+'개까지 만들 수 있어요.');return false}
function cut(m,free=false){
 if(!capacity())return;
 const l={id:makeid(),name:m.name,part:m.id,x:0,y:0,gap:0,resin:0,hidden:false};
 if(free){
  // Self-crossing lassos and transparent artwork can leave detached scraps
  // even on the very first cut. Use a compact vector when no cleanup is needed.
  l.custom=m;
  const paper=S.original(l),parts=SplitLine.primary(paper.tex);
  if(!parts||parts[0].core<8){toast('그림이 있는 부분을 조금 더 크게 둘러 주세요.');return}
  if(parts.discarded){
   l.fragment=Recut.children(l,paper,parts,1)[0].fragment;
   delete l.custom
  }
 }
 edit(()=>{
  finishCutEdge(l);
  if(sendToTray){S.tray.unshift(l);trayPick=l.id;S.hover=null}
  else{Depth.insert(S.layers,l,cur());selected=l.id;pop(l)}
 });
 if(sendToTray){newInTray();toast(m.name+' · 선반에서 눌러 다듬어 보세요',1700)}
 else{reveal();toast(m.name+' 조각을 한 겹 올렸어요.',1300)}
 sound('cut')
}
function drawCut(points,polygon=false,forceLine=false){
 if(S.solo||cuttingPaper()){
  if(points.length<2)return;
  const [x,y]=points[0],[u,v]=points.at(-1);
  const closed=!forceLine&&(!openCut()||(points.length>3&&Math.hypot(u-x,v-y)*S.unit<10));
  const m=S.sprite(cutPlane());
  let parts=Recut.byStroke(m,points,closed);
  // If the pointer just missed the rim, continue the two end segments a little.
  if(!closed&&!parts){
   const extend=([a,b],[c,d])=>{
    let k=Math.min(12,8/S.unit)/Math.max(.01,Math.hypot(a-c,b-d));
    return [a+k*(a-c),b+k*(b-d)]
   };
   parts=Recut.byStroke(m,[extend(points[0],points[1]),...points,extend(points.at(-1),points.at(-2))],false)
  }
  splitPiece(parts,!closed,finishCutEdge);return
 }
 if(points.length<(polygon?3:5)){toast('드래그해서 잘라낼 영역을 그려 주세요.');return}
 let x1=S.w,x2=0,y1=S.h,y2=0,area=0,d='';
 for(let i=0;i<points.length;i++){
  let [x,y]=points[i],[u,v]=points[(i+1)%points.length];
  area+=x*v-y*u;x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y);
  if(polygon)d+=(i?'L':'M')+x+' '+y+' ';else{if(!i)d='M'+x+' '+y+' ';d+='Q'+x+' '+y+' '+Math.round((x+u)/2)+' '+Math.round((y+v)/2)+' '}
 }
 if(Math.abs(area)<260||x2-x1<8||y2-y1<8){toast('조금 더 크게 둘러 그려 주세요.');return}
 let i=1;while([...S.layers,...S.tray].some(l=>l.name==='자유 조각 '+i))i++;
 cut({name:'자유 조각 '+i,id:'my'+makeid(),d:d+'Z',x:x1-4,y:y1-4,w:x2-x1+8,h:y2-y1+8},true)
}
function render(){
 if(!S.layers.length)return;
 S.rawPaper=null;Reverse.sync();
 const single=Assembly.editing()&&['cut','free'].includes(tool)?cur():null;
 if(single!==S.single)S.soloBox=null;
 S.single=single;
 main.classList.toggle('assembled',Assembly.editing());main.classList.toggle('gluing',tool==='glue');
 main.classList.toggle('oneSheet',!!single);
 const alive=new Set(Assembly.all().map(l=>l.id));for(const k of S.sprites.keys())if(!alive.has(k))S.sprites.delete(k);
 byId('undo').disabled=!undo.length;byId('redo').disabled=!redo.length;
 const shaping=tool==='bend'||tool==='cross';
 main.classList.toggle('solo',!!S.solo);
 main.classList.toggle('brushTool',brushTool()||shaping);main.classList.toggle('bending',shaping);main.classList.toggle('crossing',tool==='cross');
 ShelfTrim.sync();Finder.sync();renderTools();renderProperties();renderTray();renderLayers();renderContext();refreshView();zoomLabel();S.resize();Practice.sync()
}
function applyTool(x,y){
 const l=S.atLayer(x,y);
 if(tool==='cut'){
  if(S.solo){
   const [u,v]=cutCoords(x,y);
   splitPiece(Recut.byOutline(S.sprite(Assembly.pick()),S.findMask([u,v])?.path,u,v),false,finishCutEdge);return
  }
  const mask=S.findMask(S.pos(x,y,l||S.layers[0]));
  if(!mask){toast('윤곽선이 없는 곳은 자유 재단으로 잘라 보세요.');return}
  cut(mask);return
 }
 if(!l)return;
 if(tool==='glue'){
  if(l.id==='base'||l===S.solo){
   if(Assembly.available().length)Assembly.picker();else toast('작업대나 레이어 목록에서 붙일 조각을 골라 주세요.');
   return
  }
  applyBond(Assembly.handle(l));return
 }else if(tool==='resin'){
  const p=S.pos(x,y,l);
  edit(()=>{if(!S.solo)selected=Assembly.owner(l).id;else S.joint=l.id;l.resin=resin;delete l.glaze;l.rev=makeid();S.brush=null;S.pour={id:l.id,start:performance.now(),x:p[0],y:p[1]};S.hover=null});sound('resin');
  if(!resin)toast('코팅을 지웠어요.');else toast(materials[resin]+'을 입혔어요.',1100)
 }
 reveal()
}
function frameDialog(kind){
 const border=kind==='border',currentPiece=cur(),old=currentPiece?.frame;
 const target=old&&(old.kind|| (old.style==='print'?'border':'frame'))===kind?currentPiece:null;
 const spec={kind,style:border?'print':target?old.style:'ivory',shape:border&&target?old.shape:'round',
  tight:target?old.tight??100:border?48:64};
 const width=border?'테두리 폭':'프레임 폭',only=border?'테두리만 보기':'프레임만 보기';
 const shapeNames={round:'사각 테두리',arch:'아치 테두리',oval:'타원 테두리'};
 const frameNames={ivory:'아이보리 프레임',night:'별밤 프레임',wood:'원목 프레임'};
 const opts=(type,options)=>'<div class="frameOptions">'+Object.entries(options).map(([k,v])=>'<button data-'+type+'="'+k+'">'+v+'</button>').join('')+'</div>';
 const choices=border?'<h3>창 모양</h3>'+opts('shape',{round:'사각',arch:'아치',oval:'타원'}):
  '<h3>프레임 재질</h3>'+opts('style',{ivory:'아이보리',night:'별밤',wood:'원목'});
 const intro=border?'원본 카드의 가장자리만 오려요. 같은 위치에 여러 겹 쌓을 수 있어요.':
  '원본을 자르지 않고 카드 바깥에 장식을 둘러요. 도안에는 별도 용지로 표시돼요.';
 const modify=target?'<button class="secondary" id="reviseFrame">'+(border?'테두리 수정':'프레임 수정')+'</button>':'';
 show(border?'테두리 재단':'장식 프레임',
  '<div class="frameGrid"><div id="framePreview"><button id="frameOnly" aria-pressed="'+border+'">'+(border?'함께 보기':only)+'</button></div>'+
  '<div class="frameSettings"><p class="matIntro">'+intro+'</p>'+choices+
  '<h3>'+width+' <output id="borderValue"></output></h3><div class="thinControls">'+btn('borderLess','minus',width+' 줄이기')+
  '<input type="range" aria-label="'+width+'" id="border" min="0" max="100" step="1" value="'+spec.tight+'">'+btn('borderMore','plus',width+' 늘리기')+'</div>'+
  '<div class="edgeDetail"><canvas id="edgeSample" width="440" height="80"></canvas><span>가장자리 확대</span></div>'+
  '<p class="modalnote" id="matNote"></p></div></div>'+
  '<div class="dialogActions matActions"><button class="secondary" id="makeShelf">'+icon('rack')+'선반에 만들기</button>'+modify+
  '<button class="cta" id="makeFrame">'+icon('layers')+(S.solo?'여기에 붙이기':border?'테두리 겹치기':'프레임 추가')+'</button></div>');
 const stack=S.solo?Assembly.members(S.solo):Assembly.flatten(S.layers.filter(layer=>!layer.hidden));
 const others=stack.filter(l=>l!==target&&!l.hidden);
 const margin=Math.max(MatFrame.pad(S.w,S.h,S.b,{...spec,tight:100}),-S.cardExtent(others).x);
 const C=surface(S.w+margin*2,S.h+margin*2);byId('framePreview').appendChild(C);
 const under=surface(C.width,C.height),bg=under.getContext('2d');
 const ox=S.solo?.x||0,oy=S.solo?.y||0;
 const bleed=others.some(l=>S.thinFrame(l.frame));
 for(const l of others){
  const paper=S.sprite(l),m=l.id==='base'&&bleed?S.framedBase(l,paper):paper;
  bg.drawImage(S.shaded(m,l),m.x+l.x-ox+margin,m.y+l.y-oy+margin)
 }
 // Most prints have an opaque outer edge. Only transparent margins
 // need a fresh pixel check as the user slides the cut in and out.
 const checkInk=border&&MyArt.own(current)&&!Pieces.pick(S.base.tex,0,0)&&!Pieces.pick(S.base.tex,S.w-1,S.h-1);
 let alone=border,raf=0,empty=false;
 const control=byId('border'),hint=border?'100은 카드의 짧은 변의 5%예요.':'폭을 넓혀도 원본 크기는 그대로예요.';
 const draw=()=>{
  raf=0;if(!C.isConnected)return;
  const c=C.getContext('2d');c.clearRect(0,0,C.width,C.height);
  if(!alone)c.drawImage(under,0,0);
  const f=MatFrame.make(S.art,S.w,S.h,S.b,spec),d=MatFrame.pad(S.w,S.h,S.b,spec);
  c.save();c.shadowColor='#24160499';c.shadowBlur=17;c.shadowOffsetY=10;c.drawImage(f,margin-d,margin-d);c.restore();
  const sample=byId('edgeSample'),zoom=sample.getContext('2d');
  const span=Math.min(f.width*.45,Math.max(36,Math.min(S.w,S.h)*(border ? .1 : .14)));
  zoom.clearRect(0,0,sample.width,sample.height);
  zoom.drawImage(f,0,f.height/2-span/11,span,span*2/11,0,0,sample.width,sample.height);
  empty=checkInk&&!Pieces.mapFor(f).a.some(a=>a>=8);
  byId('matNote').textContent=empty?'가장자리가 투명해요. 폭을 넓히거나 창 모양을 바꿔 보세요.':hint;
  modal.querySelectorAll('.matActions button').forEach(el=>el.disabled=empty)
 };
 const update=v=>{
  spec.tight=clamp(Math.round(v),0,100);
  control.value=spec.tight;control.style.setProperty('--val',spec.tight+'%');
  byId('borderValue').textContent=spec.tight+' / 100';
  byId('borderLess').disabled=spec.tight===0;byId('borderMore').disabled=spec.tight===100;
  modal.querySelectorAll('.frameOptions button').forEach(b=>{
   const active=b.dataset.style===spec.style||b.dataset.shape===spec.shape;
   b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))
  });
  if(!raf)raf=requestAnimationFrame(draw)
 };
 action('frameOnly',()=>{alone=!alone;byId('frameOnly').textContent=alone?'함께 보기':only;byId('frameOnly').setAttribute('aria-pressed',String(alone));update(spec.tight)});
 modal.querySelectorAll('.frameOptions button').forEach(b=>b.onclick=()=>{Object.assign(spec,b.dataset);update(spec.tight)});
 action('borderLess',()=>update(spec.tight-1));action('borderMore',()=>update(spec.tight+1));
 control.oninput=e=>update(+e.target.value);update(spec.tight);
 const add=(modify,onRack=false)=>{
  if(raf){cancelAnimationFrame(raf);draw()}
  if(empty)return;
  if(!modify&&!capacity()){hide();return}
  hide();edit(()=>{
   const id=makeid();
   const l=modify?target:{id,part:kind+'-'+id,x:0,y:0,resin:0,gap:0,hidden:false};
   if(modify)MatFrame.offsetInk(l,MatFrame.pad(S.w,S.h,S.b,spec)-MatFrame.pad(S.w,S.h,S.b,old));
   l.frame={...spec};l.rev=makeid();
   if(!l.named)l.name=border?shapeNames[spec.shape]:frameNames[spec.style];
   if(!modify)finishCutEdge(l);
   if(onRack){
    S.tray.unshift(l);trayPick=l.id
   }else if(S.solo){
    if(!modify){
     l.x=S.solo.x;l.y=S.solo.y;
     (S.solo.attached||=[]).push(l)
    }
    l.hidden=false;S.joint=l.id;tool='move';S.home()
   }else{
    if(!modify)S.layers.push(l);else l.hidden=false;
    tool='move';selected=l.id;pop(l)
   }
  });sound('glue');reveal();
  if(onRack){newInTray();toast(border?'새 테두리를 선반에 뒀어요.':'새 프레임을 선반에 뒀어요.')}
 };
 action('makeShelf',()=>add(false,true));action('reviseFrame',()=>add(true));action('makeFrame',()=>add(false))
}
function flatPose(){Reverse.settle();S.roll=0;S.orbit=false;S.auto=false;S.compare=false;S.pitch=S.yaw=S.explode=S.targetSpread=0;clearHover()}
function stopOrbit(){S.orbit=false;S.auto=false;S.compare=false;S.request()}
function setView(){if(gesture)cancelAction();exitSolo(false);flatPose();S.home();render()}
function resetRotation(){
 if(gesture)return;
 Reverse.settle();if(S.back)Reverse.leave();
 S.roll=S.pitch=S.yaw=0;stopOrbit();clearHover();ViewRoll.hide();render();sound()
}
function refreshView(){
 ViewRoll.sync();
 const side=byId('bondSide');
 if(side){
  const label=S.yaw||S.pitch||S.auto?'평면 보기':'옆에서 보기';
  if(side.textContent!==English.ui(label))side.innerHTML=icon('turn')+label
 }
 for(const [id,on] of Object.entries({flat:!(S.roll||S.yaw||S.pitch||S.orbit||S.auto||S.targetSpread),turn:S.orbit,spread:!!S.targetSpread,orbit:S.auto,compare:S.compare})){
  const el=byId(id);el.classList.toggle('active',on);el.setAttribute('aria-pressed',String(!!on))
 }
 byId('spread').disabled=(S.solo?(!Assembly.editing()||!!S.single):S.layers.length<2)||S.compare;
 byId('compare').disabled=!!S.solo||S.back;
 if(S.back&&S.rearTarget&&!S.rearTogether)byId('spread').disabled=true;
 byId('orbit').innerHTML=icon(S.auto?'pause':'play');byId('orbit').title=S.auto?'회전 멈추기':'자동 회전';
 S.request()
}
action('flat',()=>{flatPose();render();sound()});
action('turn',()=>{S.auto=false;S.compare=false;S.orbit=!S.orbit;if(S.orbit&&!S.yaw&&!S.pitch){S.yaw=-.5;S.pitch=-.17}render();sound()});
action('orbit',()=>{S.auto=!S.auto;S.orbit=false;S.orbitTime=Math.asin(clamp(S.yaw/.88,-1,1))/.73;render()});
action('spread',()=>{stopOrbit();S.targetSpread=1-S.targetSpread;if(S.targetSpread&&Math.abs(S.yaw)<.56){S.yaw=-.8;S.pitch=-.18}render();sound()});
action('compare',()=>{S.compare=!S.compare;clearHover();render()});
action('undo',()=>{
 if(gesture||AreaTool.travel(false)||ShelfTrim.cancel()||Finder.shortcut('z',true))return;
 if(tool==='free'&&corners.length){corners.pop();refreshPoints();return}
 travel(undo,redo)
});action('redo',()=>{if(!AreaTool.travel(true))travel(redo,undo)});
function zoomLabel(){
 byId('scale').title=S.zoom>1?'휠 누르고 드래그로 화면 이동 · 클릭하면 100%':'휠로 확대 · 휠 누르고 드래그로 화면 이동';
 byId('scale').textContent=Math.round(S.zoom*100)+'%';byId('minus').disabled=S.zoom<=1;byId('plus').disabled=S.zoom>=5}
function zoom(v,x,y){S.zoomAt(v,x,y);zoomLabel()}
action('plus',()=>zoom(S.zoom+.25));action('minus',()=>zoom(S.zoom-.25));
action('scale',()=>zoom(1));action('fit',()=>{S.soloBox=null;zoom(1)});
action('togglePanel',()=>{main.classList.toggle('panel');main.classList.remove('rackOpen');reveal()});action('closePanel',()=>main.classList.remove('panel'));
action('refresh',()=>current===Lesson.lab?LessonGuide.restart():confirmBox('다시 만들까요?','작업대와 조각 선반을 비우고 원본 한 장에서 시작해요. 실행 취소로 되돌릴 수 있어요.','원본부터 시작',()=>{
 edit(()=>{exitSolo(false);cancelPoints();S.layers=[starter(current).layers[0]];delete S.layers[0].stock;S.tray=[];selected='base';S.anim=null;S.pour=null;tool='cut';flatPose()});zoom(1)
}));
const local=e=>{const r=canvas.getBoundingClientRect();return S.spin(e.clientX-r.left,e.clientY-r.top,true)};
// Camera-only gestures do not need inverse projection or a paper hit. Near
// an edge, a relief ray can cross thousands of cells for a single sample.
const secondary=e=>e.button===2||e.button===0&&e.ctrlKey&&e.pointerType==='mouse';
function turnTo(g,e){
 if(!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return;
 const dx=e.clientX-g.x,dy=e.clientY-g.y;
 if(g.spinning){ViewRoll.set(g.roll+dx*Math.PI/300);return}
 Reverse.rotate(g,dx,dy);S.request()
}
function finishTurn(e,rollback=false){
 const g=gesture;if(g?.type!=='rotate')return;
 if(e)turnTo(g,e);
 gesture=null;
 if(rollback){S.back=g.initialBack;S.yaw=g.a;S.pitch=g.b;S.roll=g.roll;if(g.initialPan)S.pan=g.initialPan.slice()}
 Reverse.end(g);renderContext();S.request()
}
function cancelAction(){
 if(gesture?.type==='rotate'){finishTurn(null,true);return}
 const g=gesture;gesture=null;S.glazing=null;Tweezers.hide();
 if(g?.middle){S.pan=g.initial;canvas.style.cursor=g.cursor;S.request();return}
 rack.classList.remove('over');cancelPoints();Finder.cancel();
 if(g?.before)restore(g.before);
 if(g?.type==='pan')S.pan=g.initial;
 canvas.style.cursor='';S.request();renderContext()
}
function refreshPoints(){cutHover=null;S.strokeId=cutPlane().id;S.stroke=corners.slice();S.request();renderContext()}
function finishPolygon(){
 if(corners.length<(openCut()?2:3))return;
 if(gesture||ShelfTrim.picking()||S.orbit||S.compare)return;
 const path=corners.slice();
 // A missed edge should leave the line editable for a retry.
 if(cuttingPaper()){drawCut(path,true,openCut());return}
 corners=[];refreshPoints();drawCut(path,true)
}
function addPoint(p){
 const point=cutPoint(p);
 let old=S.stroke.at(-1);
 if(!old||Math.hypot(old[0]-point[0],old[1]-point[1])>1.6){S.stroke.push(point);S.request()}
}
// Work in the paper's coordinate system even when the camera is rolled.
// A locked segment always replaces the entire live drag, including any
// coalesced samples received before Shift went down.
function verticalSegment(start,p){
 const end=[start[0],cutPoint(p)[1]];
 S.stroke=corners.length?corners.slice():[start];
 if(end[1]!==start[1])S.stroke.push(end);
 S.request();
 return end
}
function previewCut(p,shift){
 cutHover=p;
 if((!openCut()||corners.length===1)&&(cuttingPaper()||S.atBase(p))){
  if(verticalCut||shift){verticalSegment(corners.at(-1),p);return}
  S.stroke=corners.slice();addPoint(p)
 }else S.stroke=corners.slice();
 S.request()
}
function moveLayer(l,x,y,snap=true,precise=false){
 if(Tape.locked(l))return;
 snap=snap&&snapEnabled;
 const m=S.sprite(l);
 if(S.solo&&S.solo!==l){
  const root=S.solo;
  if(snap&&Math.hypot(x-root.x,y-root.y)<9/S.unit){x=root.x;y=root.y}
  const ext=S.soloBox||Assembly.bounds([root]);
  x=clamp(x,ext.x-m.x-m.w*.85,ext.x+ext.w-m.x-m.w*.15);
  y=clamp(y,ext.y-m.y-m.h*.85,ext.y+ext.h-m.y-m.h*.15);
  Interlock.move(l,x,y);return
 }
 if(snap&&Math.hypot(x,y)<12/S.unit){x=0;y=0}
 const limit=snapEnabled&&!precise ? .25 : .88;
 Interlock.move(l,clamp(x,-m.x-m.w*limit,S.w-m.x-m.w*(1-limit)),clamp(y,-m.y-m.h*limit,S.h-m.y-m.h*(1-limit)))
}
function edgeTarget(x,y,hit){
 if(S.solo)return Assembly.pick();
 const l=cur();
 if(!base()&&!l.hidden&&S.ports.has(l.id)){
  const [u,v]=S.pixel(x,y,l),m=S.sprite(l),r=sizes.press;
  if(u>-r&&v>-r&&u<m.w+r&&v<m.h+r){
   if(hit===l||Pieces.pick(m.tex,u,v))return l;
   for(let a=0;a<12;a++){
    const t=a*Math.PI/6;
    for(let d of [.35,.75,.95])if(Pieces.pick(m.tex,u+Math.cos(t)*r*d,v+Math.sin(t)*r*d))return l
   }
  }
 }
 return hit?.id==='base'?null:hit
}
// Report the paper itself, excluding any resin on top. Probe the actual
// geometry used by the mesh, including a pressure map inherited by a recut.
function measureStock(l,point){
 const out=byId('localGauge');if(!out||!l)return;
 const t=Depth.bulk(l),paper=t-(l.resin?3:0);
 let loss=0;
 if(point){
  const m=S.sprite(l),f=m.field;
  if(f?.press&&Pieces.pick(m.tex,point[0]-m.x,point[1]-m.y))
   loss=t*(f.instant?.999:.99)*S.heightAt({x:m.x,y:m.y,field:{...f,top:f.press}},...point)
 }
 const left=clamp(paper-loss,0,paper),fmt=x=>(x/15).toFixed(x<1.5?3:2);
 const label=(loss>.00001?fmt(paper)+' → ':'')+fmt(left)+' mm';
 if(out.textContent!==label){
  out.textContent=label;out.parentNode.style.setProperty('--stock',100*left/paper+'%')
 }
}
function brushIndicator(l,x,y){
 if(!l||lasso()||space||S.orbit||S.compare){S.brush=null;return}
 const [u,v]=S.pos(x,y,l,true),probe=tool==='press'?S.pos(x,y,l):null;
 if(probe)measureStock(l,probe);
 S.brush={id:l.id,probe,screen:['press','paint'].includes(tool)?[x,y]:null,point:S.back?S.pos(x,y,l):null,x:u,y:v,r:sizes[tool],color:tool==='paint'&&modes.paint==='paint'?ink:null}
}
function extendBrush(g,x,y,end=false){
 const m=g.source||(g.source=S.sprite(g.l)),p=S.pos(x,y,g.l);
 const round=tool==='press'?v=>Math.round(v*4)/4:Math.round;
 const point=[round(p[0]-m.x),round(p[1]-m.y)],prev=g.op.points.at(-1);
 if(!prev||Math.hypot(prev[0]-point[0],prev[1]-point[1])>(tool==='press'?Math.max(.32,Math.min(1,g.op.radius*.02)):Math.max(1.35,g.op.radius*.035))){
  g.op.points.push(point);
  if(g.trace)SurfaceBrush.extend(g,x,y);
  if(g.lasso)S.stroke.push([point[0]+m.x,point[1]+m.y]);
  g.dirty=true
 }
 if(g.dirty&&!g.lasso&&tool!=='resin'&&tool!=='restore'){
  let now=performance.now();
  if(tool==='press'||now-g.lastTick>23||end){g.l.rev=makeid();g.lastTick=now;g.dirty=false}
 }
 brushIndicator(g.l,x,y);S.request()
}
function finishStroke(g){
 if(tool==='restore'){RepairBrush.finish(g);return}
 SurfaceBrush.finish(g);
 const op=g.op,l=g.l;S.stroke=[];S.strokeId=null;
 if(S.glazing){
  S.glazing=null;
  if(!op.kind&&!l.resin&&!l.glaze?.length){S.request();return}
  (l.glaze||=[]).push(op);l.rev=makeid();sound('resin')
 }
 if(g.lasso){
  if(op.points.length<3){restore(g.before);toast('한 바퀴 둘러 그려서 다듬어 주세요.');return}
  (l.ops||=[]).push(op);l.rev=makeid()
 }
 if(tool==='trim'&&!Pieces.bounds(S.sprite(l).tex)){
  restore(g.before);toast('조각이 모두 지워져서 이전 모양으로 돌렸어요.');return
 }
 commit(g.before);if(!S.solo)reveal();
 if(tool==='trim')sound('cut')
}
function beginGesture(e){
 const rotating=secondary(e)||e.button===0&&S.orbit;
 // A new mouse down with this ID proves a previous turn was released,
 // even when the browser lost its last pointerup outside the window.
 if(gesture?.type==='rotate'&&gesture.id===e.pointerId&&e.pointerType==='mouse')finishTurn();
 if(S.flipping){
  Reverse.settle();
  if(!rotating){
   // Refresh the pick coordinates for the final pose before the first dab.
   if(S.raf!==null)cancelAnimationFrame(S.raf);
   S.frame(performance.now())
  }
 }
 // Panning takes precedence over every tool, including rotation and image selection.
 if(e.button===1){
  e.preventDefault();
  if(gesture||!S.ready||!current||S.zoom<=1)return;
  const [x,y]=local(e);
  canvas.setPointerCapture(e.pointerId);
  gesture={type:'pan',middle:true,id:e.pointerId,x,y,initial:[...S.pan],cursor:canvas.style.cursor};
  if(corners.length)S.stroke=corners.slice();
  clearHover();canvas.style.cursor='grabbing';return
 }
 if(main.classList.contains('panel')||main.classList.contains('rackOpen')){
  main.classList.remove('panel','rackOpen');if(!rotating)return
 }
 if(gesture||!S.ready||!current)return;
 if(rotating){
  e.preventDefault();clearHover();
  if(S.auto){S.auto=false;refreshView()}
  // If a browser declines capture, the window listeners below still
  // follow the same pointer over the inspector and other editor controls.
  try{canvas.setPointerCapture(e.pointerId)}catch{}
  gesture={type:'rotate',spinning:!!e.shiftKey,roll:S.roll,id:e.pointerId,x:e.clientX,y:e.clientY,buttonMask:e.button===2?2:1};
  Reverse.begin(gesture);canvas.style.cursor='grabbing';return
 }
 const [x,y]=local(e),p=cutCoords(x,y);
 clearHover();S.focusUntil=0;
 if(!S.back&&tool!=='bend'&&tool!=='cross'&&tool!=='restore'&&tool!=='free'&&e.button===0&&e.shiftKey&&!ShelfTrim.picking()){
  e.preventDefault();if(!S.compare){cancelPoints();removeAt(x,y)}return
 }
 if(e.button!==0)return;
 e.preventDefault();canvas.setPointerCapture(e.pointerId);
 gesture={type:'tap',x,y,p,id:e.pointerId};
 if(S.auto){S.auto=false;refreshView()}
 if(S.compare){gesture=null;S.compare=false;render();return}
 const l=S.atLayer(x,y);
 if(space){
  Object.assign(gesture,{type:'pan',initial:[...S.pan]});canvas.style.cursor='grabbing';return
 }
 if(ShelfTrim.picking()){gesture.type='keep';return}
 if(Finder.active()){
  if(!Finder.begin(gesture,p))Object.assign(gesture,{type:'pan',initial:[...S.pan]});
  return
 }
 if(tool==='restore'){RepairBrush.begin(gesture,x,y,l);return}
 if(tool==='bend'||tool==='cross'){BendTool.begin(gesture,x,y,l,e.shiftKey,e.altKey);return}
 if(EdgePaint.active()){
  if(!EdgePaint.begin(gesture,x,y,l))gesture=null;
  return
 }
 if(brushTool()){
  if(['paint','press'].includes(tool)&&Math.abs(Math.cos(S.yaw)*Math.cos(S.pitch))<.025){
   gesture=null;toast('종이가 옆으로 서 있어요. 작업할 면이 보이게 조금만 돌려 주세요.');return
  }
  // A stroke stays on the piece it starts on. Edge strokes can start just outside.
  let target=S.back?Reverse.hit(x,y):edgeTool()?edgeTarget(x,y,l):['paint','press','resin'].includes(tool)?l:Assembly.pick()||l;
  if(!S.solo&&tool==='trim'&&(!l||l.id==='base'||modes.trim==='restore'||lasso())&&!base()&&!cur().hidden){
   let m=S.sprite(cur()),[u,v]=S.pixel(x,y,cur()),pad=lasso()?100:sizes.trim+6;
   if(u>-pad&&v>-pad&&u<m.w+pad&&v<m.h+pad)target=cur()
  }
  if(tool==='trim'&&editingBase()){
   const card=S.layers[0],[u,v]=S.pixel(x,y,card),pad=lasso()?Infinity:sizes.trim+6;
   target=u>=-pad&&v>=-pad&&u<S.w+pad&&v<S.h+pad?card:null
  }
  if(!target||target.id==='base'&&tool==='trim'&&!editingBase()){
   if(target?.id==='base'){gesture=null;toast('배경 카드를 다듬으려면 레이어의 자물쇠를 풀어 주세요.');return}
   if(!l){Object.assign(gesture,{type:'pan',initial:[...S.pan]});return}
   gesture=null;toast(edgeTool()?'누를 조각을 선택하거나 선반에서 열어 주세요.':'다듬을 조각을 선택하거나 선반에서 열어 주세요.');return
  }
  if(!S.back&&S.solo&&Assembly.editing()&&S.joint!==target.id){
   S.joint=target.id;renderLayers();renderProperties();renderContext()
  }
  if(!S.back&&!S.solo&&selected!==Assembly.owner(target).id){selected=Assembly.owner(target).id;renderLayers();renderProperties();reveal()}
  const op={mode:modes[tool],points:[],radius:sizes[tool]};
  if(tool==='resin'){
   op.kind=resin;
   if(S.solo&&S.joint!==target.id){S.joint=target.id;renderLayers();renderContext()}
   S.pour=null;S.glazing={id:target.id,op}
  }
  if(tool==='paint'){op.color=ink;op.opacity=modes.paint==='unpaint'?1:opacity}
  if(tool==='press'){
   if(e.altKey)op.mode='unpress';
   if(op.mode==='raise')op.soft=true;
   op.force=op.mode==='unpress'?1:force;op.instant=true;op.sculpt=true;
   if(['compress','raise','dent','edge'].includes(op.mode))op.face=S.back?'back':'front'
  }
  Object.assign(gesture,{type:'brush',before:snapState(),l:target,lasso:lasso(),op,lastTick:-1e4});
  gesture.source=S.sprite(target);
  SurfaceBrush.begin(gesture);
  if(lasso()){S.stroke=[];S.strokeId=target.id}
  else if(tool==='paint'&&S.back)(target.backOps||=[]).push(op);
  else if(tool!=='resin')(target.ops||=[]).push(op);
  extendBrush(gesture,x,y);return
 }
 if(tool==='free'&&(cuttingPaper()||S.atBase(p))){
  canvas.focus({preventScroll:true});
  gesture.type='cut';gesture.vertical=verticalCut||e.shiftKey;
  gesture.start=corners.at(-1)||cutPoint(p);
  S.strokeId=cutPlane().id;S.stroke=corners.slice();
  if(gesture.vertical)verticalSegment(gesture.start,p);else addPoint(p);
  return
 }
 if(Tweezers.active()&&S.ports.has(cur().id)){
  Tweezers.begin(gesture,cur(),x,y);return
 }
 if(tool==='move'&&l&&l.id!=='base'){
  const plane=S.ports.get(l.id),item=Assembly.handle(l);
  if(S.solo){
   S.joint=item.id;
   if(l===S.solo){gesture.type='fixed';render();return}
   renderLayers();renderProperties();renderContext()
  }else select(item);
  if(Tape.locked(item)){gesture.type='fixed';reveal();return}
  Object.assign(gesture,{type:'drag',l:item,plane,initial:[item.x,item.y],before:snapState()});
  reveal();canvas.style.cursor='grabbing';return
 }
 if(!l||tool==='move'||tool==='free'){
  Object.assign(gesture,{type:'pan',initial:[...S.pan]});canvas.style.cursor='grabbing'
 }
}
function movePointer(e){
 if(!S.ready||S.flipping)return;
 if(gesture&&gesture.id!==e.pointerId)return;
 if(gesture?.type==='rotate'){
  if(e.pointerType==='mouse'&&e.buttons!=null&&!(e.buttons&gesture.buttonMask))finishTurn();
  else turnTo(gesture,e);
  return
 }
 if(gesture?.type==='wall'){EdgePaint.extend(gesture,...local(e));return}
 if(gesture?.type==='bend'){
  BendTool.extend(gesture,...local(e));return
 }
 const [x,y]=local(e),p=cutCoords(x,y);S.pointer=[(x-S.mx)/S.cw,(y-S.my)/S.ch];
 if(gesture){
  const g=gesture,dx=x-g.x,dy=y-g.y;
  if(g.type==='pan'){
   S.pan=[g.initial[0]+dx,g.initial[1]+dy];S.constrainPan()
  } else if(g.type==='cut'){
   g.vertical||=e.shiftKey;
   if(g.vertical)verticalSegment(g.start,p);
   else{
    if(corners.length)S.stroke=corners.slice();
    else for(const v of e.getCoalescedEvents?.()||[])addPoint(cutCoords(...local(v)));
    addPoint(p)
   }
  } else if(g.type==='retouch'){
   Finder.move(g,p)
  } else if(g.type==='finding'&&S.zoom>1&&Math.hypot(dx,dy)>9){
   g.type='pan';g.initial=[...S.pan]
  } else if(g.type==='brush'){
   extendBrush(g,x,y)
  } else if(g.type==='drag'){
   const sy=dy/g.plane.d,sx=(dx-g.plane.c*sy)/g.plane.a;
   if(g.fine){
    moveLayer(g.l,g.initial[0]+sx/4,g.initial[1]+sy/4,false,true);Tweezers.drag(g);return
   }
   moveLayer(g.l,g.initial[0]+sx,g.initial[1]+sy,!e.altKey);
   const r=byId('rack').getBoundingClientRect();rack.classList.toggle('over',e.clientX>r.left&&e.clientX<r.right&&e.clientY>r.top&&e.clientY<r.bottom)
  } else if(g.type==='tap'&&S.zoom>1&&Math.hypot(dx,dy)>9){
   g.type='pan';g.initial=[...S.pan]
  }
  S.request();return
 }
 if(e.pointerType==='touch'||S.compare||S.orbit)return;
 if(ShelfTrim.picking())return;
 if(Finder.active()&&!space){Finder.hover(p);return}
 let hover,label,hit=S.atLayer(x,y);
 if(space||Tweezers.active())canvas.style.cursor='grab';
 else if(tool==='bend'||tool==='cross'){BendTool.hover(x,y,hit,e.shiftKey);return}
 else if(tool==='restore'){brushIndicator(RepairBrush.target(hit),x,y);canvas.style.cursor='crosshair';S.request()}
 else if(EdgePaint.active()){EdgePaint.hover(x,y);return}
 else if(brushTool()){
  let l=S.back?Reverse.hit(x,y):edgeTool()?edgeTarget(x,y,hit):['paint','press','resin'].includes(tool)?hit:Assembly.pick()||hit;
  if(tool==='trim'&&(!l||l.id==='base'))l=cur();
  brushIndicator(tool==='trim'&&editingBase()?S.layers[0]:l,x,y);canvas.style.cursor='crosshair';S.request()
 }else if(tool==='cut'){
  const m=S.findMask(S.pos(x,y,hit||S.layers[0]));
  if(S.solo){if(hit)label=(m?.name||'파편')+' 나누기'}
  else if(m){hover={path:m.path,id:hit?.id||'base'};label=m.name+' 오리기'}
  canvas.style.cursor=(S.solo?hit:m)?'pointer':S.zoom>1?'grab':'default'
 }else if(tool==='free'){
  canvas.style.cursor=cuttingPaper()||S.atBase(p)?'crosshair':'default';
  if(corners.length)previewCut(p,e.shiftKey)
 }else{
  const l=hit;
  if(l&&(l.id!=='base'||tool==='resin')){
   if(tool==='glue'){
    const target=Assembly.handle(l);
    hover={id:l.id,path:!S.sprite(l).shaped?S.sprite(l).path:null,bondTarget:l};
    label=l===S.solo?'선반에서 조각 붙이기':PieceNames.display(target)+(Assembly.carried(target).length>1?' 묶음':'')+' 뒷면 · '+adhesives[glue]+' '+steps[glue].toFixed(1)+' mm'
   }else{
    if(l.id!=='base'&&!S.sprite(l).shaped)hover={path:S.sprite(l).path,id:l.id};
    label=tool==='move'?PieceNames.display(Assembly.handle(l)):materials[resin]+' · '+l.name
   }
   canvas.style.cursor=tool==='move'?'grab':'pointer'
  }else canvas.style.cursor=S.zoom>1?'grab':'default'
 }
 const tt=byId('tip');
 if(label){tt.textContent=label;tt.style.display='block';tt.style.left=Math.min(innerWidth-tt.offsetWidth-6,e.clientX+18)+'px';tt.style.top=Math.min(innerHeight-48,e.clientY+15)+'px'}
 else tt.style.display='none';
 if(hover||S.hover||(!(S.yaw||S.pitch)&&Assembly.members(S.solo).concat(Assembly.flatten(S.layers)).some(l=>l.resin))){S.hover=hover;S.request()}
}
function finishGesture(e){
 const g=gesture;if(!g||g.id!==e.pointerId)return;
 if(g.middle){
  movePointer(e);gesture=null;canvas.style.cursor=g.cursor;return
 }
 if(g.type==='rotate'){finishTurn(e);return}
 if(g.type==='wall'){gesture=null;EdgePaint.extend(g,...local(e),true);return}
 if(g.type==='bend'){gesture=null;BendTool.end(g,...local(e));return}
 let [x,y]=local(e),p=cutCoords(x,y);gesture=null;
 if(g.type==='keep'){ShelfTrim.tap(p);return}
 if(g.type==='finding'||g.type==='retouch'){
  Finder.finish(g,p)
 }else if(g.type==='brush'){
  extendBrush(g,x,y,true);finishStroke(g);
  if(e.pointerType==='touch')S.brush=null
 }else if(g.type==='cut'){
  const vertical=g.vertical||e.shiftKey;
  const end=vertical?verticalSegment(g.start,p):cutPoint(p);
  if(corners.length||(Math.hypot(x-g.x,y-g.y)<4&&S.stroke.length<6)){
   if(!openCut()&&corners.length>=3&&(!vertical||end[0]===corners[0][0])&&Math.hypot(end[0]-corners[0][0],end[1]-corners[0][1])*S.unit<13)finishPolygon()
   else{
    if(!vertical||!corners.length||end[1]!==g.start[1]){corners.push(vertical&&!corners.length?g.start:end);sound()}
    refreshPoints()
   }
  }else{
   if(!vertical)addPoint(p);
   if(cuttingPaper()||vertical){
    corners=S.stroke.slice();refreshPoints()
   }else{
    const points=S.stroke;S.stroke=[];drawCut(points)
   }
  }
 }else if(g.type==='drag'){
  if(g.fine)Tweezers.hide();
  if(!g.fine&&rack.classList.contains('over')){
   rack.classList.remove('over');Interlock.move(g.l,...g.initial);
   if(g.linked?.length>1){restore(g.before);toast('끼움을 풀면 조각을 따로 옮길 수 있어요.')}
   else if(S.solo)Assembly.detach(g.l);else park(g.l)
  }else if(g.l.x!==g.initial[0]||g.l.y!==g.initial[1]){if(!g.fine){S.dropped=g.l.id;Tape.drop(g.l)}commit(g.before);sound('glue')}
  else highlight(g.l)
 }else if(g.type==='tap'&&Math.hypot(x-g.x,y-g.y)<14)applyTool(x,y);
 renderContext();S.request()
}
canvas.addEventListener('pointerdown',beginGesture);
canvas.addEventListener('pointermove',movePointer);
canvas.addEventListener('pointerup',finishGesture);
function interrupted(e){
 if(gesture?.id!==e.pointerId)return;
 if(gesture.type!=='rotate'){cancelAction();return}
 if(e.type==='lostpointercapture'&&(e.buttons&gesture.buttonMask))return;
 finishTurn()
}
canvas.addEventListener('pointercancel',interrupted);
canvas.addEventListener('lostpointercapture',interrupted);
for(const [type,handler] of [['pointermove',movePointer],['pointerup',finishGesture],['pointercancel',interrupted]]){
 window.addEventListener(type,e=>{
  if(e.target!==canvas&&gesture?.type==='rotate'&&gesture.id===e.pointerId)handler(e)
 },true)
}
canvas.addEventListener('pointerleave',()=>{if(!gesture){if(corners.length)S.stroke=corners.slice();Finder.leave();clearHover()}});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
window.addEventListener('contextmenu',e=>{if(gesture?.type==='rotate')e.preventDefault()},true);
main.addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault()});
main.addEventListener('mousedown',e=>{if(e.button===1)e.preventDefault()});
canvas.addEventListener('wheel',e=>{
 if(gesture||e.ctrlKey&&e.deltaY===0)return;
 e.preventDefault();let [x,y]=local(e);zoom(S.zoom*(e.deltaY<0?1.12:1/1.12),x,y);clearHover()
},{passive:false});
document.addEventListener('keydown',e=>{
 if(modal.open||!S.ready||e.target.tagName==='SELECT')return;
 const k=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
 if(AreaTool.active()&&!gesture&&!S.orbit&&!S.compare&&!e.target.closest?.('input:not([type=range]),textarea,[contenteditable]')&&
    !(k==='escape'&&main.matches('.panel,.rackOpen'))&&!(k==='enter'&&e.target.closest?.('button'))&&AreaTool.shortcut(k,mod,e.shiftKey)){
  e.preventDefault();return
 }
 if(k==='shift'&&!e.repeat&&tool==='free'){
  if(gesture?.type==='cut'){
   gesture.vertical=true;verticalSegment(gesture.start,S.stroke.at(-1)||gesture.start)
  }else if(!gesture&&corners.length&&cutHover)previewCut(cutHover,true)
 }
 if(!gesture&&k==='enter'&&!mod&&!S.orbit&&!S.compare&&!e.target.closest?.('button,input,textarea,[contenteditable]')&&(ShelfTrim.pending()||tool==='free'&&corners.length)){
  e.preventDefault();if(!e.repeat){if(ShelfTrim.pending())ShelfTrim.confirm();else finishPolygon()}return
 }
 if(!gesture&&ShelfTrim.shortcut(k,mod)){e.preventDefault();return}
 if(!gesture&&!S.orbit&&!S.compare&&!main.matches('.panel,.rackOpen')&&!(e.shiftKey&&mod)&&Finder.shortcut(k,mod)){e.preventDefault();return}
 if(k==='escape'){
  if(gesture)cancelAction();
  else if(main.matches('.panel,.rackOpen'))main.classList.remove('panel','rackOpen');
  else if(corners.length){cancelPoints();renderContext()}
  else if(S.orbit||S.compare||S.auto||S.roll||S.yaw||S.pitch){flatPose();render()}
  else if(S.back)Reverse.flip();
  else if(S.solo)exitSolo();
  return
 }
 if(gesture)return;
 if(k==='f2'&&!mod&&!e.altKey&&!e.repeat&&!['INPUT','TEXTAREA'].includes(e.target.tagName)){
  e.preventDefault();PieceNames.shortcut(e.target);return
 }
 if(corners.length&&tool==='free'&&(k==='backspace'||k==='delete'||mod&&k==='z'&&!e.shiftKey)){
  e.preventDefault();corners.pop();refreshPoints();return
 }
 if(Tweezers.key(e,k)){e.preventDefault();return}
 if(k==='t'&&!mod&&!e.repeat&&!e.altKey&&!['INPUT','TEXTAREA'].includes(e.target.tagName)){Tape.quick();return}
 if(k===' '&&!['INPUT','TEXTAREA'].includes(e.target.tagName)){e.preventDefault();space=true;canvas.style.cursor='grab'}
 if(mod&&k==='z'){e.preventDefault();if(e.shiftKey)travel(redo,undo);else travel(undo,redo)}
 else if(mod&&k==='y'){e.preventDefault();travel(redo,undo)}
 else if(!mod&&!e.altKey&&k==='r'&&!e.repeat&&!e.target.closest?.('input:not([type=range]),textarea,[contenteditable]')){e.preventDefault();resetRotation()}
 else if(!mod&&k==='f'&&!e.repeat){e.preventDefault();Reverse.flip()}
 else if((tool==='bend'||tool==='cross')&&(k==='delete'||k==='backspace')){e.preventDefault();if(!e.repeat)BendTool.remove()}
 else if(!mod&&(k==='b'||k==='x')&&!e.repeat&&!['INPUT','TEXTAREA'].includes(e.target.tagName)){e.preventDefault();chooseTool(k==='x'?'cross':'bend')}
 else if(S.back&&(k==='delete'||k==='backspace'||(mod&&k==='d')))return;
 else if(mod&&k==='d'){e.preventDefault();duplicate(isTray()?S.solo:cur())}
 else if(k==='delete'||k==='backspace'){e.preventDefault();removeSelected()}
 else if(!mod&&/^[1-9]$/.test(k))document.querySelectorAll('.tool:not([data-tool=bend]):not([data-tool=cross]):not([data-tool=restore])')[+k-1]?.click()
 else if(k==='0'){flatPose();render()}
 else if(tool==='cross'&&!mod&&(k==='['||k===']')){e.preventDefault();BendTool.brushSize(k===']'?1:-1)}
 else if(brushTool()&&(k==='['||k===']')){sizes[tool]=clamp(sizes[tool]+(k===']'?3:-3),1,brushLimit());renderProperties();clearHover()}
});
document.addEventListener('keyup',e=>{
 if(e.key===' '){space=false;renderContext()}
 if(e.key==='Shift'&&!gesture&&tool==='free'&&corners.length&&cutHover)previewCut(cutHover,false)
});
window.addEventListener('blur',()=>{space=false;if(gesture?.type==='rotate')finishTurn();else if(gesture)cancelAction()});
function deckSelect(){
 show('도안 고르기','<button class="importbtn" id="importBtn">'+icon('upload')+'내 그림 불러오기</button><p class="modalnote">이미지를 끌어 놓거나 붙여 넣어도 돼요. 그림과 작업 내용은 이 브라우저에만 저장돼요.</p><div class="decks"></div>');
 let box=document.querySelector('.decks');
 LessonGuide.deck(box);
 for(let d of Object.values(designs)){
  if(d===Lesson.card||d===Lesson.lab)continue;
  const el=document.createElement('button');el.className='deck'+(d.id===current?.id?' selected':'');
  el.innerHTML='<img alt="" draggable="false"><span></span>';el.firstChild.src=d.src;el.lastChild.textContent=d.title;
  el.onclick=()=>{hide();openCard(d);sound()};if(MyArt.own(d)){el.lastChild.setAttribute('data-no-i18n','');MyArt.tile(d,el,box)}else box.appendChild(el)
 }
 Output.loadButton();
 action('importBtn',()=>byId('import').click())
}
MyArt.listen();ExternalArt.listen();
action('choose',deckSelect);
action('help',()=>{
 const info=[
  ['move','화면 회전','우클릭으로 기울이고 Shift를 누른 채 우클릭으로 좌우로 끌어 화면을 돌려요. 아래 각도 버튼으로도 조절할 수 있어요. R을 누르면 앞면이 똑바로 보여요.'],
  ['cut','선반에서 다듬기','조각을 열고 선이나 둘레를 그린 뒤 자르기를 누르세요. 기준점을 찍어 두면 그쪽을 먼저 선택해요. 자석 올가미도 쓸 수 있어요.'],
  ['trim','배경 카드 재단','레이어 맨 아래 배경 카드의 자물쇠를 푸세요. 다듬기의 안쪽 제거로 구멍을 뚫거나 바깥 제거로 윤곽을 남길 수 있어요. 작업을 마치면 다시 잠그세요.'],
  ['cut','내 그림 재단','상단에서 내 그림을 불러오거나 파일을 끌어 놓으세요. 파츠 추천은 색 경계로 조각을 찾아요. 여러 개 오리기로 필요한 파츠만 골라 선반에 담으세요. 하나씩 다듬을 때는 추가와 제외를 눌러 클릭하거나 붓으로 다듬어요. 자석 올가미는 경계를 따라 점을 찍고 시작점을 누르면 닫혀요.'],
  ['cut','자동 재단','눌러서 오린 조각은 선반에 모여요. 바로 겹치기를 고르면 곧바로 카드에 올라가요.'],
  ['free','자유 재단','수직선 고정을 켜거나 Shift를 누르면서 드래그하면 종이 기준으로 세로선이 그어져요. 선을 긋거나 점을 찍은 뒤 자르기를 누르세요. 미리보기에서 남길 쪽을 고르고 선택만 남기기 또는 둘 다 보관을 선택한 뒤 재단 확정을 누르세요.'],
  ['move','카드 중력','아래쪽 중력을 켜면 놓은 종이가 카드 면으로만 내려앉아요. 테이프 두께는 유지돼요. 끄면 조각을 움직여도 현재 높이가 고정돼요. 정밀하게 옮길 땐 핀셋을 쓰세요.'],
  ['move','밀착과 자동 받침','윗조각을 고르고 밀착을 누르세요. 잘린 가장자리 중 아랫조각과 겹치는 부분만 붙어요. 안쪽의 엠보싱과 굴곡은 그대로 남아요. 밀착 해제를 누르면 원래 모양으로 돌아가요.'],
  ['bend','구부리기 (B)','따라 휘기로 종이를 위아래로 끌면 연결된 부분도 함께 휘어요. 축으로 휘기는 고정할 곳에서 들어 올릴 끝까지 그으세요. 끝점을 위아래로 끌어 높이를, 점 이동으로 방향을 바꿔요.'],
  ['cross','경계 잇기','끼운 다음 경계 잇기를 누르면 접힌 곳이 완만해져요. 경계 폭으로 범위를 조절하세요.'],
  ['cross','자유 영역','윗조각 끝을 둘러 그린 뒤 놓으면 아래 조각을 찾아 자동으로 끼워요. 전체 선택이나 영역 수정으로 모양을 다듬을 수도 있어요.'],
  ['cross','끼워 맞춤 (X)','윗조각 안에서 아래 조각까지 끌면 잘린 부분이 날개처럼 복원돼 밑으로 들어가요. 뒤로와 앞으로로 경계를 다듬으세요.'],
  ['restore','복원','복원할 조각을 선택하고 남은 종이에서 잘린 쪽으로 칠하세요. 원본 보기를 켜면 그림을 맞추기 쉬워요.'],
  ['move','같은 층에 놓기','옮기기에서 다음도 같은 층을 켜고 파츠를 올리세요. 이미 올린 파츠는 층 배치에서 기준 조각을 고르세요. 같은 층은 간격을 함께 조절해요. 순서대로 쌓기를 고르면 다시 분리돼요.'],
  ['move','핀셋으로 미세 조정','옮기기에서 레이어를 선택하고 핀셋을 켜세요. 화면 어디를 끌어도 선택한 조각만 천천히 움직여요. 방향키로 1px씩, Shift와 함께 누르면 10px씩 옮겨요. 자동 맞춤은 잠시 쉬어요.'],
  ['glue','가조립','선반을 크게 열고 가조립을 누르세요. 맞춰 볼 조각만 체크하고 카드에 올리면 각각 별도 레이어가 돼요.'],
  ['trim','다듬기','선반의 조각을 눌러 크게 여세요. 가장자리를 깎고 복원하거나, 영역을 둘러 그려 안쪽이나 바깥쪽을 잘라내세요.'],
  ['press','앞면 보기 확대','뒷면에서 앞면 보기 창에 마우스를 놓고 휠로 확대하세요. 그림을 끌면 확대 위치가 바뀌어요. 펜 따라가기를 켜면 누르는 곳을 따라가요. 창의 제목을 끌어 위치도 옮길 수 있어요.'],
  ['press','뒷면에서 엠보싱','선반에서 조각을 열고 뒷면(F)을 누르세요. 작은 창에서 앞면을 보며 누르면 볼록해져요. 앞면 비춰 보기로 위치를 맞추고, 뒷면 불러오기로 무늬를 바꿀 수 있어요.'],
  ['press','모양 잡기와 지우개','반경을 1~100px로 맞춰 문질러 보세요. 안쪽 전체 볼록을 누르면 테두리는 고정하고 기존 볼록 자국을 고르게 바꿔요. 가장자리로 단면을 누르거나 Alt를 누른 채 문질러 엠보싱을 지울 수 있어요.'],
  ['paint','색칠','옆면 칠하기에서 검은색, 주변 색, 내 색으로 둘레를 채워요. 가장자리를 따라 그리면 그 부분만 칠해요.'],
  ['glue','선반에서 조립하기','큰 조각을 열고 조각 붙이기를 누르세요. 작은 조각을 고른 뒤 드래그하면 위치가 바뀌어요. 조립한 묶음을 통째로 카드에 올리거나, 크게 편집에서 한 겹씩 떼어낼 수 있어요.'],
  ['border','테두리 재단','원본 카드의 가장자리를 오려 선반에 두거나 같은 자리에 겹쳐요. 직접 자른 조각은 층 배치에서 맨 앞에 고정하세요.'],
  ['frame','장식 프레임','그림 바깥에 아이보리, 별밤, 원목 장식을 더해요. 완성하기의 전시용 액자와 별도로 편집할 수 있어요.'],
  ['move','한 장씩 쌓기','중력을 켜고 선반에서 조각을 한 장씩 가져와 보세요. 겹친 곳에 놓으면 위에 얹히고 받침을 빼면 내려앉아요. 레이어 옆의 높이별을 누르면 같은 높이의 조각을 모아 볼 수 있어요.'],
  ['glue','붙이기','먼저 겹쳐 놓고 붙이기에서 재료를 골라 윗장을 누르세요. 붙인 조각은 한 묶음으로 옮겨져요. 바탕에 붙이면 고정돼요. 오른쪽에서 연결을 고른 뒤 테이프를 떼면 그 자리에서 분리돼요.'],
  ['resin','부분 레진과 전체 코팅','부분을 고르고 별이나 눈동자처럼 빛을 줄 곳에 한 방울 찍어 보세요. 지우개로 넘친 곳만 닦을 수 있어요. 전체를 고르면 그 종이의 코팅이 한 번에 바뀌어요.'],
  ['frame','3D 모델과 작업 파일','완성하기에서 3D 모델을 저장하고 Blender에서 glTF 2.0으로 가져오세요. 공방에서 다시 편집하려면 작업 파일을 저장한 뒤 도안 선택에서 여세요.'],
  ['frame','액자에 담기','완성하기에서 액자를 선택하고 PNG로 저장하거나 보관함에 담으세요.']
 ];
 show('튜토리얼 선택','<p class="modalnote">단계별로 따라 해 보세요. 진행 중인 작업은 도안별로 저장돼요.</p><section id="lessons"></section><details class="toolNotes"><summary>도구별 사용법과 단축키</summary><div class="guide">'+info.map(([k,t,help])=>toolArt[k]+'<div><b>'+t+'</b>'+help+'</div>').join('')+'</div><p class="aside">우클릭 드래그로 회전하고 평면 버튼으로 돌아와요. 휠을 굴려 확대하고, 휠을 누른 채 드래그하면 화면이 움직여요. 스페이스를 누르고 드래그해도 돼요. Shift + 클릭은 파편이나 조각 삭제, Ctrl/⌘ Z는 실행 취소예요. 레이어 옆 ↺ 버튼으로 원본부터 시작할 수 있어요.</p></details><div class="dialogActions"><button class="secondary" id="helpSound"></button><button class="cta" id="ok">작업대로 돌아가기</button></div>');
 Tutorial.menu();Practice.menu();
 function soundLabel(){byId('helpSound').innerHTML=icon(muted?'mute':'sound')+(muted?'소리 켜기':'소리 끄기')}
 soundLabel();action('helpSound',()=>{GameMusic.toggleMute();soundLabel()});action('ok',hide)
});
action('close',hide);
modal.addEventListener('click',e=>{if(e.target===modal){let r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)hide()}});
function download(c,title){
 c.toBlob(blob=>{
  const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=title.replace(/[\\/?%*:|"<>]/g,'_')+'.png';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
 },'image/png')
}
action('export',()=>{download(S.snap(),current.title);sound('click')});
function previewPic(c){
 let sm=surface(c.width/3,c.height/3);sm.getContext('2d').drawImage(c,0,0,sm.width,sm.height);
 return sm.toDataURL('image/webp',.88)
}
action('finish',()=>{
 if(!current)return;Reverse.settle();
 if(S.auto){S.auto=false;refreshView()}
 show('작품 완성','<div class="finishPreview"><img alt="완성 작품"></div><input id="workTitle" aria-label="작품 이름" type="text" placeholder="작품 이름" maxlength="32"><div class="dialogActions"><button class="secondary" id="savePic">'+icon('download')+'PNG 저장</button><button class="cta" id="collect">'+icon('gallery')+'보관함에 담기</button></div>');
 if(S.tray.length){const note=document.createElement('p');note.className='modalnote';note.textContent='선반의 조각은 작품과 함께 보관되며 완성 이미지에는 포함되지 않아요.';byId('workTitle').before(note)}
 const title=byId('workTitle');title.value=MyArt.own(current)?current.title:English.ui(current.title);
 const exhibit=Exhibit.setup(),evaluation=ScoreUI.setup(title);Output.bind(title,exhibit,evaluation);
 action('savePic',()=>{
  const image=exhibit.canvas(),share=evaluation?.print();
  download(share?ScorePrint.compose(image,share.stats,share.title,share.en):image,title.value.trim()||current.title)
 });
 action('collect',async()=>{
  byId('collect').disabled=true;
  const record={id:makeid(),key:current.id,title:title.value.trim()||current.title,thumb:exhibit.thumb(),state:snapState(),art:MyArt.own(current)?current:null};
  if(evaluation?.stats.count){
   const {score,grade,stars}=evaluation.stats;
   record.rating={score,grade,stars}
  }
  savedWorks.unshift(record);
  let saved=!!db;try{await file('shelf',savedWorks)}catch{saved=false}
  hide();sound('finish');toast(saved?'작품을 보관함에 담았어요.':'이 창에서만 보관돼요. PNG로도 저장해 주세요.',2450)
 });
 sound('finish')
});
function shelf(){
 show('내 작품 보관함',savedWorks.length?'<div class="decks archive"></div><p class="modalnote">작품은 이 브라우저에 보관돼요. 작품을 누르면 다시 편집할 수 있어요.</p>':'<p>아직 보관한 작품이 없어요. 작업대에서 완성하기를 눌러 첫 작품을 담아 보세요.</p><div class="dialogActions"><button class="cta" id="back">작업대로</button></div>');
 if(!savedWorks.length){action('back',()=>{hide();setView(false)});return}
 for(let work of savedWorks){
  const a=document.createElement('article');a.innerHTML='<button class="deck"><img alt=""><span></span></button><div class="bar"><button class="danger" title="작품 삭제">'+icon('trash')+' 삭제</button></div>';
  a.querySelector('img').src=work.thumb;a.querySelector('span').textContent=work.title;
  if(work.rating){
   const {score,grade,stars}=work.rating;
   const mark=document.createElement('small');mark.className='archiveRating';mark.textContent=grade+' · '+score+' / 100  ·  ★ '+stars;
   a.querySelector('.deck').appendChild(mark)
  }
  a.firstChild.onclick=()=>confirmBox('이 작품을 열까요?','해당 도안의 작업 중인 내용이 보관한 작품으로 바뀌어요. 보관함의 원본은 그대로 남아요.','열기',async()=>{
   if(work.art){try{await MyArt.remember(work.art)}catch{}}
   await openCard(designs[work.key],work.state)
  });
  a.querySelector('.danger').onclick=()=>confirmBox('보관함에서 삭제할까요?','삭제한 작품은 되돌릴 수 없어요. 작업대에 있는 그림은 그대로 남아요.','삭제',async()=>{
   const list=savedWorks.filter(v=>v.id!==work.id);
   try{await file('shelf',list);savedWorks=list;shelf()}catch{toast('보관함을 변경할 수 없어요.')}
  });
  document.querySelector('.archive').appendChild(a)
 }
}
action('shelf',shelf);
Reverse.bind();
(async()=>{
 muted=get('muted',false);GameMusic.init();
 for(let el of document.querySelectorAll('button[title]'))el.setAttribute('aria-label',el.title);
 English.start();StudioExtras.init();ScoreUI.init();
 const entry=new URLSearchParams(window.location.search).get('card');
 loading=true;
 await initDB();
 const first=['foxshow','foxlab'].includes(entry)?entry:get('current',null)||(db&&await file('current').catch(()=>null))||'fox';
 loading=false;
 // A temporarily unavailable imported image should remain the last design
 // until the user explicitly opens or edits something else.
 await openCard(designs[first]||designs.fox,null,false,!!designs[first]);
 Reverse.ensure();zoom(1);S.resize();Tutorial.init();
 // Direct link to the example booklet. Never open a private project by URL.
 if(entry==='foxshow'&&current===Lesson.card&&!modal.open&&new URLSearchParams(location.search).get('plan')==='1'){
  byId('finish').click();
  byId('openPlan')?.click()
 }
})();
