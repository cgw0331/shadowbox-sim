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
 const presets=[['얇은 종이',.10],['카드',.30],['두꺼운 카드',.60],['보드',1]];
 // The five-sheet gauge is CSS only. Rebuild contact heights once on Apply.
 function paperDialog(data,initial,mode,apply){
  const legacy=!Depth.validPaper(initial),start=legacy ? .30 : initial;
  const hint=mode==='resume'?'이전에 작업하던 그림이에요. 조각과 배치를 유지해요.':
   legacy?'기존 도안은 종이마다 두께가 달라요. 적용하면 한 가지 두께로 맞춰요.':'배경 카드와 잘라낸 조각, 프레임에 똑같이 적용돼요. 테이프 두께는 그대로예요.';
  show(mode==='edit'?'종이 두께':'내 그림 불러오기',`<form id="stockEditor">
   <div class="stockSample">
    <img id="stockArt" alt="">
    <div><b id="stockName" data-no-i18n></b>
     <div class="stockGauge" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
     <div class="stockTotal"><span>5장 겹쳤을 때</span><strong id="stockTotal"></strong></div>
    </div>
   </div>
   <div class="stockLine"><label for="stockValue">한 장 두께</label>
    <div><input type="number" id="stockValue" min="0.01" max="3" step="0.01" inputmode="decimal" required aria-describedby="stockBounds"> mm</div>
   </div>
   <input type="range" id="stockRange" min="0.01" max="3" step="0.01" aria-label="종이 두께 조절">
   <div id="stockBounds"><span>0.01 mm</span><span>0.01 mm 단위</span><span>3.00 mm</span></div>
   <div class="stockPresets">${presets.map(([name,n])=>'<button type="button" data-mm="'+n+'"><span>'+name+'</span><b>'+n.toFixed(2)+' mm</b></button>').join('')}</div>
   <p class="modalnote">${hint}</p>
   <div class="dialogActions">
    <button class="secondary" id="stockCancel" type="button">취소</button>
    ${legacy&&mode==='resume'?'<button class="secondary" id="stockKeep" type="button">기존 두께 유지</button>':''}
    <button class="cta" id="stockApply" type="submit">${mode==='edit'?'적용':mode==='resume'?'이어서 열기':'불러오기'}</button>
   </div></form>`);
  const form=byId('stockEditor'),number=byId('stockValue'),slider=byId('stockRange');
  const choices=form.querySelectorAll('[data-mm]');
  byId('stockArt').src=data.src;byId('stockName').textContent=data.title;
  function update(mm,typing=false){
   const valid=Depth.validPaper(mm);
   byId('stockApply').disabled=!valid;
   number.setAttribute('aria-invalid',String(!valid));
   form.classList.toggle('invalid',!valid);
   for(const b of choices)b.setAttribute('aria-pressed',String(valid&&Number(b.dataset.mm)===mm));
   if(!valid){byId('stockTotal').textContent='—';return}
   if(!typing)number.value=mm.toFixed(2);
   slider.value=mm;
   slider.style.setProperty('--val',100*(mm-.01)/2.99+'%');
   form.style.setProperty('--sheet',Math.max(1,mm*5)+'px');
   byId('stockTotal').textContent=(mm*5).toFixed(2)+' mm'
  }
  number.oninput=()=>update(number.valueAsNumber,true);
  slider.oninput=()=>update(slider.valueAsNumber);
  for(const b of choices)b.onclick=()=>update(Number(b.dataset.mm));
  action('stockCancel',hide);
  action('stockKeep',()=>{hide();apply(null)});
  form.onsubmit=e=>{
   e.preventDefault();
   const mm=number.valueAsNumber;
   if(!Depth.validPaper(mm))return;
   hide();apply(mm)
  };
  // Release the preview and its pending import on Cancel, Escape or close.
  modal.addEventListener('close',()=>form.remove(),{once:true});
  update(start)
 }
 function setPaper(mm){
  if(mm===S.paperMm||!Depth.validPaper(mm))return;
  edit(()=>{
   S.paperMm=mm;S.bendFrame=null;S.soloBox=null;
   // Re-seat once, then let Gravity.commit pin the new levels if locked.
   Gravity.reset(Gravity.enabled()?null:[])
  })
 }
 function paperControl(box,atBase=false){
  const button=document.createElement('button');
  button.className='paperSettings'+(atBase?' baseStock':'');
  button.innerHTML=icon('layers')+'<span>종이 두께</span><strong>'+(S.paperMm==null?'기존 설정':S.paperMm.toFixed(2)+' mm')+'</strong>'+icon('down');
  button.onclick=()=>{
   if(!gesture&&!loading&&current)paperDialog(current,S.paperMm,'edit',setPaper)
  };
  box.prepend(button)
 }
 async function accept(data,same,mm){
  if(loading||gesture||processing)return;
  processing=true;
  try{
   if(same){
    if(current!==data)await openCard(data);
    if(current!==data)return;
    setPaper(mm)
   }else{
    await openCard(data,{...starter(data),paperMm:mm},true);
    if(current!==data)return;
    designs[data.id]=data;
    await remember(data)
   }
   sound('glue');
   if(!db)throw Error('storage');
   toast(same?'이전에 작업하던 그림을 열었어요.':'오릴 대상을 클릭하면 윤곽을 찾아요.',2200)
  }catch{toast('그림은 이 창을 닫을 때까지 유지돼요. 완성 후 PNG로 저장해 주세요.',3100)}
  finally{processing=false}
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
   let initial=.30;
   if(same)initial=same===current?S.paperMm:(await readDraft(data.id))?.paperMm;
   paperDialog(data,initial,same?'resume':'new',mm=>accept(data,!!same,mm))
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
   e.dataTransfer.dropEffect='copy';document.body.classList.add('dropArt');
   document.body.classList.toggle('dropShelf',!!e.target.closest?.('#rack,#rackMini'))
  },true);
  document.addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('dropArt','dropShelf')});
  document.addEventListener('drop',e=>{
   document.body.classList.remove('dropArt','dropShelf');
   if(!e.dataTransfer?.types.includes('Files'))return;
   e.preventDefault();e.stopPropagation();
   if(!accepts(e))return;
   if(e.target.closest?.('#rack,#rackMini'))ExternalArt.load(e.dataTransfer.files[0]);
   else load(e.dataTransfer.files[0])
  },true);
  window.addEventListener('blur',()=>document.body.classList.remove('dropArt','dropShelf'));
  document.addEventListener('paste',e=>{
   if(gesture||(modal.open&&!byId('importBtn'))||e.target.closest('input,textarea,[contenteditable]'))return;
   const pic=[...e.clipboardData?.files||[]].find(f=>f.type.startsWith('image/'));
   if(pic){e.preventDefault();load(pic)}
  })
 }
 return {init,own,listen,tile,remember,paperControl}
})();
English.add({
 '0.01 mm 단위':'0.01 mm steps','종이 두께':'Paper thickness','한 장 두께':'Thickness per sheet','5장 겹쳤을 때':'5 sheets stacked',
 '종이 두께 조절':'Adjust paper thickness in mm','얇은 종이':'Thin paper','카드':'Card',
 '두꺼운 카드':'Heavy card','보드':'Board','기존 설정':'Original','기존 두께 유지':'Keep original',
 '이어서 열기':'Resume','불러오기':'Import','적용':'Apply',
 '이전에 작업하던 그림이에요. 조각과 배치를 유지해요.':'This artwork is already on your desk. Your pieces and their positions will be preserved.',
 '기존 도안은 종이마다 두께가 달라요. 적용하면 한 가지 두께로 맞춰요.':'This project uses different thicknesses. Apply to use the same thickness for every sheet.',
 '배경 카드와 잘라낸 조각, 프레임에 똑같이 적용돼요. 테이프 두께는 그대로예요.':'Applies to the base, cutouts and frames. Tape thickness stays the same.'
});
