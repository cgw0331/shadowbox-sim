'use strict';
// Only the active track has a media source. Keep one player across designs,
// lessons and automatic song changes, so the first gesture unlocks it once.
const GameMusic=(()=>{
 const tracks=[
  ['01_paper_layers_s11.mp3','Paper Layers'],
  ['02_glass_dust_s11.mp3','Glass Dust'],
  ['03_lofi_workbench_s11.mp3','Lo-Fi Workbench'],
  ['04_deep_frame_s11.mp3','Deep Frame'],
  ['05_holo_foil_s11.mp3','Holo Foil'],
  ['01_paper_layers_s42.mp3','Paper Layers II'],
  ['02_glass_dust_s42.mp3','Glass Dust II'],
  ['03_lofi_workbench_s42.mp3','Lo-Fi Workbench II'],
  ['04_deep_frame_s42.mp3','Deep Frame II']
 ];
 const files=Object.freeze(tracks.map(t=>t[0]));
 const count=files.length,failed=new Set();
 let media,panel,button,settings,index,src=-1,attempt=0;
 let unlocked=false,status='idle',seeking=false;
 const effects=()=>settings?.fx!==false;
 const save=()=>put('soundtrack',settings);
 const wanted=()=>unlocked&&settings.on&&!muted&&!document.hidden;
 const time=v=>Math.floor(v/60)+':'+String(Math.floor(v%60)).padStart(2,'0');
 function meter(el){el.style.setProperty('--val',100*el.value/el.max+'%')}
 function progress(){
  if(panel.hidden||seeking)return;
  const duration=Number.isFinite(media.duration)&&src===index?media.duration:0;
  const seek=byId('musicSeek'),position=duration?Math.min(media.currentTime,duration):0;
  seek.disabled=!duration;seek.max=duration?Math.ceil(duration):1;
  seek.value=Math.floor(position);meter(seek);
  byId('musicTime').textContent=time(position);
  byId('musicDuration').textContent=duration?time(duration):'–:––'
 }
 function paint(){
  const active=wanted()&&(status==='playing'||status==='loading');
  const play=byId('musicPlay'),all=byId('muteAll');
  const title=active?'음악 일시정지':'음악 재생';
  play.title=title;play.setAttribute('aria-label',title);
  play.innerHTML=icon(active?'pause':'play');
  byId('musicIndex').textContent=String(index+1).padStart(2,'0')+' / '+String(count).padStart(2,'0');
  byId('musicTrack').value=index;
  byId('musicRepeat').setAttribute('aria-pressed',String(settings.repeat));
  byId('fxToggle').setAttribute('aria-checked',String(effects()));
  all.setAttribute('aria-pressed',String(muted));
  all.innerHTML=icon(muted?'mute':'sound')+(muted?'음소거 해제':'전체 음소거');
  button.classList.toggle('silent',muted);
  button.classList.toggle('listening',active&&settings.volume>0);
  panel.classList.toggle('playing',active);
  const info=byId('musicStatus');
  info.textContent=muted?'전체 음소거 중':status==='error'?'음악 파일을 확인해 주세요':
    status==='blocked'?'재생 버튼을 눌러 주세요':!settings.on?'일시정지':
    !unlocked?'작업을 시작하면 재생돼요':status==='loading'?'불러오는 중…':
    status==='playing'?(settings.repeat?'한 곡 반복 중':'순서대로 재생 중'):'일시정지';
  progress()
 }
 function silence(){
  attempt++;status='paused';media.pause();paint()
 }
 function unavailable(){
  if(!wanted()||src!==index||failed.has(index))return;
  failed.add(index);
  // A direct, lightweight ZIP contains Paper Layers alone. Fall back to it
  // when a local copy has missing files. Never spin on a failing playlist.
  if(failed.size===count||location.protocol==='file:'&&failed.has(0)){
   attempt++;status='error';unlocked=false;paint();
   toast('배경음악을 불러오지 못했어요. 소리 설정에서 다시 재생해 보세요.',4000);return
  }
  if(location.protocol==='file:'){
   if(failed.size===1)toast('이 폴더에는 선택한 곡이 없어서 첫 곡을 재생해요.',3100);
   choose(0)
  }else choose(index+1)
 }
 function start(){
  if(!wanted()){paint();return}
  const token=++attempt;
  if(src!==index||media.error){
   src=index;media.src=files[index];seeking=false
  }
  status='loading';paint();
  function blocked(err){
   if(token!==attempt)return;
   if(err?.name==='NotAllowedError'||err?.name==='AbortError'){
    unlocked=false;status='blocked';paint()
   }else unavailable()
  }
  try{
   media.play()?.catch(blocked)
  }catch(e){blocked(e)}
 }
 function choose(n){
  index=(n+count)%count;
  while(failed.size<count&&failed.has(index))index=(index+1)%count;
  settings.track=index;save();start()
 }
 function enable(){
  if(muted){muted=false;put('muted',false)}
  if(status==='error')failed.clear();
  unlocked=true;settings.on=true
 }
 function select(n){
  enable();failed.delete((n+count)%count);choose(n)
 }
 function toggleMute(){
  muted=!muted;put('muted',muted);
  if(muted)silence();
  else{
   unlocked=true;
   if(status==='error'||failed.size===count)failed.clear();
   start();sound()
  }
 }
 function position(){
  const b=button.getBoundingClientRect(),w=panel.offsetWidth;
  const x=Math.max(8,Math.min(innerWidth-w-8,b.left+b.width/2-w/2));
  const y=Math.min(innerHeight-72,b.bottom+12);
  panel.style.left=x+'px';panel.style.top=y+'px';
  panel.style.maxHeight=Math.max(64,innerHeight-y-10)+'px'
 }
 function close(focus=false){
  panel.hidden=true;button.setAttribute('aria-expanded','false');
  if(focus)button.focus({preventScroll:true})
 }
 function init(){
  button=byId('sound');panel=byId('musicPanel');
  const pref=get('soundtrack',{})||{};
  index=Number.isInteger(pref.track)&&pref.track>=0&&pref.track<count?pref.track:0;
  settings={on:pref.on!==false,fx:pref.fx!==false,repeat:pref.repeat===true,track:index,
    volume:Number.isFinite(pref.volume)?clamp(Math.round(pref.volume),0,100):24};
  media=new Audio();media.preload='none';
  const track=byId('musicTrack'),volume=byId('musicVolume'),seek=byId('musicSeek');
  tracks.forEach(([,name],i)=>track.add(new Option(name,i)));
  track.onchange=()=>select(+track.value);
  volume.value=settings.volume;
  function gain(){
   settings.volume=+volume.value;media.volume=settings.volume/100;
   media.muted=!settings.volume;meter(volume);byId('musicPercent').textContent=volume.value+'%';
   button.classList.toggle('listening',wanted()&&settings.volume>0)
  }
  gain();volume.oninput=gain;volume.onchange=save;
  seek.oninput=()=>{seeking=true;meter(seek);byId('musicTime').textContent=time(+seek.value)};
  seek.onchange=()=>{
   seeking=false;
   if(Number.isFinite(media.duration))media.currentTime=Math.min(+seek.value,media.duration);
   progress()
  };
  seek.onpointercancel=()=>{seeking=false;progress()};
  media.ontimeupdate=media.ondurationchange=progress;
  media.onplaying=()=>{
   if(!wanted()){silence();return}
   failed.delete(index);status='playing';paint()
  };
  media.onpause=()=>{
   if(status==='playing'&&media.paused&&!media.ended){status='paused';paint()}
  };
  media.onended=()=>{
   if(!wanted())return;
   if(settings.repeat){media.currentTime=0;start()}else choose(index+1)
  };
  media.onerror=()=>{if(media.error)unavailable()};
  byId('musicPlay').onclick=()=>{
   if(wanted()&&['playing','loading'].includes(status)){settings.on=false;silence()}
   else{enable();start()}
   save()
  };
  byId('musicPrev').onclick=()=>select(index-1);
  byId('musicNext').onclick=()=>select(index+1);
  byId('musicRepeat').onclick=()=>{settings.repeat=!settings.repeat;save();paint()};
  byId('muteAll').onclick=toggleMute;
  byId('fxToggle').onclick=()=>{settings.fx=!settings.fx;save();paint();if(settings.fx)sound()};
  button.onclick=()=>{
   if(!panel.hidden){close();return}
   panel.hidden=false;button.setAttribute('aria-expanded','true');position();paint();
   byId('musicPlay').focus({preventScroll:true})
  };
  byId('musicClose').onclick=()=>close(true);
  window.addEventListener('resize',()=>{if(!panel.hidden)position()});
  const inside=el=>button.contains(el)||panel.contains(el);
  document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!inside(e.target))close()},true);
  document.addEventListener('focusin',e=>{if(!panel.hidden&&!inside(e.target))close()});
  document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!panel.hidden){e.preventDefault();e.stopPropagation();close(true)}
  },true);
  for(const el of [panel,button])el.addEventListener('keydown',e=>e.stopPropagation());
  function unlock(e){
   if(!e.isTrusted||unlocked||!settings.on||muted||document.hidden||inside(e.target)||
      e.target.closest?.('#helpSound,#credits,.zipBtn,#language')||status==='error')return;
   if(e.type==='keydown'&&(e.repeat||e.ctrlKey||e.metaKey||e.altKey||['Shift','Escape','Tab'].includes(e.key)))return;
   unlocked=true;start()
  }
  document.addEventListener('click',unlock,true);
  document.addEventListener('pointerup',unlock,true);
  document.addEventListener('keydown',unlock,true);
  document.addEventListener('visibilitychange',()=>{
   if(!unlocked||!settings.on||muted)return;
   if(document.hidden)silence();else start()
  });
  paint()
 }
 return {init,toggleMute,effects,files}
})();
English.add({
 '배경음악 및 소리 설정':'Music and sound settings','배경음악':'Background music','소리 설정 닫기':'Close sound settings',
 '곡 선택':'Choose track','음악 재생':'Play music','음악 일시정지':'Pause music','재생 위치':'Playback position',
 '이전 곡':'Previous track','다음 곡':'Next track','음악 음량':'Music volume','효과음':'Sound effects',
 '한 곡 반복':'Repeat track','한 곡 반복 중':'Repeating track','순서대로 재생 중':'Playing in order',
 '작업을 시작하면 재생돼요':'Starts when you begin working','불러오는 중…':'Loading…','일시정지':'Paused',
 '전체 음소거':'Mute all','전체 음소거 중':'All audio muted','음소거 해제':'Unmute',
 '재생 버튼을 눌러 주세요':'Press play to start','음악 파일을 확인해 주세요':'Check the music files',
 '배경음악을 불러오지 못했어요. 소리 설정에서 다시 재생해 보세요.':'Music could not load. Try playing it again in sound settings.',
 '이 폴더에는 선택한 곡이 없어서 첫 곡을 재생해요.':'This track is missing from the folder. Playing the first track.'
});
