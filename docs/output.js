'use strict';
const Output=(()=>{
 English.add({
  '제작 도면':'Cutting plan',
  '카드별 재단 · 레이어 순서':'Card map · layer order',
  'GIF 저장':'Save GIF',
  'GIF 프레임 수':'GIF frames',
  '프레임이 많을수록 회전이 부드러워지고 저장 시간이 길어져요.':'More frames give a smoother turn and take longer to export.',
  '이 시점부터 360° 회전하는 GIF 저장':'Save a 360° GIF starting from this view',
  'GIF 만드는 중':'Creating GIF',
  'GIF 저장을 취소했어요.':'GIF export canceled.',
  'GIF를 만들지 못했어요. 다시 시도해 주세요.':'Could not create the GIF. Please try again.',
  'GLB는 종이와 검은 테이프를 하나로 저장해요. 액자와 홀더는 PNG와 GIF에만 담겨요.':'GLB combines the paper and black tape in one model. Frames and holders appear in PNG and GIF only.'
 },[
  [/^한 바퀴 ([\d.]+)초$/,(_,s)=>s+' s per turn'],
  [/^(\d+)장 · ([\d.]+) fps$/,(_,n,fps)=>n+' frames · '+fps+' fps']
 ]);
 function loadButton(){
  const before=byId('importBtn'),file=byId('projectIn');
  before.insertAdjacentHTML('afterend','<button class="importbtn" id="openProject">'+icon('gallery')+'작업 파일 열기 <small>.SB</small></button>');
  file.onchange=()=>{const f=file.files?.[0];file.value='';if(f)ProjectFile.open(f)};
  action('openProject',()=>file.click())
 }
 function downloadFile(blob,name){
  const a=document.createElement('a'),url=URL.createObjectURL(blob);
  a.href=url;a.download=name;document.body.appendChild(a);
  a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
 }
 function bind(title,exhibit,evaluation){
  const settings=title.parentElement;
  const fps=n=>(n/Turntable.seconds).toFixed(1);
  const choices=Turntable.frames.map(n=>'<option value="'+n+'">'+n+'장 · '+fps(n)+' fps</option>').join('');
  settings.querySelector('.dialogActions').insertAdjacentHTML('beforebegin',
   '<div class="gifOptions"><div><label class="finishCaption" for="gifFrames">GIF 프레임 수</label>'+
   '<small id="gifDuration">한 바퀴 '+Turntable.seconds+'초</small></div>'+
   '<select id="gifFrames" aria-describedby="gifDuration" title="프레임이 많을수록 회전이 부드러워지고 저장 시간이 길어져요.">'+choices+'</select></div>');
  const frames=byId('gifFrames');
  frames.value=String(Turntable.frameCount(get('gifFrames',96)));
  frames.onchange=()=>put('gifFrames',Turntable.frameCount(Number(frames.value)));
  byId('savePic').insertAdjacentHTML('afterend','<button class="secondary" id="saveGif" title="이 시점부터 360° 회전하는 GIF 저장">'+icon('turn')+'GIF 저장</button>');
  settings.querySelector('.exhibitSaveHint').insertAdjacentHTML('afterend',
   '<div id="gifProgress" hidden><progress id="gifMeter" value="0" max="100" aria-label="GIF 만드는 중"></progress><span id="gifPercent">0%</span><button id="cancelGif">취소</button></div>'+
   '<div class="formats"><button id="saveModel">'+icon('cube')+'<span>3D 모델 저장<small>GLB · Blender</small></span></button>'+
   '<button id="saveSource">'+icon('layers')+'<span>작업 파일 저장<small>.SB · 이어 만들기</small></span></button></div>');
  byId('collect').insertAdjacentHTML('afterend','<div id="exportInfo" role="status">GLB는 종이와 검은 테이프를 하나로 저장해요. 액자와 홀더는 PNG와 GIF에만 담겨요.</div>');
  const info=byId('exportInfo'),viewer=byId('content').querySelector('.finishViewer');
  const progress=byId('gifProgress'),meter=byId('gifMeter'),pct=byId('gifPercent');
  const label=()=>title.value.trim()||current.title;
  const filename=()=>label().replace(/[\\/?%*:|"<>]/g,'_');
  let busy=false;
  function lock(flag){
   busy=flag;
   for(const id of ['saveSource','saveModel','savePic','saveGif','gifFrames','collect','openPlan'])byId(id).disabled=flag;
   if(evaluation?.stats.count)byId('includeGrade').disabled=flag;
   if(byId('editAgain'))byId('editAgain').disabled=flag
  }
  settings.querySelector('.formats').insertAdjacentHTML('afterend',
   '<button id="openPlan" aria-label="제작 도면">'+icon('cards')+'<span>제작 도면<small>카드별 재단 · 레이어 순서</small></span><b>›</b></button>');
  action('openPlan',()=>{if(!busy)PlanUI.open(label(),downloadFile)});
  action('saveGif',async()=>{
   if(busy)return;
   const name=filename(),abort=new AbortController(),count=Turntable.frameCount(Number(frames.value));
   const cancel=()=>abort.abort();
   const onClose=()=>{if(!modal.open||!info.isConnected)cancel()};
   lock(true);viewer.inert=true;title.disabled=true;
   settings.querySelector('.exhibitOptions').inert=true;
   progress.hidden=false;meter.value=0;pct.textContent='0%';
   info.textContent='GIF 만드는 중';
   action('cancelGif',cancel);
   modal.addEventListener('close',onClose);
   try{
    const blob=await Turntable.build(exhibit,f=>{
     onClose();
     if(abort.signal.aborted)return;
     meter.value=Math.round(clamp(f,0,1)*100);pct.textContent=meter.value+'%'
    },abort.signal,count,evaluation?.print());
    if(!info.isConnected||!modal.open)return;
    if(abort.signal.aborted){info.textContent='GIF 저장을 취소했어요.';return}
    downloadFile(blob,name+'.gif');
    info.textContent='GIF · 360° · '+fps(count)+' fps · '+(blob.size/1048576).toFixed(1)+' MB'
   }catch(err){
    if(!info.isConnected||!modal.open)return;
    if(abort.signal.aborted||err.name==='AbortError')info.textContent='GIF 저장을 취소했어요.';
    else{
     console.warn('GIF export',err);
     info.textContent='GIF를 만들지 못했어요. 다시 시도해 주세요.'
    }
   }finally{
    modal.removeEventListener('close',onClose);
    if(info.isConnected){
     viewer.inert=false;settings.querySelector('.exhibitOptions').inert=false;
     title.disabled=false;progress.hidden=true;lock(false)
    }
   }
  });
  action('saveSource',async()=>{
   if(busy)return;
   lock(true);
   try{
    info.textContent='작업대와 선반을 저장하는 중이에요.';
    const success=await ProjectFile.save(label());
    info.textContent=success?'도안 선택에서 작업 파일 열기를 누르면 다시 편집할 수 있어요.':'작업 파일을 만들지 못했어요. 그림과 파일 크기를 확인해 주세요.'
   }finally{if(info.isConnected)lock(false)}
  });
  action('saveModel',async()=>{
   if(busy)return;
   lock(true);
   const name=filename();
   try{
    info.textContent='모델을 준비하고 있어요.';
    const blob=await GLB.build(S,(f,part)=>{
     if(!info.isConnected||!modal.open)throw new Error('closed');
     info.textContent='3D 모델 만드는 중 · '+Math.round(f*100)+'%  '+(part||'')
    });
    if(!info.isConnected||!modal.open)return;
    downloadFile(blob,name+'.glb');
    info.textContent='GLB · '+(blob.size/1048576).toFixed(1)+' MB  ·  Blender의 파일 → 가져오기 → glTF 2.0에서 여세요.'
   }catch(err){
    if(modal.open&&info.isConnected){
     console.warn('GLB export',err);
     info.textContent='모델을 만들지 못했어요. 큰 조각을 일부 숨긴 다음 다시 시도해 주세요.'
    }
   }finally{if(info.isConnected)lock(false)}
  })
 }
 return {loadButton,bind}
})();
