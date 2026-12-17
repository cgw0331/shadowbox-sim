'use strict';
// Each print owns one immutable PNG. A cut stores a mask and a reference,
// so moving pieces or undoing strokes never copies or shifts the source.
const ExternalArt=(()=>{
 const decoded=new WeakMap();
 const register=(record,img)=>decoded.set(record,img);
 function image(record){
  const img=decoded.get(record);
  if(!img)throw Error('Missing external print');
  return img
 }
 async function prepare(state){
  const sources=new Map();
  for(const record of state.externals||[]){
   if(!decoded.has(record)){
    if(typeof record.src!=='string'||!record.src.startsWith('data:image/png;base64,'))throw Error('Invalid external print');
    const img=await imageLoad(record.src);
    if(img.width!==record.w||img.height!==record.h)throw Error('Unexpected print size');
    register(record,img)
   }
   sources.set(record.id,record)
  }
  for(const l of Assembly.flatten([...state.layers,...(state.tray||[])])){
   if(l.external&&!sources.has(l.external))throw Error('Missing print in project')
  }
 }
 function used(){
  return new Set(Assembly.all().filter(l=>l.external).map(l=>l.external))
 }
 function snapshot(){
  if(!S.externals?.size)return {};
  const externals=Array.from(used(),id=>S.externals.get(id));
  return externals.length?{externals}:{}
 }
 function prune(){
  if(!S.externals?.size)return;
  const ids=used();
  for(const id of S.externals.keys())if(!ids.has(id))S.externals.delete(id)
 }
 function fragment(record,tex){
  const {w,h,a}=Pieces.mapFor(tex);
  let x0=w,y0=h,x1=0,y1=0,visible=false;
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
   if(!a[i])continue;
   if(a[i]>=8)visible=true;
   if(x<x0)x0=x;if(y<y0)y0=y;if(x>=x1)x1=x+1;if(y>=y1)y1=y+1
  }
  if(!visible)return null;
  // Only trim fully transparent margins. Retain disconnected sparkles and glow.
  const width=x1-x0,height=y1-y0,alpha=new Uint8Array(width*height);
  for(let y=y0;y<y1;y++)alpha.set(a.subarray(y*w+x0,y*w+x1),(y-y0)*width);
  return {x:record.x+x0,y:record.y+y0,w:width,h:height,data:Recut.encode(alpha)}
 }
 let busy=false;
 function allowed(){
  if(!current||loading||gesture||busy)return false;
  if(ShelfTrim.picking()||corners.length||S.stroke.length||Finder.progress()){
   toast('진행 중인 재단을 마친 뒤 외부 그림을 추가해 주세요.');return false
  }
  return capacity()
 }
 function listen(){
  const input=byId('externalFile');
  action('addExternal',()=>{if(allowed())input.click()});
  input.onchange=()=>{const f=input.files[0];input.value='';load(f)}
 }
 async function load(f){
  if(!f||!allowed())return;
  const card=S.base,url=URL.createObjectURL(f);
  busy=true;
  try{
   if(!/^image\/(png|jpe?g|webp|avif|bmp)$/i.test(f.type)&&!(!f.type&&/\.(png|jpe?g|webp|avif|bmp)$/i.test(f.name)))throw Error('format');
   const pic=await imageLoad(url);
   if(loading||S.base!==card||gesture)return;
   const name=(f.name||'').replace(/\.[^.]+$/,'').replace(/[<>"&\x00-\x1f\x7f]/g,'_').trim().slice(0,36)||'외부 조각';
   dialog(pic,name)
  }catch{show('그림을 읽을 수 없어요','<p>PNG, JPG, WebP, AVIF 또는 BMP 그림 파일을 선택해 주세요.</p>')}
  finally{busy=false;URL.revokeObjectURL(url)}
 }
 function dialog(pic,title){
  const card=S.base,W=S.w,H=S.h;
  show('외부 조각 불러오기',`<section id="outsideEditor">
   <div class="outsideGrid">
    <div class="outsideMat"><canvas id="outsideCanvas" aria-label="외부 조각 배치 미리보기"></canvas></div>
    <div class="outsideControls">
     <div class="outsideName"><b data-no-i18n></b><small></small></div>
     <label for="outsideSize">크기<output id="outsidePercent"></output></label>
     <input type="range" id="outsideSize" min="5" max="100" value="55" aria-label="외부 조각 크기">
     <label for="outsideAngle">회전<output id="outsideDegrees"></output></label>
     <input type="range" id="outsideAngle" min="-180" max="180" value="0" aria-label="외부 조각 회전">
     <div class="outsideTools">
      <button id="outsideFlip" aria-pressed="false">${icon('compare')}좌우 반전</button>
      <button id="outsideCenter">${icon('center')}가운데로</button>
     </div>
     <label class="outsideCheck"><input type="checkbox" id="outsideBase" checked>카드 위에서 보기</label>
     <p>미리보기에서 그림을 끌어 위치를 정하세요. 선반에 넣은 뒤에도 오리거나 옮길 수 있어요.</p>
    </div>
   </div>
   <p class="outsideHelp" id="outsideHelp" role="status">카드에 올린 외부 조각은 제작 도면에 별도 원본으로 표시돼요.</p>
   <div class="dialogActions">
    <button id="outsideCancel" class="secondary">취소</button>
    <button id="outsideCut" class="secondary">${icon('scissors')}바로 오리기</button>
    <button id="outsideAdd" class="cta">${icon('rack')}선반에 추가</button>
   </div>
  </section>`);
  const root=byId('outsideEditor'),canvas=byId('outsideCanvas'),c=canvas.getContext('2d');
  const size=byId('outsideSize'),angle=byId('outsideAngle'),base=byId('outsideBase'),flip=byId('outsideFlip');
  root.querySelector('b').textContent=title;
  const factor=Math.min(1,960/Math.max(W,H));
  canvas.width=Math.max(1,Math.round(W*factor));canvas.height=Math.max(1,Math.round(H*factor));
  const back=surface(canvas.width,canvas.height),ctx=back.getContext('2d');
  ctx.scale(canvas.width/W,canvas.height/H);
  const roots=S.layers.filter(l=>!l.hidden);
  for(const l of Depth.order(Assembly.flatten(roots).filter(l=>!l.hidden))){
   const m=S.sprite(l);ctx.drawImage(m.tex,m.x+l.x,m.y+l.y)
  }
  let cx=W/2,cy=H/2,mirror=false,drag=null,rect;
  function draw(g,x,y){
   const {w,h,theta,k}=rect;
   g.save();g.translate(x+w/2,y+h/2);g.rotate(theta);g.scale(mirror?-k:k,k);
   g.drawImage(pic,-pic.width/2,-pic.height/2);g.restore()
  }
  function update(){
   const theta=angle.valueAsNumber*Math.PI/180,s=Math.abs(Math.sin(theta)),t=Math.abs(Math.cos(theta));
   const a=pic.width*t+pic.height*s,b=pic.width*s+pic.height*t;
   const k=size.valueAsNumber/100*Math.min(W/a,H/b);
   const w=clamp(Math.ceil(a*k-1e-7),1,W),h=clamp(Math.ceil(b*k-1e-7),1,H);
   const x=clamp(Math.round(cx-w/2),0,W-w),y=clamp(Math.round(cy-h/2),0,H-h);
   rect={w,h,x,y,theta,k};
   root.querySelector('small').textContent=w+' × '+h+' px';
   byId('outsidePercent').textContent=size.value+'%';byId('outsideDegrees').textContent=angle.value+'°';
   for(const el of [size,angle])el.style.setProperty('--val',(el.value-el.min)*100/(el.max-el.min)+'%');
   c.clearRect(0,0,canvas.width,canvas.height);
   if(base.checked){c.globalAlpha=.78;c.drawImage(back,0,0);c.globalAlpha=1}
   c.save();c.scale(canvas.width/W,canvas.height/H);draw(c,x,y);
   const px=1.5*W/canvas.width;c.lineWidth=px*2;c.strokeStyle='#123d39cc';c.strokeRect(x,y,w,h);
   c.strokeStyle='#fff9d5';c.setLineDash([5*px,3*px]);c.strokeRect(x,y,w,h);c.restore()
  }
  function coords(e){
   const r=canvas.getBoundingClientRect();
   return [(e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height]
  }
  canvas.onpointerdown=e=>{
   if(e.button!==0)return;
   const [u,v]=coords(e),{x,y,w,h}=rect;
   const inside=u>=x&&u<=x+w&&v>=y&&v<=y+h;
   drag=inside?[u-x-w/2,v-y-h/2]:[0,0];
   canvas.setPointerCapture(e.pointerId);canvas.onpointermove(e)
  };
  canvas.onpointermove=e=>{
   if(!drag)return;
   const [u,v]=coords(e);cx=u-drag[0];cy=v-drag[1];update()
  };
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{drag=null};
  size.oninput=angle.oninput=base.onchange=update;
  flip.onclick=()=>{mirror=!mirror;flip.setAttribute('aria-pressed',String(mirror));update()};
  action('outsideCenter',()=>{cx=W/2;cy=H/2;update()});
  action('outsideCancel',hide);
  function placeOnShelf(cut){
   if(!allowed()||S.base!==card)return;
   const {w,h,x,y}=rect,tex=surface(w,h),g=tex.getContext('2d');
   g.imageSmoothingQuality='high';draw(g,0,0);
   const src=tex.toDataURL('image/png');
   // Placement is independent of the print, including a second import at another position.
   const existing=Array.from(S.externals.values()).find(r=>r.src===src);
   const record=existing||{id:makeid(),title,src,w,h,x:Math.floor((W-w)/2),y:Math.floor((H-h)/2)};
   const mask=fragment(record,tex);
   if(!mask){byId('outsideHelp').textContent='그림이 비어 있어요. 크기를 키우거나 다른 그림을 골라 주세요.';return}
   const l={id:makeid(),part:record.id,name:title,external:record.id,fragment:mask,
    x:x-record.x,y:y-record.y,gap:0,resin:0,hidden:false};
   if(!existing)register(record,tex);
   hide();
   edit(()=>{
    S.externals.set(record.id,record);S.tray.unshift(l);trayPick=l.id;
    S.hover=null;S.focusUntil=0
   });
   newInTray();
   if(cut){
    if(main.classList.contains('largeRack'))byId('enlargeRack').click();
    openSolo(l);chooseTool('free')
   }else sound('cut');
   toast(cut?'외부 조각을 오린 뒤 남길 부분을 선택하세요.':'선반에 추가했어요. 카드에 끌어 놓거나 눌러서 편집하세요.',2600)
  }
  action('outsideAdd',()=>placeOnShelf(false));action('outsideCut',()=>placeOnShelf(true));
  modal.addEventListener('close',()=>root.remove(),{once:true});
  update()
 }
 return {image,register,prepare,snapshot,prune,listen,load}
})();
English.add({
 '외부 조각 불러오기':'Import piece','외부 조각':'Imported piece',
 '외부 조각 배치 미리보기':'Preview imported piece','외부 조각 크기':'Imported piece size','외부 조각 회전':'Imported piece rotation',
 '크기':'Size','좌우 반전':'Flip','가운데로':'Center','카드 위에서 보기':'Preview on card',
 '선반에 추가':'Add to shelf','바로 오리기':'Cut now',
 '미리보기에서 그림을 끌어 위치를 정하세요. 선반에 넣은 뒤에도 오리거나 옮길 수 있어요.':'Drag the image to position it. You can cut or move it later from the shelf.',
 '카드에 올린 외부 조각은 제작 도면에 별도 원본으로 표시돼요.':'Once placed, imported pieces appear on separate source sheets in the cutting plan.',
 '그림이 비어 있어요. 크기를 키우거나 다른 그림을 골라 주세요.':'No visible pixels. Increase the size or choose a different image.',
 '진행 중인 재단을 마친 뒤 외부 그림을 추가해 주세요.':'Finish the current cut before adding a new image.',
 '외부 조각을 오린 뒤 남길 부분을 선택하세요.':'Cut the imported piece, then choose the part to keep.',
 '선반에 추가했어요. 카드에 끌어 놓거나 눌러서 편집하세요.':'Added to the shelf. Drag it onto your card or click to edit.'
});
