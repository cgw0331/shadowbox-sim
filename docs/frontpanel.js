'use strict';
// The front window has its own camera in print coordinates. It never calls
// Studio.resize, moves the main camera or changes the paper being worked on.
const FrontPanel=(()=>{
 let panel,view,grip,stack,followButton,less,more,readout,fold,enlarge;
 let big=false,collapsed=false,manual=null,drag=null,pan=null,visible=false;
 let paper,scope,stackMode,focus,frame,layout,previous,views=new Map();
 const stops=[1,1.5,2,3,4,6,8,10,12];
 const sheets=st=>(st.solo?Assembly.members(st.solo):Assembly.flatten(st.layers.filter(p=>!p.hidden)))
  .filter(p=>p===st.solo||!p.hidden);
 const isStack=st=>stackMode??(!!st.rearTogether||(!st.rearTarget&&!st.solo));
 const refresh=()=>{previous=null;S.request()};
 function init(){
  if(panel)return;
  panel=byId('monitor');main.appendChild(panel);
  panel.innerHTML=
   '<span class="frontHead">'+
   '<button id="frontGrip" aria-controls="frontPreview" aria-label="앞면 보기" aria-expanded="true">'+icon('grip')+'앞면 보기</button>'+
   '<button id="monitorZoom">'+icon('fit')+'</button><button id="monitorFold">'+icon('down')+'</button></span>'+
   '<canvas id="frontPreview" tabindex="0" aria-label="앞면 미리보기" title="휠로 확대하고 드래그로 이동하세요" width="432" height="500"></canvas>'+
   '<span class="frontZoom"><button id="frontMinus" title="앞면 축소">'+icon('minus')+'</button>'+
   '<output id="frontPercent">100%</output><button id="frontPlus" title="앞면 확대">'+icon('plus')+'</button>'+
   '<button id="frontFit" title="앞면 전체 맞춤">맞춤</button></span>'+
   '<span class="frontModes"><button id="frontFollow" aria-pressed="false">펜 따라가기</button>'+
   '<button id="monitorAll" aria-pressed="false">겹쳐 보기</button></span>';
  grip=byId('frontGrip');view=byId('frontPreview');stack=byId('monitorAll');
  fold=byId('monitorFold');enlarge=byId('monitorZoom');
  less=byId('frontMinus');more=byId('frontPlus');readout=byId('frontPercent');followButton=byId('frontFollow');
  fold.onclick=()=>{collapsed=!collapsed;arrange()};
  enlarge.onclick=()=>{big=!big;collapsed=false;arrange()};
  // A keyboard press or tap toggles the panel, a drag only moves it.
  grip.onclick=e=>{if(!e.detail||!drag?.moved)fold.click();drag=null};
  grip.onpointerdown=e=>{
   if(e.button!==0)return;
   const p=panel.getBoundingClientRect(),r=main.getBoundingClientRect();
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:p.left-r.left,top:p.top-r.top};
   grip.setPointerCapture(e.pointerId)
  };
  grip.onpointermove=e=>{
   if(!drag||e.pointerId!==drag.id||!(e.buttons&1))return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(!drag.moved&&Math.hypot(dx,dy)<4)return;
   drag.moved=true;manual=[drag.left+dx,drag.top+dy];position()
  };
  grip.onpointercancel=()=>{drag=null};
  less.onclick=()=>step(-1);more.onclick=()=>step(1);byId('frontFit').onclick=()=>zoom(1);
  stack.onclick=()=>{stackMode=!isStack(S);layout=null;updateStack();refresh()};
  followButton.onclick=()=>{
   if(!focus)return;
   focus.follow=!focus.follow;
   if(focus.follow&&focus.zoom===1)focus.zoom=3;
   controls();refresh()
  };
  view.onwheel=e=>{
   e.preventDefault();e.stopPropagation();
   if(!focus||!e.deltaY)return;
   const speed=e.deltaMode?Math.sign(e.deltaY)*.22:clamp(e.deltaY*.0025,-.32,.32);
   zoom(focus.zoom*Math.exp(-speed),e)
  };
  view.onpointerdown=e=>{
   if((e.button!==0&&e.button!==1)||!frame)return;
   e.preventDefault();view.setPointerCapture(e.pointerId);
   pan={id:e.pointerId,x:e.clientX,y:e.clientY,u:focus.u,v:focus.v};
   view.classList.add('panning')
  };
  view.onpointermove=e=>{
   if(!pan||e.pointerId!==pan.id||!frame||focus.zoom===1)return;
   const dx=e.clientX-pan.x,dy=e.clientY-pan.y;
   if(Math.abs(dx)+Math.abs(dy)<1)return;
   focus.follow=false;
   focus.u=pan.u-dx*frame.sx/frame.scale;focus.v=pan.v-dy*frame.sy/frame.scale;
   controls();refresh()
  };
  view.onlostpointercapture=view.onpointercancel=view.onpointerup=()=>{pan=null;view.classList.remove('panning')};
  view.ondblclick=e=>zoom(focus?.zoom===1?3:1,e);
  view.onkeydown=e=>{
   if(e.key==='0')zoom(1);
   else if(e.key==='+'||e.key==='=')step(1);
   else if(e.key==='-')step(-1);
   else return;
   e.preventDefault();e.stopPropagation()
  };
  window.addEventListener('resize',()=>{if(visible){position();refresh()}});
  new ResizeObserver(()=>{if(visible&&!collapsed)refresh()}).observe(view);
  arrange()
 }
 function name(button,title){button.title=title;button.setAttribute('aria-label',title)}
 function arrange(){
  panel.classList.toggle('collapsed',collapsed);panel.classList.toggle('bigger',big);
  grip.setAttribute('aria-expanded',String(!collapsed));
  name(fold,collapsed?'앞면 창 펼치기':'앞면 창 접기');
  name(enlarge,big?'앞면 창 줄이기':'앞면 창 크게 보기');
  enlarge.innerHTML=big?icon('minus'):icon('fit');
  if(visible){position();refresh()}
 }
 function position(){
  const w=main.clientWidth,h=main.clientHeight;if(!w||!h)return;
  const narrow=w<=650,tools=byId('tools').getBoundingClientRect(),desk=main.getBoundingClientRect();
  const toolTop=tools.height?tools.top-desk.top:h;
  const regularW=narrow?Math.min(184,w*.46):Math.min(268,Math.max(178,tools.width+34));
  const regularH=narrow?Math.min(265,h*.39):Math.min(421,toolTop-31);
  const width=collapsed?133:big?Math.min(narrow?w*.85:w*.41,500):Math.max(160,regularW);
  const height=collapsed?41:big?Math.min(h-80,narrow?h*.66:h*.79,650):Math.max(202,regularH);
  const x=narrow?8:Math.max(10,tools.right-desk.left-tools.width/2-width/2);
  const y=narrow?53:big||collapsed?16:Math.max(10,(toolTop-height)/2);
  panel.style.width=Math.round(width)+'px';panel.style.height=Math.round(height)+'px';
  panel.style.left=Math.round(clamp(manual?.[0]??x,5,Math.max(5,w-width-5)))+'px';
  panel.style.top=Math.round(clamp(manual?.[1]??y,5,Math.max(5,h-height-8)))+'px'
 }
 function updateStack(){
  stack.hidden=sheets(S).length<2;
  stack.setAttribute('aria-pressed',String(!stack.hidden&&isStack(S)))
 }
 function sync(){
  if(!panel)init();
  if(!S.back){visible=false;pan=drag=null;return}
  if(paper!==S.base){
   paper=S.base;views.clear();focus=frame=null;stackMode=undefined
  }
  const scopeId=String(S.solo?.id||'')+'/'+(S.rearTogether?'group':S.rearTarget||'');
  if(scope!==scopeId){scope=scopeId;stackMode=undefined}
  layout=null;
  if(!visible){visible=true;position()}
  updateStack()
 }
 function controls(){
  if(!focus)return;
  readout.textContent=Math.round(100*focus.zoom)+'%';
  less.disabled=focus.zoom<=1;more.disabled=focus.zoom>=12;
  followButton.setAttribute('aria-pressed',String(focus.follow));
  view.classList.toggle('canPan',focus.zoom>1)
 }
 function step(dir){
  if(!focus)return;
  const z=focus.zoom;
  zoom(dir>0?stops.find(v=>v>z+.003)??12:[...stops].reverse().find(v=>v<z-.003)??1)
 }
 function zoom(value,at){
  if(!focus||!frame)return;
  const z=clamp(value,1,12);
  if(at&&z!==focus.zoom){
   // Keep the exact paper point under the mouse fixed across wheel events.
   const r=view.getBoundingClientRect(),f=(1/focus.zoom-1/z)/frame.fit;
   focus.u+=(at.clientX-r.left-r.width/2)*frame.sx*f;
   focus.v+=(at.clientY-r.top-r.height/2)*frame.sy*f;
   focus.follow=false
  }
  if(z===1)focus.follow=false;
  focus.zoom=z;controls();refresh()
 }
 function preview(st,l){
  if(!panel||collapsed||!st.back||!l)return;
  const visibleLayers=sheets(st),all=isStack(st)&&visibleLayers.length>1;
  if(!layout||layout.id!==l.id||layout.all!==all){
   let layers=[l];
   if(all){
    const list=Depth.order(visibleLayers),{levels}=Depth.layout(list,st);
    layers=list.map((_,i)=>i).sort((a,b)=>levels[a]-levels[b]).map(i=>list[i])
   }
   const extent=all?(st.solo?Assembly.bounds(layers,st):st.cardExtent(layers)):st.sprite(l);
   layout={id:l.id,all,layers,extent};
   const k=all?'stack.'+(st.solo?.id||'base'):'sheet.'+l.id;
   if(!views.has(k))views.set(k,{zoom:1,follow:false});
   focus=views.get(k);controls()
  }
  const {extent:b,layers}=layout,mark=st.brush;
  const pt=mark?.id===l.id&&mark.point;
  const u=pt&&pt[0]+(all?l.x:0),v=pt&&pt[1]+(all?l.y:0);
  const d=Math.min(2,Math.max(1.5,st.dpr||1));
  const cw=view.clientWidth||view.width/d,ch=view.clientHeight||view.height/d;
  const w=Math.round(cw*d),h=Math.round(ch*d);
  if(w!==view.width)view.width=w;
  if(h!==view.height)view.height=h;
  const fit=Math.min((w-32)/b.w,(h-32)/b.h),scale=fit*focus.zoom;
  frame={fit,scale,sx:w/cw,sy:h/ch};
  if(focus.zoom===1||focus.u==null){focus.u=b.x+b.w/2;focus.v=b.y+b.h/2}
  if(focus.follow&&pt){focus.u=u;focus.v=v}
  focus.u=clamp(focus.u,b.x,b.x+b.w);focus.v=clamp(focus.v,b.y,b.y+b.h);
  const x=w/2-focus.u*scale,y=h/2-focus.v*scale;
  // Keep the front stationary during a 3D orbit. A new sprite or marker
  // still updates on each stroke, even before the user releases the pen.
  const stack=all&&layers.some(l=>l.ops?.some(o=>o.mode==='tuck'))?Depth.order(visibleLayers):null;
  const plan=stack&&Depth.layout(stack,st);
  const sprites=layers.map(layer=>plan?.sprites?.[stack.indexOf(layer)]||st.viewSprites?.get(layer.id)||st.sprite(layer));
  const stamp=[w,h,x,y,scale,u,v,mark?.r,all,st.rawPaper,...sprites];
  if(all)for(const layer of layers)stamp.push(layer.x,layer.y,layer.gap);
  if(previous&&stamp.length===previous.length&&stamp.every((v,i)=>v===previous[i]))return;
  previous=stamp;
  const c=view.getContext('2d');c.resetTransform();c.clearRect(0,0,w,h);
  c.setTransform(scale,0,0,scale,x,y);
  const clip=stack&&Tuck.preview(stack,plan.sprites,plan.levels);
  layers.forEach((layer,i)=>{
   const m=sprites[i],ox=m.x+(all?layer.x:0),oy=m.y+(all?layer.y:0);
   // Limit shadows and resampling to the visible crop, even at 1200%.
   const sx=Math.max(0,Math.floor((-x-32)/scale-ox)),sy=Math.max(0,Math.floor((-y-32)/scale-oy));
   const sw=Math.min(m.w,Math.ceil((w-x+32)/scale-ox))-sx,sh=Math.min(m.h,Math.ceil((h-y+32)/scale-oy))-sy;
   if(sw<=0||sh<=0)return;
   const tex=st.rawPaper===layer.id?m.tex:st.shaded(m,layer);
   c.save();clip?.(c,stack.indexOf(layer));c.shadowBlur=all?6:10;c.shadowOffsetY=all?Math.min(8,1+layer.gap*2):6;c.shadowColor='#351d0d80';
   c.drawImage(tex,sx,sy,sw,sh,ox+sx,oy+sy,sw,sh);c.restore()
  });
  if(pt){
   const r=Math.max(6/scale,mark.r);
   c.beginPath();c.arc(u,v,r,0,2*Math.PI);
   c.strokeStyle='#163830';c.lineWidth=5/scale;c.stroke();c.strokeStyle='#fff4c0';c.lineWidth=2.5/scale;c.stroke();
   c.fillStyle='#ffad65';c.beginPath();c.arc(u,v,3/scale,0,2*Math.PI);c.fill()
  }
  c.resetTransform()
 }
 return {init,sync,preview,refresh}
})();
