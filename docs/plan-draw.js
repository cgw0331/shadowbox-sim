'use strict';
// All page geometry is expressed in millimetres. Screen diagrams use the same
// cropped masks and original coordinates as the production templates.
const PlanDraw=(()=>{
 const {number,mm,label,material,shift,countText}=CutPlan;
 const ink='#183f39',green='#13695e',soft='#476961',line='#d1ded5',red='#d74c26',paper='#f4f6ef';
 const font='"Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic",Arial,sans-serif';
 const geometry=new WeakMap();
 function shape(p){
  if(geometry.has(p.tex))return geometry.get(p.tex);
  const {w,h,alpha:a}=p,path=new Path2D(),dist=new Uint16Array(w*h);
  let x0=w,y0=h,x1=0,y1=0,depth=0,cx=0,cy=0;
  // Retain all contours (including interior holes). Combine collinear pixel
  // edges so that even full-frame masks produce very small paths.
  for(let y=0;y<=h;y++){
   let start=-1;
   for(let x=0;x<=w;x++){
    const i=y*w+x,inward=x<w&&y<h&&a[i]>=96;
    if(inward){
     x0=Math.min(x,x0);x1=Math.max(x+1,x1);y0=Math.min(y,y0);y1=y+1;
     dist[i]=x&&y?1+Math.min(dist[i-1],dist[i-w]):1
    }
    if(x<w&&inward!==(y>0&&a[i-w]>=96)){
     if(start<0)start=x
    }else if(start>=0){path.moveTo(start,y);path.lineTo(x,y);start=-1}
   }
  }
  for(let x=w;x>=0;x--){
   let start=-1;
   for(let y=h-1;y>=-1;y--){
    const i=y*w+x,inward=y>=0&&x<w&&a[i]>=96;
    if(inward){
     const d=dist[i]=Math.min(dist[i],x+1<w&&y+1<h?1+Math.min(dist[i+1],dist[i+w]):1);
     if(d>depth){depth=d;cx=x+.5;cy=y+.5}
    }
    if(y>=0&&inward!==(x>0&&a[i-1]>=96)){
     if(start<0)start=y+1
    }else if(start>=0){path.moveTo(x,start);path.lineTo(x,y+1);start=-1}
   }
  }
  const r={x:x0,y:y0,w:x1-x0,h:y1-y0,cx,cy,path};
  geometry.set(p.tex,r);return r
 }
 function box(c,x,y,w,h,r=0,color=paper,border=null){
  c.beginPath();c.roundRect(x,y,w,h,r);
  if(color){c.fillStyle=color;c.fill()}
  if(border){c.strokeStyle=border;c.lineWidth=.25;c.stroke()}
 }
 function rule(c,x,y,u,v,col=line,weight=.25){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=col;c.lineWidth=weight;c.stroke()
 }
 function text(c,s,x,y,size=3.4,col=ink,weight=500,align='left',max=1000){
  c.font=weight+' '+size+'px '+font;c.textAlign=align;c.textBaseline='middle';c.fillStyle=col;
  let str=String(s);
  if(c.measureText(str).width>max){
   const chars=Array.from(str);
   while(chars.length&&c.measureText(chars.join('')+'…').width>max)chars.pop();
   str=chars.join('')+'…'
  }
  c.fillText(str,x,y)
 }
 function badge(c,s,x,y,r,color=green){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();
  c.strokeStyle='#fff';c.lineWidth=r*.115;c.stroke();
  text(c,s,x,y-r*.04,r*(String(s).length>2 ? .77 : .97),'#fff',800,'center')
 }
 function fit(w,h,x,y,W,H){
  const scale=Math.min(W/w,H/h);
  return {x:x+(W-w*scale)/2,y:y+(H-h*scale)/2,w:w*scale,h:h*scale,scale}
 }
 function thumb(c,p,x,y,W,H){
  const r=shape(p),b=fit(r.w,r.h,x,y,W,H);
  c.drawImage(p.tex,r.x,r.y,r.w,r.h,b.x,b.y,b.w,b.h)
 }
 function marks(c,items,w,h,r){
  const used=[];
  for(const item of items){
   const {p,x,y}=item;
   let u,v;
   const small=item.extent<r*3.1;
   for(let k=0;k<120;k++){
    const d=(small?2.55:0)*r+Math.sqrt(k)*r*.87;
    u=clamp(x+d*Math.cos(k*2.4),r*1.2,w-r*1.2);
    v=clamp(y+d*Math.sin(k*2.4),r*1.2,h-r*1.2);
    if(used.every(([a,b])=>(u-a)**2+(v-b)**2>4.7*r*r))break
   }
   used.push([u,v]);
   if((x-u)**2+(y-v)**2>r*r){
    rule(c,x,y,u,v,'#fff',r*.36);rule(c,x,y,u,v,ink,r*.17)
   }
   badge(c,number(p.num),u,v,r,p.shelf?'#85532d':ink)
  }
 }
 function diagram(c,plan,card,X,Y,W,H,mode='guide',focus=0){
  const {art,w,h}=plan,{pad,pieces}=card;
  const b=fit(card.w,card.h,X,Y,W,H),s=b.scale,template=mode==='template',base=card.kind==='base';
  c.save();c.translate(b.x,b.y);
  const sw=template ? .18 : Math.max(.14,Math.min(b.w,b.h)*.005);
  c.fillStyle=template?'#fff':'#f0f1e9';c.fillRect(0,0,b.w,b.h);
  c.save();c.beginPath();c.rect(0,0,b.w,b.h);c.clip();
  if(!template){
   c.globalAlpha=base?1:(focus ? .1 : .18);
   c.drawImage(art,pad*s,pad*s,w*s,h*s);c.globalAlpha=1
  }
  const items=[];
  for(const p of pieces){
   if(focus&&focus!==p.num)continue;
   const x=(p.x+pad)*s,y=(p.y+pad)*s,r=shape(p);
   if(!template)c.drawImage(p.tex,x,y,p.w*s,p.h*s);
   items.push({p,r,x:x+r.cx*s,y:y+r.cy*s,extent:Math.min(r.w,r.h)*s})
  }
  for(const {p,r} of items){
   c.save();c.translate((p.x+pad)*s,(p.y+pad)*s);c.scale(s,s);
   c.lineCap='round';
   if(!template){c.lineWidth=sw*2.6/s;c.strokeStyle='white';c.stroke(r.path)}
   c.lineWidth=sw/s;c.strokeStyle=template?'#161616':red;c.stroke(r.path);c.restore()
  }
  c.restore();
  if(mode==='guide'&&!focus)marks(c,items,b.w,b.h,Math.min(b.w,b.h)*Math.min(.063,.25/Math.sqrt(items.length||1)));
  c.lineWidth=template ? .16 : Math.min(.3,sw);c.strokeStyle=template?'#737373':'#829f93';
  if(template)c.setLineDash([1.1,.85]);
  c.strokeRect(0,0,b.w,b.h);c.restore();
  return b
 }
 function preview(plan,card,focus=0,small=false){
  const b=fit(card.w,card.h,0,0,small?520:1500,small?560:1600);
  const cv=surface(b.w,b.h);
  diagram(cv.getContext('2d'),plan,card,0,0,b.w,b.h,small?'mini':'guide',focus);
  return cv
 }
 function page(plan,kicker,title,info,index,total){
  const cv=surface(1680,2376),c=cv.getContext('2d');
  c.scale(8,8);c.fillStyle='#fff';c.fillRect(0,0,210,297);
  c.imageSmoothingQuality='high';
  text(c,'SHADOWBOX  /  SIM',12,12,3.35,green,800);
  text(c,kicker,198,12,3.25,green,700,'right');
  text(c,title,12,23.3,7.4,ink,800,'left',185);
  text(c,info,12,33.4,3.55,soft,500,'left',186);
  rule(c,12,39,198,39,green,.48);
  rule(c,12,282,198,282);
  text(c,plan.title,12,287,3,soft,600,'left',146);
  text(c,number(index+1)+'   /   '+number(total),198,287,3,green,700,'right');
  return c
 }
 function overview(plan,group,index,total){
  const {t,pieces,count,width,height,gap}=plan;
  const sub=t('바탕 1장  +  재단 '+(count-1)+'장     /     '+pieces.length+'개 파트',
    '1 backing  +  '+(count-1)+' cutting copies     /     '+pieces.length+' parts');
  const c=page(plan,'01    /    '+t('카드 배분','CARD MAP'),t('제작 도면   ·   ','Cutting plan   ·   ')+countText(plan),
   sub+'     /     '+mm(width)+' × '+mm(height)+' mm     /     '+t('재단 간격 ','Clearance ')+mm(gap)+' mm',index,total);
  group.forEach((card,i)=>{
   const x=12+i%3*63.5,y=45+Math.floor(i/3)*106,base=card.kind==='base';
   box(c,x,y,59,101,2.8,base?'#e8f2e8':paper);
   text(c,label(plan,card),x+3.5,y+6.8,3.85,ink,800);
   const n=card.pieces.length;
   text(c,base?t('바탕','Keep whole'):t(n+'개 파트',n+(n===1?' part':' parts')),x+55.5,y+6.8,3.2,green,700,'right');
   diagram(c,plan,card,x+4,y+13,51,74,'mini');
   const ids=card.pieces.map(p=>number(p.num));
   text(c,base?t('자르지 마세요','Do not cut'):ids.slice(0,6).join('   ')+(n>6?'  +'+(n-6):''),x+29.5,y+94,3.15,base?green:ink,600,'center',55)
  });
  const foot=plan.exact?t('현재 윤곽과 간격으로 계산한 최소 장수예요.','Minimum copies for these outlines and this clearance.'):
    t('추천 배치예요. 최소 장수는 '+plan.lower+'장 이상이에요.','Suggested layout. At least '+plan.lower+' copies are required.');
  text(c,t('한 카드에 진하게 표시된 부분을 함께 오리세요.','Cut the full-color parts together from each copy.'),12,262,4.05,ink,700);
  text(c,foot,12,269,3.25,soft);
  text(c,t('숫자는 조립 순서예요. 같은 번호에 떨어진 윤곽이 여러 개일 수 있어요.','Numbers follow assembly order. One number may have several separate outlines.'),12,275,3.25,soft);
  return c.canvas
 }
 function ruler(c,plan,x,y){
  const {t}=plan;
  rule(c,x,y,x+50,y,ink,.32);
  for(let i=0;i<=50;i+=5)rule(c,x+i,y,x+i,y-(i%10===0?2.4:1.2),ink,.25);
  text(c,'50 mm',x+25,y+4.2,3.05,ink,600,'center');
  text(c,t('A4 · 실제 크기 100%로 인쇄','A4  ·  Print at actual size (100%)'),x,y+12,3.2,green,700);
  text(c,t('인쇄 후 위 선의 길이를 확인하세요.','Measure the bar before cutting.'),x,y+18,3.1,soft)
 }
 function cutPage(plan,card,parts,index,total,first,split){
  const {t,scale}=plan,w=card.w*scale,h=card.h*scale,kind=card.kind==='frame';
  const c=page(plan,'02    /    '+t('재단 가이드','CUTTING GUIDE'),label(plan,card)+'    ·    '+(kind?t('프레임 용지','Frame stock'):t('함께 오릴 파트','Cut together')),
   mm(w)+' × '+mm(h)+' mm     /     '+t('실선은 재단선, 점선은 원본 외곽선이에요.','Cut the solid contours. The dashed border marks the original sheet.'),index,total);
  const bottom=split||!first?275:Math.min(182,270-h),span=bottom-46;
  diagram(c,plan,card,12,46,95,span);
  const x=114;
  text(c,t('조립 번호와 부위','Part numbers'),x,50,4.3,green,700);
  const step=Math.min(20,(span-13)/Math.max(parts.length,1));
  parts.forEach((p,i)=>{
   const y=58+(i+.5)*step;
   rule(c,x,y-step/2,198,y-step/2);
   badge(c,number(p.num),x+4,y,3.75,p.shelf?'#85532d':ink);
   thumb(c,p,x+11,y-5,12,10);
   text(c,p.name,x+26,y-2.1,3.45,ink,700,'left',57);
   const r=shape(p);
   text(c,(p.shelf?t('선반  ·  ','Shelf  ·  '):'')+mm(r.w*scale)+' × '+mm(r.h*scale)+' mm',x+26,y+2.9,2.85,soft,500,'left',57)
  });
  if(first&&!split){
   const y=bottom+7;
   rule(c,12,bottom+3.5,198,bottom+3.5,line,.35);
   diagram(c,plan,card,12,y,95,h,'template');
   text(c,t('실물 크기 도안','Full-size template')+'   1:1',x,y+7,4.7,ink,800);
   text(c,t('위 그림에서 번호와 부위를 확인한 뒤','Use the guide above to identify parts.'),x,y+17,3.2,soft);
   text(c,t('왼쪽 도안을 원본에 맞춰 오리세요.','Align the left template with your print.'),x,y+23,3.2,soft);
   ruler(c,plan,x,y+Math.max(41,Math.min(64,h-22)))
  }
  return c.canvas
 }
 function fullPage(plan,card,index,total){
  const {t,scale}=plan,w=card.w*scale,h=card.h*scale;
  const c=page(plan,'02    /    '+t('실물 크기','ACTUAL SIZE'),label(plan,card)+t('    ·    실물 크기 도안  1:1','    ·    Full-size template  1:1'),
    mm(w)+' × '+mm(h)+' mm    /    '+t('A4 100% 인쇄  ·  확인선 50 mm','A4 at 100%  ·  50 mm check'),index,total);
  rule(c,145,33,195,33,ink,.28);for(const x of [145,195])rule(c,x,31,x,35,ink,.28);
  diagram(c,plan,card,12,45,186,h,'template');
  return c.canvas
 }
 function assembly(plan,parts,index,total){
  const {t}=plan;
  const c=page(plan,'03    /    '+t('조립 순서','ASSEMBLY'),t('바탕부터 차례로 붙이기','Assemble from the backing up'),
   t('카드 01 위에 번호순으로 붙이세요. 화살표는 원본 위치에서 옮긴 거리예요.','Start on card 01. Arrows show offsets from each original position.'),index,total);
  box(c,12,44,186,9,1.6,'#e5efe8');
  const cols=[15,43,98,119,167];
  [t('번호','No.'),t('부위','Part'),t('용지','Sheet'),t('접착 · 설정 간격','Bond · gap'),t('이동','Offset')].forEach((v,i)=>text(c,v,cols[i],48.5,3.12,green,700));
  parts.forEach((p,i)=>{
   const y=60.6+i*14.8;
   badge(c,number(p.num),19,y,3.6,p.shelf?'#85532d':ink);
   thumb(c,p,26,y-5.5,13,11);text(c,p.name,43,y,3.35,ink,600,'left',53);
   text(c,(p.frame?'M ':'')+number(p.card),98,y,3.6,green,700);
   text(c,material(plan,p),119,y,3,ink,500,'left',46);
   text(c,shift(plan,p),167,y,2.9,soft,500,'left',31);
   rule(c,12,y+7.3,198,y+7.3)
  });
  return c.canvas
 }
 // A second PDF contains clean copies for printing personal images directly.
 // Only artwork cards go on these sheets. The separate mats use other stock.
 function originals(plan){
  const {art,width,height,count,t}=plan,gap=3;
  function packing(rotated){
   const w=rotated?height:width,h=rotated?width:height;
   const cols=Math.floor((192+gap)/(w+gap)),rows=Math.floor((262+gap)/(h+gap));
   return {rotated,w,h,cols,rows,capacity:rows*cols}
  }
  const a=packing(false),b=packing(true);
  const {rotated,w,h,cols,capacity}=Math.min(count,b.capacity)>a.capacity?b:a;
  const total=Math.ceil(count/capacity);
  return Array.from({length:total},(_,index)=>()=>{
   const cv=surface(1680,2376),c=cv.getContext('2d');
   c.scale(8,8);c.fillStyle='#fff';c.fillRect(0,0,210,297);
   c.imageSmoothingQuality='high';
   const n=Math.min(capacity,count-index*capacity);
   text(c,t('원본 인쇄','Print originals')+'   ·   '+mm(width)+' × '+mm(height)+' mm   /   '+n+t('장',n===1?' copy':' copies')+'   /   '+(index+1)+' of '+total,10,10,3.2,ink,700);
   text(c,'A4    100%     /    50 mm',140,10,3.1,soft,600,'right');
   rule(c,145,10,195,10,ink,.23);for(const x of [145,195])rule(c,x,8.5,x,11.5,ink,.23);
   const left=(210-(w+gap)*Math.min(cols,n)+gap)/2,top=150-((h+gap)*Math.ceil(n/cols)-gap)/2;
   for(let i=0;i<n;i++){
    const x=left+(i%cols)*(w+gap),y=top+Math.floor(i/cols)*(h+gap);
    c.save();c.translate(x,y);
    if(rotated){c.translate(w,0);c.rotate(Math.PI/2)}
    c.drawImage(art,0,0,width,height);c.restore();
    for(const [dx,u] of [[-1,x],[1,x+w]])for(const [dy,v] of [[-1,y],[1,y+h]]){
     rule(c,u+dx*.12,v,u+dx*1.35,v,'#333',.13);
     rule(c,u,v+dy*.12,u,v+dy*1.35,'#333',.13)
    }
   }
   return cv
  })
 }
 function pages(plan){
  const out=[],add=(draw,type,key)=>{
   const i=out.length;
   out.push(Object.assign(()=>draw(i,out.length),{type,key}))
  };
  function chunks(items,n,fn){for(let i=0;i<items.length;i+=n)fn(items.slice(i,i+n),i)}
  chunks(plan.cards,6,group=>add((i,n)=>overview(plan,group,i,n),'overview',group[0].num));
  for(const card of plan.cards.slice(1)){
   const split=card.w*plan.scale>95||card.h*plan.scale>111;
   chunks(card.pieces,8,(parts,j)=>add((i,n)=>cutPage(plan,card,parts,i,n,!j,split),'guide',card.num));
   if(split)add((i,n)=>fullPage(plan,card,i,n),'template',card.num)
  }
  chunks(plan.pieces,15,parts=>add((i,n)=>assembly(plan,parts,i,n),'assembly',parts[0].num));
  return out
 }
 return Object.freeze({preview,shape,thumb,pages,originals})
})();
