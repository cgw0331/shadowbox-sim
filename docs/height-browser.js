'use strict';
// Inspect the heights returned by the same layout as the renderer. Browsing
// never reorders, hides, detaches or writes anything to a paper layer.
const HeightBrowser=(()=>{
 let active=false,width=100,filter='',design,previous,scroll=0,regularScroll=0;
 let toggle,bar,step,range;
 const mm=n=>(n/100).toFixed(2);
 const title=n=>width===1?mm(n)+' mm':mm(n)+'–'+mm(n+width-1)+' mm';
 function option(list,key,text){
  const el=document.createElement('option');
  el.value=key;el.textContent=text;list.appendChild(el)
 }
 function reset(){
  active=false;filter='';previous=null;scroll=regularScroll=0;
  if(toggle){toggle.setAttribute('aria-pressed','false');bar.hidden=true}
 }
 function init(holder,count){
  // The inspector shares its title strip with the solo and reverse editors.
  if(!holder?.before||!count?.after)return false;
  toggle=document.createElement('button');toggle.id='heightSwitch';toggle.textContent='높이별';
  toggle.title='바탕 앞면부터의 높이로 조각 모아 보기';toggle.setAttribute('aria-controls','heightBands layers');
  count.after(toggle);
  bar=document.createElement('div');bar.id='heightBands';bar.hidden=true;
  step=document.createElement('select');range=document.createElement('select');
  step.setAttribute('aria-label','높이 구간 너비');step.title='높이 구간 너비';
  range.setAttribute('aria-label','표시할 높이 구간');range.title='목록에서 볼 높이 구간';
  for(const n of [1,10,50,100,200])option(step,n,(n/100)+' mm씩');
  step.value=width;bar.append(step,range);holder.before(bar);
  toggle.onclick=()=>{
   if(S.solo)return;
   if(!active)regularScroll=holder.scrollTop;
   active=!active;filter='';scroll=0;
   renderLayers();
   if(!active)holder.scrollTop=regularScroll;
   reveal();sound()
  };
  step.onchange=()=>{width=Number(step.value);filter='';scroll=0;refresh();reveal()};
  range.onchange=()=>{filter=range.value;scroll=0;refresh()};
  holder.addEventListener('scroll',()=>{
   if(active&&!S.solo&&holder.querySelector('.heightPiece'))scroll=holder.scrollTop
  });
  return true
 }
 function row(entry){
  const {l,z,owner}=entry,child=l!==owner;
  const item=document.createElement('button'),picked=l.id===selected;
  item.className='layer heightPiece'+(picked?' picked':'');
  item.setAttribute('aria-pressed',String(picked));
  const height=mm(z)+' mm';
  const parent=child?' · '+PieceNames.display(owner)+' 묶음':'';
  item.title=PieceNames.display(l)+parent+' · 바탕에서 '+height;
  item.setAttribute('aria-label',item.title);
  const thumb=document.createElement('canvas');thumb.width=thumb.height=90;thumb.className='thumb';
  S.thumbnail(l,thumb,true);
  const name=document.createElement('span');name.className='layername';
  const text=document.createElement('b');PieceNames.write(text,l,true);name.appendChild(text);
  if(child){
   const group=document.createElement('span');group.className='heightParent';
   group.textContent=PieceNames.display(owner)+' 묶음';name.appendChild(group)
  }
  const value=document.createElement('strong');value.textContent=height;
  item.append(thumb,name,value);
  item.onclick=()=>{
   if(typeof Tape!=='undefined'&&Tape.selectPart)Tape.selectPart(l);
   else if(child){openSolo(owner);Assembly.choose(l)}
   else select(l,true)
  };
  return item
 }
 function refresh(){
  if(!active||S.solo||!range)return;
  const holder=byId('layers'),count=byId('count');
  const roots=S.layers.filter(l=>!l.hidden);
  const layers=Depth.order(Assembly.flatten(roots).filter(l=>!l.hidden));
  if(!layers.length)return;
  const {levels}=Depth.layout(layers,S),owners=new Map();
  for(const root of roots)for(const l of Assembly.members(root))owners.set(l,root);
  // Bucket in integer hundredths so the displayed number and its band always agree.
  const entries=layers.map((l,i)=>{
   const z=Math.round(levels[i]*100/15+1e-7);
   return {l,z,i,key:Math.floor(z/width)*width,owner:owners.get(l)}
  }).sort((a,b)=>b.z-a.z||b.i-a.i);
  const groups=new Map();
  for(const e of entries){
   if(!groups.has(e.key))groups.set(e.key,[]);
   groups.get(e.key).push(e)
  }
  const pick=entries.find(e=>e.l.id===selected);
  if(filter!==''&&(!groups.has(+filter)||(previous!==selected&&pick&&pick.key!==+filter)))filter='';
  previous=selected;
  range.replaceChildren();option(range,'','전체 높이');
  const list=document.createDocumentFragment();
  let visible=0;
  for(const [key,items] of groups){
   option(range,key,title(key));
   if(filter!==''&&+filter!==key)continue;
   const band=document.createElement('div');band.className='heightBand';
   const n=document.createElement('span');n.textContent=items.length+'개';
   band.textContent=title(key);band.appendChild(n);
   band.title='바탕 앞면이 0.00 mm예요. 종이 윗면의 높이를 0.01 mm 단위로 반올림해요.';
   list.appendChild(band);
   for(const entry of items)list.appendChild(row(entry));
   visible+=items.length
  }
  range.value=filter;count.textContent=visible;
  holder.replaceChildren(list);holder.scrollTop=scroll
 }
 function decorate(){
  if(S.solo)return;
  if(!toggle&&!init(byId('layers'),byId('count')))return;
  if(design!==current){design=current;reset()}
  toggle.setAttribute('aria-pressed',String(active));bar.hidden=!active;
  refresh()
 }
 return {decorate,refresh,reset}
})();
