'use strict';
// Roll is a camera setting. It never rotates source coordinates, changes the
// cut plan, or adds an edit to the undo history.
const ViewRoll=(()=>{
 const button=byId('viewAngle'),panel=byId('rollPanel'),range=byId('rollRange');
 function sync(){
  const value=Math.round((S.roll||0)*180/Math.PI);
  const label=value+'°';
  const text=button.querySelector('span');
  if(text.textContent!==label)text.textContent=label;
  button.classList.toggle('active',!!S.roll||!panel.hidden);
  range.value=value;range.setAttribute('aria-valuetext',label);
  range.style.setProperty('--val',(value+180)/3.6+'%')
 }
 function hide(){
  panel.hidden=true;button.setAttribute('aria-expanded','false');sync()
 }
 function set(radians){
  if(!Number.isFinite(radians))return;
  const v=Math.atan2(Math.sin(radians),Math.cos(radians));
  S.roll=Math.abs(v)<1e-8?0:v;
  sync();S.request()
 }
 function manual(value){
  if(gesture||!S.ready)return;
  Reverse.settle();S.auto=false;S.orbit=false;clearHover();
  set(value*Math.PI/180);refreshView();renderContext()
 }
 button.onclick=()=>{
  if(gesture||!S.ready)return;
  if(!panel.hidden){hide();return}
  panel.hidden=false;button.setAttribute('aria-expanded','true');
  sync();range.focus({preventScroll:true})
 };
 byId('rollReset').onclick=()=>resetRotation();
 byId('rollLeft').onclick=()=>manual(+range.value-90);
 byId('rollRight').onclick=()=>manual(+range.value+90);
 range.oninput=()=>manual(+range.value);
 panel.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();hide();button.focus()}
  if(e.key.toLowerCase()!=='r')e.stopPropagation()
 };
 document.addEventListener('pointerdown',e=>{
  if(!panel.hidden&&!panel.contains(e.target)&&!button.contains(e.target))hide()
 },true);
 return {sync,hide,set}
})();
