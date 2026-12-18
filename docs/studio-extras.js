'use strict';
const StudioExtras=(()=>{
 const key='localGpu';
 function refresh(){
  const on=LocalGPU.enabled(),btn=byId('localGPU');
  btn.setAttribute('aria-pressed',String(on));
  btn.title=on?'GPU 가속 끄기':LocalGPU.available()?'GPU 가속 켜기':'GPU 가속 · 로컬 전용';
  btn.setAttribute('aria-label',btn.title);
  if(S.ready){S.bendFrame=null;S.request()}
 }
 function failed(){
  put(key,false);refresh();
  toast(LocalGPU.reason()==='software'?'소프트웨어 렌더러가 감지되어 기본 모드를 사용해요.':'GPU 가속을 사용할 수 없어 기본 모드로 돌아왔어요. 브라우저의 하드웨어 가속 설정을 확인하세요.',4300)
 }
 function init(){
  const zip=byId('offlineZip');
  if(globalThis.location?.protocol==='file:')zip.hidden=true;
  window.addEventListener('shadowbox-gpu',failed);
  action('localGPU',()=>{
   if(!LocalGPU.available()){
    show('GPU 가속은 로컬에서만 가능해요','<div class="gpuNote"><p>웹에서는 기본 렌더링을 사용해요. ZIP을 내려받아 압축을 푼 뒤 ShadowBoxSim.html을 열어 주세요.</p>'+
     '<p>로컬판에서는 카드를 옆으로 돌릴 때도 GPU로 입체 굴곡을 그릴 수 있어요. WebGL 2를 지원하는 브라우저와 그래픽 장치가 필요해요.</p>'+
     '<p>작업을 옮기려면 완성하기에서 .SB 파일을 먼저 저장하세요.</p>'+
     '<a class="zipBtn" href="ShadowBoxSim.zip?v=1.9.12" download="ShadowBoxSim.zip">'+icon('download')+'로컬 ZIP 다운로드</a></div>');
    return
   }
   if(gesture||loading)return;
   const on=!LocalGPU.enabled();
   if(!LocalGPU.set(on)){failed();return}
   put(key,on);refresh();sound();
   if(on&&S.ready)Reverse.prewarm();
   toast(on?'로컬 GPU 가속을 켰어요. 카드를 옆으로 돌려 보세요.':'GPU 가속을 끄고 기본 모드로 돌아왔어요.',2250)
  });
  if(LocalGPU.available()&&get(key,false)&&!LocalGPU.set(true))failed();
  else refresh()
 }
 return {init}
})();
English.add({
 'GPU 가속':'GPU Acceleration','GPU 가속 끄기':'Turn Off GPU Acceleration','GPU 가속 켜기':'Turn On GPU Acceleration',
 'GPU 가속 · 로컬 전용':'GPU Acceleration · Local Only','로컬 ZIP':'Offline ZIP','오프라인판 ZIP 다운로드':'Download the Offline ZIP',
 '로컬 ZIP 다운로드':'Download Offline ZIP','GPU 가속은 로컬에서만 가능해요':'GPU Acceleration Is Local Only',
 '웹에서는 기본 렌더링을 사용해요. ZIP을 내려받아 압축을 푼 뒤 ShadowBoxSim.html을 열어 주세요.':'The web edition uses the standard renderer. Download and extract the ZIP, then open ShadowBoxSim.html.',
 '로컬판에서는 카드를 옆으로 돌릴 때도 GPU로 입체 굴곡을 그릴 수 있어요. WebGL 2를 지원하는 브라우저와 그래픽 장치가 필요해요.':'The local edition can use the GPU to draw curved paper even when viewed edge-on. This requires a WebGL 2 capable browser and graphics device.',
 '작업을 옮기려면 완성하기에서 .SB 파일을 먼저 저장하세요.':'To take your work with you, first save an .SB project from Finish.',
 '소프트웨어 렌더러가 감지되어 기본 모드를 사용해요.':'A software renderer was detected. Using standard rendering.',
 'GPU 가속을 사용할 수 없어 기본 모드로 돌아왔어요. 브라우저의 하드웨어 가속 설정을 확인하세요.':'GPU acceleration unavailable. Using standard rendering. Check hardware acceleration in your browser.',
 '로컬 GPU 가속을 켰어요. 카드를 옆으로 돌려 보세요.':'Local GPU acceleration on. Try turning the card sideways.',
 'GPU 가속을 끄고 기본 모드로 돌아왔어요.':'GPU acceleration off. Using standard rendering.'
});
