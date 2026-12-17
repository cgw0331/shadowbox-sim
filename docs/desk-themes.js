'use strict';
// This preference lives outside the project, undo history and export canvas.
(()=>{
 const themes={mat:'초록 커팅 매트',wood:'호두나무 테이블',space:'우주',sea:'바다'};
 const title='작업대 배경',key='deskTheme',localKey='shadowbox-sim.2:'+key;
 const note='작업대에만 적용돼요. 내보낸 작품에는 배경이 들어가지 않아요.';
 English.add({
  [title]:'Desk Background',
  [themes.mat]:'Green Cutting Mat',[themes.wood]:'Walnut Table',
  [themes.space]:'Space',[themes.sea]:'Ocean',
  [note]:'This background only appears on your desk. It stays out of exports.',
  '배경 설정을 저장할 수 없어 이번 창에서만 적용돼요.':'Couldn’t save your preference. The background applies to this tab only.'
 });
 function read(){
  try{return typeof get==='function'?get(key,'mat'):JSON.parse(localStorage.getItem(localKey))}
  catch{return 'mat'}
 }
 function save(value){
  try{
   if(typeof put==='function')return put(key,value);
   localStorage.setItem(localKey,JSON.stringify(value));
   return true
  }catch{return false}
 }
 const button=document.createElement('button');
 button.id='deskBackground';
 button.type='button';
 button.setAttribute('aria-haspopup','dialog');
 button.innerHTML='<span class="deskSample" aria-hidden="true"></span><span>'+title+'</span>'+icon('up');
 byId('credits').prepend(button);
 function apply(value){
  const theme=Object.keys(themes).includes(value)?value:'mat';
  main.dataset.deskTheme=button.dataset.deskTheme=theme;
  button.setAttribute('aria-description',themes[theme])
 }
 apply(read());
 // Space normally pans the canvas. Let it activate this button when focused.
 button.onkeydown=e=>{if(e.key===' '||e.key==='Enter')e.stopPropagation()};
 button.onclick=()=>{
  const choices=Object.entries(themes).map(([value,name])=>
   '<button type="button" data-desk-theme="'+value+'" aria-pressed="'+(main.dataset.deskTheme===value)+'">'+
   '<span class="deskSample" aria-hidden="true"></span>'+name+icon('check')+'</button>'
  ).join('');
  show(title,'<div id="deskOptions">'+choices+'</div><p>'+note+'</p>');
  const options=byId('deskOptions');
  for(const option of options.children)option.onclick=()=>{
   apply(option.dataset.deskTheme);
   hide();
   if(!save(main.dataset.deskTheme))toast('배경 설정을 저장할 수 없어 이번 창에서만 적용돼요.')
  };
  options.querySelector('[aria-pressed="true"]').focus({preventScroll:true})
 }
})();
