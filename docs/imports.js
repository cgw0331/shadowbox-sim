'use strict';
// User art and its matching paper masks share one browser-local design ID.
const MyArt=(()=>{
 const own=d=>!!d&&!d.cuts.length;
 let processing=false;
 async function init(){
  const old=await file('image');
  if(old)designs[old.id]=old;
  const list=await file('imports')||[];
  for(const id of list){
   const data=await file('art.'+id);
   if(data)designs[id]=data
  }
 }
 async function remember(data){
  if(data.id==='custom'){designs.custom=data;await file('image',data);return}
  designs[data.id]=data;
  await file('art.'+data.id,data);
  await file('imports',Object.values(designs).filter(d=>own(d)&&d.id!=='custom').map(d=>d.id))
 }
 async function forget(d){
  if(current===d)await openCard(designs.fox);
  await file(d.id==='custom'?'image':'art.'+d.id,null);
  await file('draft.'+d.id,null);
  await file('imports',Object.values(designs).filter(t=>own(t)&&t!==d&&t.id!=='custom').map(t=>t.id));
  delete designs[d.id];delete localCache[d.id];
  try{localStorage.removeItem(storeKey+'desk.'+d.id)}catch{}
  deckSelect()
 }
 function tile(d,el,box){
  const entry=document.createElement('div');
  entry.className='localDeck';
  const remove=document.createElement('button');
  remove.className='removeArt';remove.innerHTML=icon('x');
  remove.title=d.title+' 도안 삭제';remove.setAttribute('aria-label',remove.title);
  remove.onclick=()=>confirmBox('내 그림에서 삭제할까요?','이 도안의 작업대와 선반도 삭제돼요. 보관함에 넣은 작품은 그대로 남아요.','삭제',()=>forget(d).catch(()=>toast('이 도안을 지우지 못했어요.')));
  entry.append(el,remove);box.appendChild(entry)
 }
 async function load(f){
  if(!f||processing||loading||gesture)return;
  processing=true;
  const url=URL.createObjectURL(f);
  try{
   if(!/^image\/(png|jpe?g|webp|avif|bmp)$/i.test(f.type)&&!(/\.(png|jpe?g|webp|avif|bmp)$/i.test(f.name||'')&&!f.type))throw Error('format');
   const pic=await imageLoad(url);
   const r=pic.naturalWidth/pic.naturalHeight;
   if(r>5||r<.2){
    show('그림 비율을 확인해 주세요','<p>가로와 세로의 차이가 5배 이내인 그림을 골라 주세요.</p>');return
   }
   const scale=Math.min(1536/Math.max(pic.width,pic.height),Math.max(1,960/Math.max(pic.width,pic.height)));
   const w=Math.max(1,Math.round(pic.width*scale)),h=Math.max(1,Math.round(pic.height*scale));
   const cv=surface(w,h),c=cv.getContext('2d',{willReadFrequently:true});
   c.imageSmoothingQuality='high';c.drawImage(pic,0,0,w,h);
   const pixels=c.getImageData(0,0,w,h).data;let hasInk=false;
   for(let i=3;i<pixels.length;i+=4)if(pixels[i]>8){hasInk=true;break}
   if(!hasInk){show('그림이 비어 있어요','<p>투명한 부분만 있는 그림은 오릴 수 없어요.</p>');return}
   // Preserve alpha and fine boundaries without adding JPEG artefacts.
   const src=cv.toDataURL('image/png');
   const same=Object.values(designs).find(d=>own(d)&&d.src===src);
   const data=same||{id:'own_'+makeid(),title:(f.name||'').replace(/\.[^.]+$/,'').slice(0,28)||'내 그림',src,w,h,cuts:[],start:[]};
   hide();
   designs[data.id]=data;
   await openCard(data,null,!same);
   if(current!==data)return;
   sound('glue');
   try{
    if(!same)await remember(data);
    if(!db)throw Error('storage');
    toast(same?'이전에 작업하던 그림을 열었어요.':'오릴 대상을 클릭하면 윤곽을 찾아요.',2200)
   }catch{toast('그림은 이 창을 닫을 때까지 유지돼요. 완성 후 PNG로 저장해 주세요.',3100)}
  }catch{show('그림을 읽을 수 없어요','<p>PNG, JPG, WebP, AVIF 또는 BMP 그림 파일을 선택해 주세요.</p>')}
  finally{processing=false;URL.revokeObjectURL(url)}
 }
 function listen(){
  const input=byId('import');
  action('openArt',()=>input.click());
  input.onchange=e=>{const f=input.files[0];input.value='';load(f)};
  const accepts=e=>!gesture&&!dragItem&&(!modal.open||!!byId('importBtn'))&&e.dataTransfer?.types.includes('Files');
  document.addEventListener('dragover',e=>{
   if(!e.dataTransfer?.types.includes('Files'))return;
   e.preventDefault();
   if(!accepts(e))return;
   e.dataTransfer.dropEffect='copy';document.body.classList.add('dropArt')
  },true);
  document.addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('dropArt')});
  document.addEventListener('drop',e=>{
   document.body.classList.remove('dropArt');
   if(!e.dataTransfer?.types.includes('Files'))return;
   e.preventDefault();e.stopPropagation();
   if(accepts(e))load(e.dataTransfer.files[0])
  },true);
  window.addEventListener('blur',()=>document.body.classList.remove('dropArt'));
  document.addEventListener('paste',e=>{
   if(gesture||(modal.open&&!byId('importBtn'))||e.target.closest('input,textarea,[contenteditable]'))return;
   const pic=[...e.clipboardData?.files||[]].find(f=>f.type.startsWith('image/'));
   if(pic){e.preventDefault();load(pic)}
  })
 }
 return {init,own,listen,tile,remember}
})();
