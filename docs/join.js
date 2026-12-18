'use strict';
toolArt.restore=`<svg viewBox="0 0 56 56" width="56" height="56" fill="none" stroke="#493d36" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
 <path fill="#e6a44f" d="M6 11h33v32H6z" transform="rotate(-9 23 27)"/>
 <path fill="#fff4d1" d="M11 9h36v37H11z"/>
 <path fill="#81c9ae" d="M11 34l11-12 8 9 7-6 10 9v12H11z"/>
 <circle cx="34" cy="18" r="4" fill="#ffbd4f"/>
 <path d="M47 26v20H29V35l7-1 1-8Z" fill="#fff8d7" stroke-dasharray="3 3"/>
 <circle cx="40" cy="39" r="12" fill="#398777"/>
 <path d="M40 33v12m-6-6h12" stroke="#fffbee" stroke-width="3.4"/>
</svg>`;
// Preview in the print plane, including the portion outside an old cut's
// bounding box. The stored shape is changed only once, on pointer-up.
const RepairBrush=(()=>{
 let guide=false;
 const resumeAfterPractice=()=>{const previous=guide;guide=false;return ()=>{guide=previous}};
 const target=hit=>S.solo?Assembly.pick():editingBase()?S.layers[0]:
  !base()&&!cur()?.hidden?cur():hit?.id!=='base'?hit:null;
 const toolbar=()=>'<button id="restoreGuide" class="'+(guide?'active':'')+'" aria-pressed="'+guide+'">'+icon('eye')+'원본 보기</button><button id="tune" title="도구 설정">'+icon('tune')+'</button>';
 function toggle(){if(!gesture){guide=!guide;renderContext();S.request()}}
 function panel(){
  return '<p class="restoreNote">'+(!target()?'레이어나 선반에서 복원할 조각을 골라 주세요.':
   '남아 있는 종이부터 잘린 쪽으로 칠하세요. 원본 그림 안에서 이어진 부분만 돌아와요.')+'</p>'
 }
 function begin(g,x,y,hit){
  const l=target(hit);
  if(!l||!S.ports.has(l.id)){
   gesture=null;toast(hit?.id==='base'?'배경 카드를 다듬으려면 레이어의 자물쇠를 풀어 주세요.':'레이어나 선반에서 복원할 조각을 골라 주세요.');return
  }
  if(Math.abs(Math.cos(S.yaw)*Math.cos(S.pitch))<.045){
   gesture=null;toast('면이 보이게 조금만 돌려 주세요.');return
  }
  if(!S.solo&&selected!==Assembly.owner(l).id){selected=Assembly.owner(l).id;renderLayers();renderProperties();reveal()}
  const source=S.sprite(l);
  Object.assign(g,{type:'brush',l,before:snapState(),op:{mode:'restore',points:[],radius:sizes.restore},source});
  extendBrush(g,x,y)
 }
 function finish(g){
  const {l,op}=g;
  const change=RestorePaper.apply(l,op.points,op.radius);
  S.brush=null;S.request();
  if(!change){toast('남은 가장자리에서 잘린 쪽으로 이어서 그려 주세요.');return}
  l.rev=makeid();S.focusUntil=0;
  commit(g.before);if(!S.solo)reveal();sound()
 }
 function overlay(c,apply){
  if(S.orbit||S.compare||S.turning||S.flipping||S.back)return;
  const g=gesture?.type==='brush'?gesture:null;
  const l=g?.l||target();
  if(!l||!guide&&!g)return;
  c.save();
  if(!apply(l.id)){c.restore();return}
  const m=g?.source||S.sprite(l),src=RestorePaper.stock(l);
  const draw=()=>{if(src)c.drawImage(src.tex,src.x,src.y)};
  if(guide){c.globalAlpha=.3;draw()}
  if(g?.op.points.length){
   const {radius:r,points}=g.op;
   c.beginPath();
   // A stroke may be much longer than its radius between pen samples.
   // Add consistently wound caps and segment quads to a single clip.
   let prev;
   for(const [u,v] of points){
    const x=m.x+u,y=m.y+v;
    c.moveTo(x+r,y);c.arc(x,y,r,0,TAU);
    if(prev){
     const [a,b]=prev,h=Math.hypot(y-b,x-a)||1,dx=r*(y-b)/h,dy=r*(a-x)/h;
     c.moveTo(a+dx,b+dy);c.lineTo(x+dx,y+dy);c.lineTo(x-dx,y-dy);c.lineTo(a-dx,b-dy);c.closePath()
    }
    prev=[x,y]
   }
   c.clip();c.globalAlpha=.86;
   draw();
   c.globalAlpha=.22;c.fillStyle='#6be2bb';c.fill()
  }
  c.restore()
 }
 return {begin,finish,toolbar,toggle,target,panel,overlay,resumeAfterPractice}
})();
English.add({
 '잘린 부분 복원':'Restore cut paper','원본 보기':'Show original',
 '조각의 잘린 가장자리에서 바깥으로 문질러 원본을 되살리세요':'Brush outward from a cut edge to restore the original print',
 '레이어나 선반에서 복원할 조각을 골라 주세요.':'Select a piece from the layers or shelf to restore.',
 '남은 가장자리에서 잘린 쪽으로 이어서 그려 주세요.':'Start on a remaining edge and brush into the missing area.',
 '남아 있는 종이부터 잘린 쪽으로 칠하세요. 원본 그림 안에서 이어진 부분만 돌아와요.':'Brush from the paper into a cut. Only connected areas within the original print will return.',
 '복원할 조각을 선택하고 남은 종이에서 잘린 쪽으로 칠하세요. 원본 보기를 켜면 그림을 맞추기 쉬워요.':'Select a piece and brush from the paper into the cut. Turn on Show original to line up the print.'
});

// A joint restores the upper print, never copies the lower picture. The
// receiver and the extra material live on the tuck itself, so undo, recut
// and .SB files use the same paper and the same contact geometry.
const Interlock=(()=>{
 let automatic=true;
 const reset=(value=true)=>{automatic=value};
 const auto=()=>automatic;
 function control(){
  return '<label class="tabSwitch"><input type="checkbox" id="autoTab" '+(automatic?'checked':'')+'>끼움 날개 자동 복원</label>'
 }
 function bind(){
  const el=byId('autoTab');
  if(el)el.onchange=()=>{automatic=el.checked;renderContext();S.request()}
 }
 function receiver(l,lower,threshold=8){
  const m=S.sprite(l),n=S.sprite(lower),ox=m.x+l.x-n.x-lower.x,oy=m.y+l.y-n.y-lower.y;
  const {a,w,h}=Pieces.mapFor(n.tex);
  return (x,y)=>{
   const u=Math.floor(x+ox),v=Math.floor(y+oy);
   return u>=0&&u<w&&v>=0&&v<h&&a[u+v*w]>=threshold
  }
 }
 // Pick the receiving face using its own current projection. This avoids
 // missing the end of a thin strip when looking obliquely across a spacer.
 function aim(g,x,y,list){
  const l=g.l,m=g.proj.m,id=g.draft.targetId;
  for(const p of list){
   if(id&&p.id!==id||!S.ports.has(p.id))continue;
   const n=S.sprite(p),[u,v]=S.pixel(x,y,p);
   if(Pieces.pick(n.tex,u,v))return [u+n.x+p.x-m.x-l.x,v+n.y+p.y-m.y-l.y]
  }
  return S.pixel(x,y,l)
 }
 // Limit the rounded rectangle to the actual width of the receiving lip.
 // A short gap can be bridged, but columns beside a narrow strip and
 // regions beyond its far edge must not turn into protruding ears.
 function admissible(points,r,has){
  const [[a,b],[u,v]]=points,len=Math.hypot(u-a,v-b)||1,dx=(u-a)/len,dy=(v-b)/len;
  const max=Math.ceil(r+1),limit=new Float32Array(2*max+1).fill(-1);
  for(let i=-max;i<=max;i++){
   for(let t=len+1;t>=0;t--){
    if(has(a+dx*t-dy*i,b+dy*t+dx*i)){limit[i+max]=t+.75;break}
   }
  }
  return (x,y)=>{
   const col=Math.round((y-b)*dx-(x-a)*dy)+max;
   return has(x,y)||(x-a)*dx+(y-b)*dy<=limit[col]
  }
 }
 const subtract=mask=>({mode:'trim',points:[],radius:1,mask});
 const tucks=l=>(l.ops||[]).filter(o=>o.mode==='tuck');
 function without(l,op){
  const copy={...l,id:makeid(),rev:makeid(),ops:(l.ops||[]).slice()};
  if(op?.mask)copy.ops.push(subtract(op.mask));
  return copy
 }
 function remove(l,list){
  const masks=list.filter(o=>o.mask).map(o=>subtract(o.mask));
  if(!masks.length)return;
  // A later free cut can isolate the tab itself. Keep that new piece.
  const test={...l,id:makeid(),ops:[...l.ops,...masks]};
  try{if(Pieces.bounds(S.sprite(test).tex))l.ops.push(...masks)}
  finally{S.sprites.delete(test.id)}
 }
 const shifted=(p,x,y)=>p.map(([u,v])=>[u+x,v+y]);
 function publish(l,work,index,result){
  const old=tucks(work)[index];
  if(old?.refine)result.refine=old.refine;
  if(old?.seam)result.seam=old.seam;
  if(old)work.ops[work.ops.indexOf(old)]=result;else work.ops.push(result);
  // Publish only once contact is verified. Failed edits leave neither
  // a trim operation nor a detached extension in the document.
  for(const k of ['ops','backOps','edgeStrokes','glaze','custom','frame','fragment','rim']){
   if(k in work)l[k]=work[k];else delete l[k]
  }
  l.rev=makeid();return result
 }
 function selection(mask){
  if(!mask||!(mask.w>0&&mask.w<=2048&&mask.h>0&&mask.h<=2048))return null;
  const a=new Uint8Array(mask.w*mask.h);
  Recut.decode(mask.data,a,0,1);return a
 }
 const opacityAt=(m,x,y)=>x>=0&&x<m.w&&y>=0&&y<m.h?m.a[x+y*m.w]:0;
 const opaque=(m,x,y)=>opacityAt(m,x,y)>=96;
 // Receivers are ordered from nearest layer to deepest. Even a narrow
 // contact on the first sheet takes priority over a large backing sheet.
 function areaTarget(l,mask,list,restore=false){
  const a=selection(mask);if(!a||!list?.length)return null;
  const {x,y,w,h}=mask,m=S.sprite(l),old=Pieces.mapFor(m.tex);
  const reach=restore&&RestorePaper.reachable(l,mask,a);
  for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
   if(a[k]<96||(!opaque(old,x+i,y+j)&&!reach?.dist?.[k]))a[k]=0
  }
  for(const p of list){
   if(!p||p.hidden||p.id==='base'||p.id===l.id)continue;
   const n=S.sprite(p),b=Pieces.mapFor(n.tex);
   const ox=x+Math.floor(m.x+l.x-n.x-p.x+.5),oy=y+Math.floor(m.y+l.y-n.y-p.y+.5);
   const x0=Math.max(0,-ox),x1=Math.min(w,b.w-ox),y0=Math.max(0,-oy),y1=Math.min(h,b.h-oy);
   for(let j=y0;j<y1;j++){
    const start=j*w,offset=(j+oy)*b.w+ox;
    for(let i=x0;i<x1;i++)if(a[start+i]&&b.a[offset+i]>=96)return p
   }
  }
  return null
 }
 // Only the outer cut can sprout a tab. A window in the sheet must stay
 // open, even if there is a receiver visible directly through it.
 function exterior({w,h,a}){
  const open=new Uint8Array(w*h),queue=new Int32Array(w*h);
  let end=0;
  function visit(k){
   if(!open[k]&&a[k]<96){open[k]=1;queue[end++]=k}
  }
  for(let i=0;i<w;i++){visit(i);visit((h-1)*w+i)}
  for(let i=0;i<w*h;i+=w){visit(i);visit(i+w-1)}
  for(let i=0;i<end;i++){
   const k=queue[i];
   if(k%w)visit(k-1);
   if(k%w!==w-1)visit(k+1);
   if(k>=w)visit(k-w);
   if(k+w<w*h)visit(k+w)
  }
  return (x,y)=>x<0||y<0||x>=w||y>=h||open[y*w+x]
 }
 function planArea(l,mask,list,restore=false,receiverId=''){
  if(!l||l.id==='base'||!list?.length)return null;
  const choices=list.filter(p=>p&&!p.hidden&&p.id!==l.id&&p.id!=='base'&&(!receiverId||p.id===receiverId));
  if(!choices.length)return null;
  const lower=areaTarget(l,mask,choices,restore);
  if(lower)return {lower,mask,restore,extended:false};
  // Hand-restored outlines (including edits to a saved tab) are exact.
  if(restore)return null;
  const a=selection(mask),src=RestorePaper.stock(l);
  if(!a||!src)return null;
  const m=S.sprite(l),old=Pieces.mapFor(m.tex),ink=Pieces.mapFor(src.tex);
  const ox=Math.round(m.x-src.x),oy=Math.round(m.y-src.y);
  const {x,y,w,h}=mask,gap=12,bite=5,pad=gap+bite;
  const sheets=choices.filter(p=>{
   const n=S.sprite(p),u=n.x+p.x-m.x-l.x-x,v=n.y+p.y-m.y-l.y-y;
   return u<w+pad&&v<h+pad&&u+n.tex.width>-pad&&v+n.tex.height>-pad
  });
  if(!sheets.length)return null;
  const hits=sheets.map(p=>receiver(l,p,96)),outside=exterior(old);
  const directions=[[0,1],[0,-1],[1,0],[-1,0]];
  let best=hits.length,nearest=gap+2;
  const stride=w+2*pad,alpha=new Uint8Array(stride*(h+2*pad));
  let left=stride,right=-1,top=h+2*pad,bottom=-1;
  function mark(i,j,value){
   i+=pad;j+=pad;alpha[i+j*stride]=value;
   left=Math.min(left,i);right=Math.max(right,i);top=Math.min(top,j);bottom=Math.max(bottom,j)
  }
  // Cast short rays only from selected edge pixels. Choose the smallest
  // gap first, then rebuild a thin lip along that seam, stopping at holes
  // and the receiver's far edge. All samples are in upper-local pixels.
  function scan(draw){
   for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
    if(!a[k])continue;
    const u=x+i,v=y+j;
    const prior=opacityAt(old,u,v);
    if(draw&&prior)mark(i,j,a[k]);
    if(a[k]<96||prior<96)continue;
    // Whole-sheet selections can cover several million interior pixels.
    const at=u+v*old.w;
    if(u>0&&v>0&&u+1<old.w&&v+1<old.h&&old.a[at-1]>=96&&old.a[at+1]>=96&&
       old.a[at-old.w]>=96&&old.a[at+old.w]>=96)continue;
    for(const [dx,dy] of directions){
     if(!outside(u+dx,v+dy))continue;
     for(let d=1,contact=0;d<=pad;d++){
      const p=u+d*dx,q=v+d*dy;
      if(!outside(p,q)||!opaque(ink,p+ox,q+oy))break;
      if(!draw){
       if(d>gap+1||d>nearest)break;
       const id=hits.findIndex(has=>has(p+.5,q+.5));
       if(id<0)continue;
       if(d<nearest||id<best){best=id;nearest=d}
       break
      }
      if(!contact&&d>Math.min(gap+1,nearest+2))break;
      if(!hits[best](p+.5,q+.5)){if(contact)break;continue}
      if(!contact){
       contact=d;
       for(let t=1;t<d;t++)mark(i+t*dx,j+t*dy,255)
      }
      mark(i+d*dx,j+d*dy,255);
      if(d-contact+1>=bite)break
     }
    }
   }
  }
  scan(false);
  if(best===hits.length)return null;
  scan(true);
  const rw=right-left+1,rh=bottom-top+1,rx=x+left-pad,ry=y+top-pad;
  if(Math.max(old.w,rx+rw)-Math.min(0,rx)>2048||Math.max(old.h,ry+rh)-Math.min(0,ry)>2048)return null;
  const out=new Uint8Array(rw*rh);
  for(let j=0;j<rh;j++)out.set(alpha.subarray((j+top)*stride+left,(j+top)*stride+right+1),j*rw);
  return {lower:sheets[best],mask:{x:rx,y:ry,w:rw,h:rh,data:Recut.encode(out)},restore:true,extended:true}
 }
 function area(l,op,mask,lower,options={}){
  const a=selection(mask);
  if(!a||!lower||l===lower||lower.id==='base'){
   toast('아래 조각과 겹치는 부분을 선택하세요.');return null
  }
  const work=without(l,op),index=tucks(l).indexOf(op);
  try{
   const {x,y,w,h}=mask,has=receiver(l,lower,96);
   const old=Pieces.mapFor(S.sprite(work).tex);
   const extra=options.restore&&RestorePaper.extendArea(work,RestorePaper.reachable(work,mask,a),has);
   const dx=extra?.dx||0,dy=extra?.dy||0;
   if(extra)work.rev=makeid();
   const paper=extra?Pieces.mapFor(S.sprite(work).tex):old;
   let left=w,right=-1,top=h,bottom=-1,cx=0,cy=0,count=0;
   for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
    const u=x+i,v=y+j;
    if(!a[k]||!opacityAt(paper,u+dx,v+dy)){a[k]=0;continue}
    left=Math.min(left,i);right=Math.max(right,i);top=Math.min(top,j);bottom=Math.max(bottom,j);
    if(a[k]>=96&&opaque(paper,u+dx,v+dy)&&has(u+.5,v+.5)){cx+=u;cy+=v;count++}
   }
   if(!count){
    toast(options.restore?'선택한 부분을 윗조각부터 아래 조각까지 이어 주세요.':'아래 조각과 겹치는 부분을 선택하세요.');
    return null
   }
   // Keep the freeform selection separate from the release mask. This
   // preserves the silhouette when the whole piece is selected or re-cut.
   const rw=right-left+1,rh=bottom-top+1,alpha=new Uint8Array(rw*rh);
   let pivot,tip,near=Infinity,far=-1;cx/=count;cy/=count;
   for(let j=top,k=0;j<=bottom;j++)for(let i=left;i<=right;i++,k++){
    const weight=a[i+j*w];if(!weight)continue;
    alpha[k]=weight;
    const u=x+i,v=y+j,d=(u-cx)**2+(v-cy)**2;
    if(d<near&&weight>=96&&opaque(paper,u+dx,v+dy)&&has(u+.5,v+.5)){near=d;tip=[u+.5,v+.5]}
    if(d>far&&opaque(old,u,v)){far=d;pivot=[u+.5,v+.5]}
    if(!pivot&&extra){
     for(const [p,q] of [[u-1,v],[u+1,v],[u,v-1],[u,v+1]]){
      if(opaque(old,p,q)){pivot=[p+.5,q+.5];break}
     }
    }
   }
   const region={x:x+left+dx,y:y+top+dy,w:rw,h:rh,data:Recut.encode(alpha)};
   const result={mode:'tuck',targetId:lower.id,linked:true,region,
    points:shifted([pivot||tip,tip],dx,dy),radius:Math.min(510,Math.max(4.5,Math.min(rw,rh)/2)),
    height:clamp(options.height??op?.height??.45,0,75),feather:clamp(options.feather??op?.feather??12,0,100)};
   if(extra)result.mask=extra.mask;
   return publish(l,work,index,result)
  }finally{S.sprites.delete(work.id)}
 }
 function place(l,op,draft,lower){
  if(!lower){toast('끝점을 끼워 넣을 아래 조각 위에 놓으세요.');return null}
  const work=without(l,op),index=tucks(l).indexOf(op);
  try{
   const has=receiver(l,lower),[a,b]=draft.points,tex=S.sprite(work).tex;
   if(!Pieces.pick(tex,...a)){
    toast('고정점은 남아 있는 윗조각 안에 놓으세요.');return null
   }
   let change;
   if(!Pieces.pick(tex,...b)){
    if(!has(...b)){toast('끝점을 끼워 넣을 아래 조각 위에 놓으세요.');return null}
    change=RestorePaper.apply(work,draft.points,draft.radius,{tab:true,clip:admissible(draft.points,draft.radius,has)});
    work.rev=makeid();
    if(!change||!Pieces.pick(S.sprite(work).tex,Math.floor(b[0])+change.dx,Math.floor(b[1])+change.dy)){
     toast('원본 그림이 닿지 않아요. 더 가까운 곳에 끼워 보세요.');return null
    }
   }
   const result={...draft,targetId:lower.id};
   if(change){
    result.mask=change.mask;
    result.points=shifted(draft.points,change.dx,change.dy)
   }else delete result.mask;
   if(change)delete result.linked;else result.linked=true;
   return publish(l,work,index,result)
  }finally{S.sprites.delete(work.id)}
 }
 // Preserve the XY relationship of inserted tabs while dragging either
 // sheet. Existing adhesives remain separate, and a fixed root stays fixed.
 function linked(root){
  const scope=S.solo?Assembly.members(S.solo):Assembly.flatten(S.layers);
  const byId=new Map(scope.map(p=>[p.id,p])),links=[];
  for(const l of scope)for(const op of tucks(l)){
   const lower=(op.mask||op.linked)&&byId.get(op.targetId);
   if(!lower||lower.id==='base'||l===lower)continue;
   const end=op.points[1];
   if(!Pieces.pick(S.sprite(l).tex,...end)||!receiver(l,lower)(...end)){
    if(!op.region||!areaTarget(l,op.region,[lower]))continue
   }
   links.push([Assembly.handle(l),Assembly.handle(lower)])
  }
  const group=new Set([root]);
  for(const item of group){
   for(const [a,b] of links){
    if(a===item)group.add(b);
    if(b===item)group.add(a)
   }
  }
  return Array.from(group)
 }
 function alignAll(){
  const seen=new Set();
  for(const root of S.layers){
   if(root.id==='base'||seen.has(root))continue;
   const group=linked(root);
   for(const sheet of group)seen.add(sheet);
   if(group.some(Tape.anchored))continue;
   const dx=root.x,dy=root.y;
   for(const item of group)Assembly.translate(item,item.x-dx,item.y-dy)
  }
 }
 function move(root,x,y){
  const drag=gesture?.type==='drag'&&gesture.l===root?gesture:null;
  const group=drag?(drag.linked??=linked(root)):linked(root);
  if(group.length>1&&group.some(p=>p===S.solo||Tape.locked(p))){
   if(!drag||!drag.noted)toast('고정된 조각과 연결돼 있어요. 먼저 끼움을 풀어 주세요.');
   if(drag)drag.noted=true;
   return
  }
  const dx=x-root.x,dy=y-root.y;
  for(const item of group)Assembly.translate(item,item.x+dx,item.y+dy)
 }
 return {control,bind,auto,reset,aim,place,remove,move,alignAll,area,areaTarget,planArea}
})();
English.add({
 '끼움 날개 자동 복원':'Restore missing tabs',
 '아래 조각과 겹치는 부분을 선택하세요.':'Select an area that overlaps the lower piece.',
 '선택한 부분을 윗조각부터 아래 조각까지 이어 주세요.':'Connect the upper piece to the lower one with your selection.',
 '끝점을 끼워 넣을 아래 조각 위에 놓으세요.':'Drop the tip on the receiving piece.',
 '고정점은 남아 있는 윗조각 안에 놓으세요.':'Set the pivot on the remaining upper sheet.',
 '원본 그림이 닿지 않아요. 더 가까운 곳에 끼워 보세요.':'The original print does not reach that spot. Try a closer point.',
 '고정된 조각과 연결돼 있어요. 먼저 끼움을 풀어 주세요.':'Interlocked with a fixed piece. Release the tab first.'
});
