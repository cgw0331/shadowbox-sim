'use strict';
// One degree of freedom along the card normal. The board, not the camera,
// defines down. The resting layout is authoritative even during a fall.
const Gravity=(()=>{
 const enabled=()=>!S.holds;
 const groups=()=>[Depth.order(Assembly.flatten(S.layers.filter(l=>!l.hidden)).filter(l=>!l.hidden)),
  ...S.tray.filter(Assembly.grouped).map(l=>Depth.order(Assembly.members(l).filter(v=>v===l||!v.hidden)))];
 function capture(){
  if(enabled())return;
  const next=[];
  for(const list of groups()){
   if(list.length<2)continue;
   const result=Depth.layout(list);
   for(let i=1;i<list.length;i++){
    const l=list[i];
    next.push([l.id,list[0].id,result.levels[i]-Depth.bulk(l)-l.gap*15])
   }
  }
  S.holds=next
 }
 function release(list){
  if(!enabled())S.holds=S.holds.filter(([id])=>!list.some(l=>l.id===id))
 }
 function sync(){
  const el=byId('gravityToggle');if(!el)return;
  el.setAttribute('aria-pressed',String(enabled()));
  el.title=enabled()?'중력 켜짐 · 놓으면 카드 면을 향해 내려앉아요':'중력 꺼짐 · 옮길 때 현재 높이를 유지해요';
  el.setAttribute('aria-label','카드 중력')
 }
 function toggle(){
  if(!current||gesture)return;
  edit(()=>{
   S.holds=enabled()?[]:null;S.anim=null;S.fall=null;S.focusUntil=0;
   sync()
  });
  sound();toast(enabled()?'중력 켜짐 · 카드 면을 향해 내려앉아요.':'중력 꺼짐 · 옮겨도 현재 높이를 유지해요.',1900)
 }
 function reset(holds){
  S.fall=null;S.heights=null;S.holds=holds?holds.map(row=>row.slice()):null;sync()
 }
 function commit(before){
  if(!enabled()){capture();S.anim=null;S.fall=null;return}
  if(!S.heights||S.back||S.compare||S.explode||S.single||S.solo&&!Assembly.editing())return;
  const source=S.heights;
  const list=S.solo?Assembly.members(S.solo):Assembly.flatten(S.layers);
  const incoming=list.filter(l=>!source.has(l.id)&&!l.hidden&&l.id!=='base');
  const moved=list.find(l=>l.id===S.dropped);
  const lifted=new Set([...incoming,...(moved?Assembly.carried(moved):[])].map(l=>l.id));
  if(S.anim)lifted.add(S.anim.id);
  S.anim=null;
  if(!lifted.size&&!before.holds&&list.length===source.size&&
     !list.some(l=>source.has(l.id)&&source.get(l.id).gap!==l.gap))return;
  if(S.fall?.motion)S.fall=null;
  S.fall={source,lifted,start:null}
 }
 // Exact solution of z'' = -g - drag*z'. The contact constraint removes
 // normal speed on landing. No lateral drift, bounce or frame-rate dependence.
 function travel(seconds){
  const damping=5.5,g=2650;
  return (g/damping)*(seconds+Math.expm1(-damping*seconds)/damping)
 }
 function offsets(st,layers,levels,now,allow){
  const z=layers.map(()=>0);
  if(st!==S)return z;
  if(!allow||!enabled()){
   st.fall=null;
   if(allow)st.heights=new Map(layers.map((l,i)=>[l.id,{gap:l.gap,z:levels[i]}]));
   return z
  }
  const active=typeof gesture!=='undefined'&&gesture;
  const drag=active?.type==='drag'&&!active.fine&&active.l;
  if(drag){
   st.fall=null;
   if(drag.x===active.initial[0]&&drag.y===active.initial[1])return z;
   const root=layers.indexOf(drag);
   if(root>=0){
    const members=Assembly.carried(drag);
    const lift=Math.max(0,(st.heights?.get(drag.id)?.z??0)-levels[root])+13;
    for(let i=0;i<layers.length;i++)if(members.includes(layers[i]))z[i]=lift
   }
   return z
  }
  const fall=st.fall;
  if(fall){
   if(fall.start===null)fall.start=now;
   const down=travel(Math.max(0,now-fall.start)/1000);
   let airborne=false;
   // A front frame is sorted last. Its first child can be the moving
   // handle, so exclude the fixed sheet by identity, not by index.
   for(let i=0;i<layers.length;i++){
    if(layers[i]===S.solo||layers[i].id==='base')continue;
    const id=layers[i].id,old=fall.source.get(id)?.z??0;
    const h=fall.lifted.has(id)?Math.max(0,old-levels[i])+(fall.source.has(id)?13:28):old-levels[i];
    z[i]=Math.max(0,h-down);
    if(z[i]>.02)airborne=true
   }
   if(!airborne)st.fall=null
  }
  st.heights=new Map(layers.map((l,i)=>[l.id,{gap:l.gap,z:levels[i]+z[i]}]));
  return z
 }
 return {toggle,enabled,commit,reset,sync,offsets,release,travel}
})();
