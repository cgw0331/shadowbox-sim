'use strict';
// The top-level layer is the handle for a physical assembly. Inside it the
// cards remain separate, in stable order. Each strip has exactly one parent.
// Peeling one joint releases its branch, without destroying the other strips.
const Tape=(()=>{
 let last=null;
 const rigid=l=>!!l?.tapedTo;
 const anchored=l=>l?.tapedTo==='base';
 const locked=l=>!!l&&(anchored(l)||!!S.solo&&rigid(l));
 const validOrder=list=>{
  const ids=new Set(['base']);
  for(const l of list){
   if(l.tapedTo&&!ids.has(l.tapedTo))return false;
   ids.add(l.id)
  }
  return true
 };
 const scope=()=>S.solo?Assembly.members(S.solo).filter(l=>l===S.solo||!l.hidden):
   Assembly.flatten(S.layers.filter(l=>!l.hidden)).filter(l=>!l.hidden);
 function descendants(l){
  const owner=Assembly.owner(l),ids=new Set([l.id]),branch=[];
  for(const p of owner.attached||[])if(ids.has(p.tapedTo)){
   ids.add(p.id);branch.push(p)
  }
  return branch
 }
 function selectPart(l){
  if(gesture)return;
  const owner=Assembly.owner(l);last=l.id;
  if(owner!==l){openSolo(owner);Assembly.choose(l)}
  else{select(l,true);reveal();sound()}
 }
 function clear(l){
  delete l.tapedTo;delete l.tapeLift;delete l.conform;delete l.bond;l.gap=0
 }
 function canMove(l){
  if(!locked(l))return true;
  toast(anchored(l)?'바탕에 붙어 있어요. 접착을 풀면 옮길 수 있어요.':'붙인 조각은 함께 움직여요. 따로 옮기려면 접착을 풀어 주세요.');return false
 }
 // The real contact, including holes and cutouts, determines where tape
 // goes. A decorative frame can never fill its empty centre.
 function measure(l,list=scope(),neutral=false){
  let order=Depth.order(list),index=order.indexOf(l);
  if(index<1)return null;
  if(neutral&&(l.plane||l.forceTop||l.fromBase)){
   const copy={...l};Depth.leave(copy);
   order=order.slice();order[index]=copy
  }
  const result=Depth.layout(order),at=result.supports[index];
  if(at==null||at>=index)return null;
  const parent=order[at];
  if((parent.id!=='base'||S.sprite(parent).shaped)&&!overlap(l,parent))return null;
  return {parent,lift:result.levels[index]-result.levels[at]-Depth.bulk(l)-l.gap*15}
 }
 function overlap(a,b){
  const m=S.sprite(a),n=S.sprite(b);
  const x=m.x+a.x-n.x-b.x,y=m.y+a.y-n.y-b.y;
  const u0=Math.max(0,-x),v0=Math.max(0,-y),u1=Math.min(m.w,n.w-x),v1=Math.min(m.h,n.h-y);
  if(u0>=u1||v0>=v1)return false;
  const A=Pieces.mapFor(m.tex),B=Pieces.mapFor(n.tex);
  const stride=Math.max(1,Math.floor(Math.sqrt((u1-u0)*(v1-v0)/2500)));
  for(let step=stride;step>=1;step=step===1?0:1){
   for(let i=Math.floor(v0);i<v1;i+=step)for(let j=Math.floor(u0);j<u1;j+=step){
    const U=Math.floor(j+x+.5),V=Math.floor(i+y+.5);
    if(U>=0&&U<B.w&&V>=0&&V<B.h&&A.a[i*A.w+j]>=96&&B.a[V*B.w+U]>=96)return true
   }
  }
  return false
 }
 // A fitted joint has no residual tape offset. When released, probe the
 // current free shape against its parent once so a curved support cannot
 // poke through the restored sheet. Keep the actual attachment intact.
 function restoreLift(l){
  // Include hidden partners when releasing all layers, so showing them
  // again cannot leave a zero-offset stiff sheet buried in its support.
  const all=S.solo?Assembly.members(S.solo):Assembly.flatten(S.layers);
  const parts=Depth.order(all.filter(p=>!p.hidden||p===l||p.id===l.tapedTo));
  const i=parts.indexOf(l),j=parts.findIndex(p=>p.id===l.tapedTo);
  if(j<0||i<=j)return;
  const free={...l,hidden:false};
  delete free.tapedTo;delete free.tapeLift;
  Gravity.release([l]);
  const {levels}=Depth.layout([...parts.slice(0,i),free]);
  l.tapeLift=Math.max(0,levels[i]-levels[j]-Depth.bulk(l)-l.gap*15)
 }
 function setLink(l,parent,lift,internal=false){
  if(!internal)Depth.leave(l);
  l.tapedTo=parent.id;
  if(!l.bond)l.bond=l.gap>0?'black':'paste';
  if(l.gap||l.bond!=='paste')delete l.conform;
  l.tapeLift=l.conform&&!internal?0:lift
 }
 // A former shelf assembly may already contain manually positioned members.
 // Keep those with their original base when joining it to another assembly.
 function seal(root){
  if(!root.attached?.some(p=>!p.tapedTo))return;
  // Measure in display order (contents can sit behind a frame), but
  // always store the root before its children. Never replace a real joint.
  const parts=Depth.order(Assembly.members(root)),{levels,supports}=Depth.layout(parts);
  const base=parts.indexOf(root);
  for(let i=0;i<parts.length;i++){
   const p=parts[i];if(p===root||p.tapedTo)continue;
   const j=supports[i]<i?supports[i]:base;
   setLink(p,parts[j],levels[i]-levels[j]-Depth.bulk(p)-p.gap*15,true)
  }
 }
 function connect(l,material){
  if(!l||l.id==='base'||l===S.solo||l.hidden)return null;
  const owner=Assembly.owner(l);
  if(rigid(l)){
   setBond(l,material);last=l.id;
   return Assembly.all().find(p=>p.id===l.tapedTo)
  }
  const list=scope(),probe=measure(l,list,true);
  if(!probe)return null;
  const parent=probe.parent,host=Assembly.owner(parent);
  if(host===l||host===owner&&!S.solo||S.solo&&Assembly.members(owner).indexOf(parent)>=Assembly.members(owner).indexOf(l))return null;
  if(!overlap(l,parent))return null;
  Depth.leave(l);setBond(l,material);
  Gravity.release(Assembly.carried(l));
  const result=measure(l,list);
  if(!result)return null;
  const lift=result.lift;
  if(!S.solo&&parent.id!=='base'){
   seal(l);
   const stack=Assembly.members(l);delete l.attached;
   S.layers.splice(S.layers.indexOf(l),1);
   (host.attached||=[]).push(...stack);
   selected=host.id
  }
  setLink(l,parent,lift);
  last=l.id;
  if(S.solo)S.joint=l.id;
  S.anim=null;S.focusUntil=0;S.hover=null;
  return parent
 }
 function apply(l,mat){
  if(gesture||!l||l.hidden||l===S.solo||l.id==='base')return;
  const before=snapState();
  const parent=connect(l,mat);
  if(!parent){toast('먼저 붙일 조각을 받침 위에 겹쳐 주세요.');return}
  if(!S.solo)selected=Assembly.owner(l).id;
  commit(before);reveal();sound('glue');
  toast(l.name+' → '+parent.name+' · '+(parent.id==='base'?'바탕에 고정했어요.':'이제 같이 움직여요.'))
 }
 function peel(l,toTray=false){
  if(!l||gesture||l.id==='base')return;
  const owner=Assembly.owner(l),branch=descendants(l),isChild=l!==owner;
  const shelf=toTray||S.tray.includes(owner);
  const inside=!!S.solo;
  edit(()=>{
   cancelPoints();stopOrbit();S.anim=null;S.fall=null;S.focusUntil=0;
   if(S.holds){
    for(const row of S.holds)if(row[0]===l.id)row[2]+=l.gap*15
   }
   if(isChild){
    owner.attached=owner.attached.filter(p=>p!==l&&!branch.includes(p));
    if(!owner.attached.length)delete owner.attached;
    if(branch.length)l.attached=branch;
    if(shelf){
     S.tray.unshift(l);trayPick=isTray(owner)?owner.id:l.id;
     if(inside){
      S.joint=owner.attached?.at(-1)?.id||owner.id;S.soloBox=null;
      tool=Assembly.grouped(owner)?'move':'free';S.home()
     }
    }else{
     S.layers.splice(S.layers.indexOf(owner)+1,0,l);
     if(inside)exitSolo(false)
    }
    Depth.leave(l)
   }
   clear(l);last=null;l.hidden=false;
   if(!shelf){selected=l.id;tool='move';S.explode=S.targetSpread=0}
  });
  if(shelf)newInTray();else reveal();
  sound('cut');
  toast(l.name+(shelf?' · 떼어서 선반에 뒀어요.':Gravity.enabled()?' · 접착을 풀고 아래 받침에 놓았어요.':' · 접착을 풀고 높이는 유지했어요.'))
 }
 // Picking up an unglued piece clears the papers above it. On release it
 // belongs on top of the local pile. Explicit planes and rims stay authored.
 function drop(l){
  if(!Gravity.enabled()||!l||l.tapedTo||l.plane||l.fromBase||l.forceTop||Depth.rim(l))return;
  const list=S.solo?S.solo.attached:S.layers,i=list?.indexOf(l)??-1;
  if(i<0||i===list.length-1||S.solo&&descendants(l).length)return;
  const moved=Assembly.members(l);
  let j=i;
  for(let k=i+1;k<list.length;k++){
   if(Depth.rim(list[k]))break;
   if(list[k].hidden)continue;
   if(moved.some(a=>!a.hidden&&Assembly.members(list[k]).some(b=>!b.hidden&&overlap(a,b))))j=k
  }
  if(j!==i){list.splice(i,1);list.splice(j,0,l)}
 }
 function quick(){
  const l=cur();
  if(gesture||tool!=='move'||S.back||S.orbit||S.compare||!l||l.hidden||l.id==='base'||l===S.solo||l.tapedTo)return;
  apply(l,2)
 }
 function controls(l){
  if(!l||l.id==='base'||S.solo&&l===S.solo||S.back||!['move','glue'].includes(tool))return;
  const list=(S.solo?[l]:Assembly.members(l)).filter(rigid);
  if(tool==='move'&&!l.tapedTo&&!l.hidden&&(!S.solo||!Depth.rim(S.solo))){
   const button=document.createElement('button');
   button.id='quickTape';button.innerHTML='<i class="bondDot black"></i>검은 테이프 붙이기<kbd>T</kbd>';
   button.title='아래 받침에 검은 양면테이프로 붙여요 · 1.0 mm';button.onclick=quick;
   byId('settings').prepend(button)
  }
  if(!list.length&&!(tool==='glue'&&l.bond))return;
  const options=list.length?list:[l];
  const panel=document.createElement('div');panel.className='tapeControl';
  const select=document.createElement('select');select.setAttribute('aria-label','떼어 낼 연결');
  const unstick=document.createElement('button');unstick.id='peelTape';
  const labels=Assembly.all();
  for(const item of options){
   const parent=labels.find(p=>p.id===item.tapedTo);
   const opt=document.createElement('option');opt.value=item.id;
   opt.textContent=item.name+(parent?' → '+parent.name:' · '+adhesives[bonds.indexOf(item.bond)]);
   select.appendChild(opt)
  }
  let focus=options.find(p=>p.id===last)||options.at(-1);
  function sync(){
   select.value=focus.id;select.title=options.length?select.options?.[select.selectedIndex]?.textContent||focus.name:focus.name;
   unstick.textContent=['black','tape'].includes(focus.bond)?'테이프 떼기':'접착 풀기';
   unstick.title=select.title+' · '+unstick.textContent
  }
  select.onchange=()=>{focus=options.find(p=>p.id===select.value);last=focus.id;sync();highlight(focus)};
  unstick.onclick=()=>peel(focus);
  panel.append(select,unstick);byId('settings').prepend(panel);sync()
 }
 return {anchored,locked,quick,canMove,selectPart,validOrder,descendants,clear,restoreLift,measure,seal,connect,apply,peel,controls,drop}
})();
