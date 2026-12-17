'use strict';
// Plane IDs survive save/restore. They do not point at another layer, so
// removing an original leaves all the remaining siblings linked together.
const Depth=(()=>{
 let repeat=false;
 const rim=l=>l?.rim??!!(l?.frame||l?.fragment?.frame);
 const peers=(list,l)=>l.plane?list.filter(p=>p!==l&&p.plane===l.plane):[];
 const group=()=>S.solo?S.solo.attached||[]:S.layers.slice(1);
 // A flush fit is a live contact constraint. It does not alter authored
 // emboss or bend strokes, and a new spacer ends it for this whole plane.
 const fitted=l=>!!l.conform&&l.gap===0&&l.bond==='paste';
 function unfit(l){
  if(!l.conform)return;
  delete l.conform;
  if(l.tapedTo)Tape.restoreLift(l)
 }
 function leave(l){
  delete l.plane;delete l.fromBase;delete l.forceTop
 }
 function join(l,t){
  l.plane=t.plane||=makeid();l.gap=t.gap;
  if(!fitted(l))unfit(l);
  if(t.fromBase)l.fromBase=true;else delete l.fromBase;
  if(t.forceTop)l.forceTop=true;else delete l.forceTop
 }
 function sync(l){
  if(!fitted(l))unfit(l);
  if(l.plane)for(const p of group())if(p.plane===l.plane&&p!==l){
   p.gap=l.gap;
   if(!fitted(p))unfit(p)
  }
 }
 function copy(d){
  const remap=new Map();leave(d);
  for(const p of d.attached||[])if(p.plane){
   if(!remap.has(p.plane))remap.set(p.plane,makeid());
   p.plane=remap.get(p.plane)
  }
 }
 function beforeRim(list,start){
  const i=list.findIndex((p,i)=>i>=start&&rim(p));
  return i<0?list.length:i
 }
 function insert(list,l,ref,start=1,stack=[l]){
  leave(l);
  if(!fitted(l))unfit(l);
  const valid=p=>p&&!p.hidden&&list.indexOf(p)>=start&&!rim(p);
  const t=repeat&&!rim(l)&&(valid(ref)?ref:list.slice(start).reverse().find(valid));
  let at=rim(l)&&stack.length===1?list.length:beforeRim(list,start);
  if(t){
   join(l,t);
   at=list.findLastIndex(p=>p.plane===l.plane)+1
  }
  list.splice(at,0,...stack)
 }
 function change(l,value){
  const list=S.solo?S.solo.attached:S.layers,start=S.solo?0:1;
  if(!list||list.indexOf(l)<start)return;
  if(l.tapedTo||S.solo&&Tape.descendants(l).length){toast('높이 기준을 바꾸려면 먼저 접착을 풀어 주세요.');renderLayers();return}
  const t=list.find(p=>value==='match:'+p.id);
  edit(()=>{
   Gravity.release([l]);leave(l);
   if(value==='base'||value==='top'||value==='rim')unfit(l);
   const shiftTo=get=>{list.splice(list.indexOf(l),1);list.splice(get(),0,l)};
   if(t&&t!==l){
    join(l,t);
    shiftTo(()=>list.findLastIndex(p=>p.plane===l.plane)+1)
   }else if(value==='base'){
    if(rim(l))l.rim=false;
    l.fromBase=true;shiftTo(()=>start)
   }else if(value==='rim'){
    l.rim=true;shiftTo(()=>list.length)
   }else if(value==='top'||value==='inside'){
    l.rim=false;if(value==='top')l.forceTop=true;
    shiftTo(()=>value==='top'?list.length:beforeRim(list,start))
   }else if(rim(l)){
    l.rim=false
   }
   highlight(l)
  });reveal();sound()
 }
 function flush(all=false){
  if(gesture||!cur())return;
  const list=group(),sel=cur();
  const affected=all?Assembly.flatten(list):list.filter(l=>l===sel||sel.plane&&sel.plane===l.plane);
  if(!affected.length)return;
  const release=all?affected.every(fitted):fitted(sel);
  edit(()=>{
   Gravity.release(affected);
   for(const l of affected){
    if(release){unfit(l);continue}
    l.gap=0;l.bond='paste';l.conform=true;
    if(l.tapedTo)l.tapeLift=0;
    delete l.fromBase;delete l.forceTop
   }
   stopOrbit();S.explode=S.targetSpread=0;S.focusUntil=0;S.anim=null
  });
  sound('glue');
  toast((all?'전체':affected.length>1?'같은 층':sel.name)+
   (release?' · 밀착을 풀고 원래 굴곡을 복원했어요.':' · 받침에 닿는 가장자리만 붙이고 안쪽 볼륨은 살려요.'))
 }
 function controls(l){
  const list=group();if(!list.includes(l))return;
  const box=byId('settings');
  box.insertAdjacentHTML('afterbegin','<label class="planeRow">층 배치<span><select id="heightPlane" aria-label="층 배치"></select></span></label>');
  const el=byId('heightPlane');
  function add(value,text){const opt=document.createElement('option');opt.value=value;opt.textContent=text;el.appendChild(opt)}
  add('stack','자동 받침');add('base','바탕 기준 높이');
  if(list.some(p=>p!==l&&rim(p)))add('inside','고정한 조각 아래로');
  add('top','맨 위로 쌓기');add('rim','맨 앞에 고정');
  const siblings=peers(list,l);
  for(const [i,p] of list.entries())if(l!==p){
   add('match:'+p.id,'같은 층 · '+(i+1)+' '+(S.solo?p.name:PieceNames.display(p)))
  }
  el.value=siblings.length?'match:'+siblings[0].id:rim(l)?'rim':l.fromBase?'base':l.forceTop?'top':'stack';
  el.title=siblings.length?'같은 층의 조각은 간격을 함께 조절해요.':'목록에서 같은 높이에 놓을 다른 조각을 선택하세요.';
  el.disabled=!!l.tapedTo||!!S.solo&&!!Tape.descendants(l).length;
  el.onchange=()=>change(l,el.value);
  const parts=order(S.solo?Assembly.members(S.solo).filter(r=>!r.hidden||r===S.solo):Assembly.flatten(S.layers.filter(r=>!r.hidden)).filter(r=>!r.hidden));
  const i=parts.indexOf(l);
  let below=null;
  if(i>0)below=parts[layout(parts).supports[i]];
  const fitButton=(id,on,label,hint)=>'<button id="'+id+'" aria-pressed="'+on+'" title="'+hint+'">'+label+'</button>';
  const one=fitted(l),all=Assembly.flatten(list).every(fitted);
  box.insertAdjacentHTML('afterbegin','<div class="seatLine"><span id="footLabel"></span>'+
   fitButton('flattenOne',one,one?'밀착 해제':'밀착',one?'선택한 층의 원래 굴곡 복원 · 종이풀과 간격 0 mm 유지':'선택한 층에서 받침에 닿는 가장자리만 붙이기 · 종이풀 0 mm')+
   fitButton('flattenAll',all,all?'전체 해제':'전체 밀착',all?'모든 층의 원래 굴곡 복원 · 종이풀과 간격 0 mm 유지':'모든 층에서 받침에 닿는 가장자리만 붙이기 · 종이풀 0 mm')+'</div>');
  const label=byId('footLabel');label.textContent=below?'받침 · '+below.name:l.hidden?'숨긴 조각':'바탕 조각';label.title=label.textContent;
  action('flattenOne',()=>flush(false));action('flattenAll',()=>flush(true))
 }
 function badge(l){
  const list=group(),matches=peers(list,l);
  if(matches.length){
   const n=list.findIndex(p=>p.plane===l.plane)+1;
   return '<b class="planeTag" title="같은 높이로 배치된 조각">같은 층 '+n+'</b>'
  }
  return rim(l)?'<b class="planeTag">맨 앞</b>':l.fromBase?'<b class="planeTag">바탕</b>':''
 }
 function button(){
  return '<button id="sameNext" aria-pressed="'+repeat+'" class="'+(repeat?'active':'')+'" title="선택한 조각과 같은 높이에 다음 조각을 놓아요. 고정한 조각은 위에 남아요.">다음도 같은 층<i class="switchMark"></i></button>'
 }
 function toggle(){
  repeat=!repeat;renderContext();sound();
  toast(repeat?'다음 조각부터 선택한 조각과 같은 높이에 놓아요.':'다음 조각부터 한 층씩 쌓아요.',1700)
 }
 // When the shelf base itself is a frame, draw its contents behind it.
 function order(layers){
  const out=[];
  for(let i=0;i<layers.length;i++){
   const l=layers[i];
   if(l.attached&&rim(l)&&!l.attached.some(p=>p.tapedTo===l.id)){
    while(i+1<layers.length&&l.attached.includes(layers[i+1]))out.push(layers[++i])
   }
   out.push(l)
  }
  return out
 }
 // One stock per drawing, in the same units as the 15 px/mm tape gaps.
 // Unspecified stock preserves the original base, frame and cutout sizes.
 const validPaper=mm=>Number.isFinite(mm)&&mm>=.01&&mm<=3&&Math.round(mm*100)/100===mm;
 const bulk=(l,studio=S)=>(studio.paperMm!=null?studio.paperMm*15:l.id==='base'?13:l.frame&&l.frame.kind!=='border'?7:5)+(l.resin?3:0);
 function layout(layers,studio=S){
  return Seating.layout(layers,studio,l=>bulk(l,studio),rim)
 }
 return {insert,change,flush,controls,button,toggle,validPaper,bulk,layout,badge,order,copy,sync,leave,join,rim}
})();
