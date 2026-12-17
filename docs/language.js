'use strict';
// Only translate UI strings. Never rewrite layer data, saved titles or input values.
const English=(()=>{
 const words=new Map(),formats=[],translated=new WeakMap(),attrs=['title','aria-label','aria-description','aria-valuetext','placeholder','alt'];
 const key='shadowbox-sim.language',exclude='script,style,textarea,[contenteditable],.archive .deck span,[data-no-i18n]';
 let enabled=false,observer,hasTranslated=false;
 function add(entries,patterns=[]){
  for(const [k,v] of Object.entries(entries))words.set(k,v);
  formats.push(...patterns)
 }
 function text(value){
  if(typeof value!=='string'||!/[가-힣]/.test(value))return value;
  const src=value.trim(),simple=words.get(src);
  if(simple!==undefined)return value.replace(src,()=>simple);
  for(const [pattern,to] of formats){
   if(pattern.test(src))return value.replace(src,()=>src.replace(pattern,to))
  }
  return value
 }
 function ui(s){return enabled?text(s):s}
 function apply(el,attr){
  const raw=attr?el.getAttribute(attr):el.data;
  if(raw==null||(!enabled&&!translated.has(el)))return;
  const record=translated.get(el),last=record?.get(attr);
  if(enabled&&last?.out===raw)return;
  const source=last?.out===raw?last.source:raw;
  const out=ui(source);
  if(out!==source){
   const entries=record||new Map();
   entries.set(attr,{source,out});translated.set(el,entries)
  }else record?.delete(attr);
  if(out!==raw){
   if(attr)el.setAttribute(attr,out);
   else el.data=out
  }
 }
 function visit(node){
  if(node.nodeType===3){apply(node,null);return}
  if(node.nodeType!==1||node.matches(exclude))return;
  if(node.hasAttributes())for(const name of attrs)if(node.hasAttribute(name))apply(node,name);
  for(let c=node.firstChild;c;c=c.nextSibling)visit(c)
 }
 function set(en,remember=true){
  enabled=en;observer.disconnect();
  if(remember)try{localStorage.setItem(key,en?'en':'ko')}catch{}
  const root=document.documentElement;
  root.lang=en?'en':'ko';
  for(const btn of document.querySelectorAll('[data-language]'))btn.setAttribute('aria-pressed',String(btn.dataset.language===root.lang));
  visit(root);
  // A lesson or tool may temporarily detach its controls while switching views.
  if(en)hasTranslated=true;
  if(hasTranslated)observer.observe(root,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:attrs});
  if(typeof Tutorial!=='undefined')Tutorial.sync()
 }
 function start(){
  if(typeof MutationObserver==='undefined'||!document.documentElement)return;
  observer=new MutationObserver(changes=>{
   const seen=new Set();
   for(const rec of changes){
    const el=rec.target.nodeType===3?rec.target.parentElement:rec.target;
    if(!el?.isConnected||el.closest(exclude))continue;
    if(rec.type==='attributes')apply(el,rec.attributeName);
    else if(rec.type==='characterData')visit(rec.target);
    else for(const item of rec.addedNodes)if(item.isConnected&&!seen.has(item)){seen.add(item);visit(item)}
   }
  });
  let en=false;
  try{en=localStorage.getItem(key)==='en'}catch{}
  for(const btn of document.querySelectorAll('[data-language]'))btn.onclick=()=>set(btn.dataset.language==='en');
  set(en,false)
 }
 return {add,text,ui,start}
})();
English.add({
 '튜토리얼':'Tutorial',
 '튜토리얼 선택':'Choose a Tutorial',
 '도구별 사용법과 단축키':'Tools & Shortcuts',
 '단계별로 따라 해 보세요. 진행 중인 작업은 도안별로 저장돼요.':'Follow along at your own pace. Each design keeps its own progress.',
 '연습 이어하기':'Resume',
 '작업대로 돌아가기':'Back to Studio',
 '기초 연습':'Basics',
 '입체 조립':'Assembly'
});
