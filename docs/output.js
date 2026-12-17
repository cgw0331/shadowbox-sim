'use strict';
const Output=(()=>{
 function loadButton(){
  const before=byId('importBtn'),file=byId('projectIn');
  before.insertAdjacentHTML('afterend','<button class="importbtn" id="openProject">'+icon('gallery')+'작업 파일 열기 <small>.SB</small></button>');
  file.onchange=()=>{const f=file.files?.[0];file.value='';if(f)ProjectFile.open(f)};
  action('openProject',()=>file.click())
 }
 function bind(title){
  title.insertAdjacentHTML('afterend','<div class="formats"><button id="saveModel">'+icon('cube')+'<span>3D 모델 저장<small>GLB · Blender</small></span></button>'+
   '<button id="saveSource">'+icon('layers')+'<span>작업 파일 저장<small>.SB · 이어 만들기</small></span></button></div>'+
   '<div id="exportInfo" role="status">보이는 종이와 검은 테이프를 3D 모델 하나로 저장해요. 액자는 PNG에만 적용돼요.</div>');
  const info=byId('exportInfo');
  const label=()=>title.value.trim()||current.title;
  let busy=false;
  function lock(flag){
   busy=flag;
   for(const id of ['saveSource','saveModel','savePic','collect'])byId(id).disabled=flag
  }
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
   const name=label().replace(/[\\/?%*:|"<>]/g,'_');
   try{
    info.textContent='모델을 준비하고 있어요.';
    const blob=await GLB.build(S,(f,part)=>{
     if(!info.isConnected||!modal.open)throw new Error('closed');
     info.textContent='3D 모델 만드는 중 · '+Math.round(f*100)+'%  '+(part||'')
    });
    if(!info.isConnected||!modal.open)return;
    const a=document.createElement('a'),url=URL.createObjectURL(blob);
    a.href=url;a.download=name+'.glb';document.body.appendChild(a);
    a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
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
