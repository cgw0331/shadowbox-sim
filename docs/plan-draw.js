'use strict';
// All page geometry is expressed in millimetres. Screen diagrams use the same
// cropped masks and original coordinates as the production templates.
const PlanDraw=(()=>{
 const {mm,label,countText}=CutPlan;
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
  const r={x:x0,y:y0,w:x1-x0,h:y1-y0,cx,cy,depth,path};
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
 function marks(c,items,w,h,r,s){
  const used=[];
  for(const item of items){
   const {p,x,y}=item;
   let u,v;
   const small=p.frame||p.border||item.extent<r*3.5;
   // Leave tiny shapes visible. Prefer a leader to a nearby piece of
   // blank paper, falling back to the nearest free label position.
   const blank=(u,v)=>items.every(({p})=>{
    const i=Math.floor(u/s)-p.x,j=Math.floor(v/s)-p.y;
    return i<0||j<0||i>=p.w||j>=p.h||p.alpha[j*p.w+i]<96
   });
   let firstFree;
   for(let k=0;k<120;k++){
    const d=(small?2.55:0)*r+Math.sqrt(k)*r*.87;
    u=clamp(x+d*Math.cos(k*2.4),r*1.2,w-r*1.2);
    v=clamp(y+d*Math.sin(k*2.4),r*1.2,h-r*1.2);
    if(small&&(u-x)**2+(v-y)**2<3*r*r)continue;
    if(used.some(([a,b])=>(u-a)**2+(v-b)**2<=4.9*r*r))continue;
    firstFree??=[u,v];
    if(!small||blank(u,v)&&blank(u-r,v)&&blank(u+r,v)&&blank(u,v-r)&&blank(u,v+r)){
     firstFree=null;break
    }
    if(k>=40)break
   }
   if(firstFree)[u,v]=firstFree;
   used.push([u,v]);
   if((x-u)**2+(y-v)**2>r*r){
    rule(c,x,y,u,v,'#fff',r*.36);rule(c,x,y,u,v,ink,r*.17)
   }
   badge(c,p.tag,u,v,r,p.shelf?'#85532d':ink)
  }
 }
 function diagram(c,plan,card,X,Y,W,H,mode='guide',focus=0){
  const {art,w,h,pieces}=card;
  const b=fit(card.w,card.h,X,Y,W,H),s=b.scale,base=card.kind==='base';
  c.save();c.translate(b.x,b.y);
  const sw=Math.max(.14,Math.min(b.w,b.h)*.005);
  c.fillStyle='#f0f1e9';c.fillRect(0,0,b.w,b.h);
  c.save();c.beginPath();c.rect(0,0,b.w,b.h);c.clip();
  c.globalAlpha=base?1:(focus ? .1 : .16);
  c.drawImage(art,0,0,w*s,h*s);c.globalAlpha=1
  const items=[];
  for(const p of pieces){
   if(focus&&focus!==p.num)continue;
   const x=p.x*s,y=p.y*s,r=shape(p);
   c.drawImage(p.tex,x,y,p.w*s,p.h*s);
   items.push({p,r,x:x+r.cx*s,y:y+r.cy*s,extent:2*r.depth*s})
  }
  for(const {p,r} of items){
   c.save();c.translate(p.x*s,p.y*s);c.scale(s,s);
   c.lineCap='round';
   c.lineWidth=sw*2.6/s;c.strokeStyle='white';c.stroke(r.path)
   c.lineWidth=sw/s;c.strokeStyle=red;c.stroke(r.path);c.restore()
  }
  c.restore();
  if(mode==='guide'&&!focus)marks(c,items,b.w,b.h,Math.min(H>300?Infinity:3.6,Math.min(b.w,b.h)*Math.min(.063,.25/Math.sqrt(items.length||1))),s);
  c.lineWidth=Math.min(.3,sw);c.strokeStyle='#829f93';
  c.strokeRect(0,0,b.w,b.h);c.restore();
  return b
 }
 function preview(plan,card,focus=0,small=false){
  const b=fit(card.w,card.h,0,0,small?520:1500,small?560:1600);
  const cv=surface(b.w,b.h);
  diagram(cv.getContext('2d'),plan,card,0,0,b.w,b.h,small?'mini':'guide',focus);
  return cv
 }
 // Each source card appears exactly once. The lower index only lists parts
 // on this page, keeping their global layer numbers on multi-page projects.
 function summary(plan,cards,index,total){
  const {t,mainCount:count,externalCount}=plan;
  const here=new Set(cards.map(card=>card.num));
  const order=plan.order.filter(p=>here.has(p.card));
  const cv=surface(1680,2376),c=cv.getContext('2d');
  c.scale(8,8);c.fillStyle='white';c.fillRect(0,0,210,297);
  c.imageSmoothingQuality='high';
  text(c,externalCount?t('원본별 재단','Cut by source'):t('카드별 재단','Card map'),11,15,6.6,ink,800);
  text(c,countText(plan),199,15,externalCount?4.7:6,green,800,'right',122);
  text(c,plan.title,11,24,3.7,soft,600,'left',externalCount?94:116);
  const baseText=plan.trimmed?t('배경 포함 재단 '+count+'장',count+' to cut including backing'):
   t('바탕 1장  +  재단 '+(count-1)+'장','1 base  +  '+(count-1)+' to cut');
  const extras=externalCount?t('  +  외부 '+externalCount+'장','  +  '+externalCount+' extra'):'';
  text(c,baseText+extras,199,24,3.65,soft,600,'right');
  rule(c,11,29,199,29,green,.46);
  const wide=plan.w>plan.h*1.1;
  const n=cards.length,inset=n===3&&!wide&&order.length<=13;
  const cols=n===1||wide&&n<=3?1:n===2||inset||wide&&n<=6||n===4?2:3;
  const rows=Math.ceil(n/cols);
  const listCols=inset?1:order.length>39?4:order.length>12?3:order.length>5?2:1;
  const listRows=Math.ceil(order.length/listCols);
  const rowH=Math.min(order.length<6?12:8.45,104/Math.max(1,listRows));
  const limit=order.length&&!inset?273-listRows*rowH:282;
  const W=(188-4*(cols-1))/cols;
  const aspect=Math.max(...cards.map(card=>card.h/card.w));
  const H=Math.min((limit-38-4*(rows-1))/rows,(W-6)*aspect+19);
  const legend=inset?40+H:Math.min(limit,41+H*rows+4*(rows-1));
  const left=inset?11+W+4:11;
  cards.forEach((card,i)=>{
   const x=11+(i%cols)*(W+4),y=33+Math.floor(i/cols)*(H+4),base=card.kind==='base';
   box(c,x,y,W,H,2.35,base?'#e7f2ea':card.external?'#f8eedc':paper);
   text(c,label(plan,card),x+3.5,y+5.9,3.8,ink,800);
   const qty=card.pieces.length;
   text(c,base?t('바탕','Base'):t(qty+'개',qty+(qty===1?' part':' parts')),x+W-3.5,y+5.9,3.1,green,700,'right');
   if(card.external){
    const dimensions=mm(card.w*plan.scale)+' × '+mm(card.h*plan.scale)+' mm';
    text(c,card.title,x+3.5,y+11.1,3,soft,600,'left',W-32);
    text(c,dimensions,x+W-3.5,y+11.1,2.7,soft,600,'right',28)
   }
   const pad=card.external?15:11;
   diagram(c,plan,card,x+3,y+pad,W-6,H-pad-3.5,'guide')
  });
  if(order.length){
   const hasShelf=order.some(p=>p.shelf),same=order.some((p,i)=>!p.shelf&&order[i-1]?.level===p.level);
   text(c,t('레이어 순서','Layer order'),left,legend+2.6,4.6,ink,800);
   const keys=[t('아래 → 위','Bottom to top')];
   if(same)keys.push(t('같은 번호는 같은 층','Same number, same layer'));
   if(hasShelf)keys.push(t('S는 선반','S = shelf'));
   text(c,keys.join('   ·   '),199,legend+2.6,3.15,soft,500,'right',inset?57:144);
   rule(c,left,legend+7.6,199,legend+7.6,green,.36);
   const colW=(203-left)/listCols,rowFont=Math.min(order.length<6?4.05:3.45,rowH*.48);
   order.forEach((p,i)=>{
    const col=Math.floor(i/listRows),row=i%listRows;
    const x=left+col*colW,y=legend+8.4+(row+.5)*rowH;
    if(col&&row===0)rule(c,x-4,legend+10,x-4,legend+8+listRows*rowH,line,.25);
    const radius=Math.min(order.length<6?3.6:3,rowH*.415);
    badge(c,p.tag,x+3.3,y,radius,p.shelf?'#865228':ink);
    text(c,p.name,x+9,y,rowFont,ink,600,'left',colW-16)
   })
  }
  if(total>1)text(c,(index+1)+' / '+total,199,289,3.1,soft,600,'right');
  return cv
 }
 // A second PDF contains clean copies for printing personal images directly.
 // Each copy can supply both a frame and cutouts from its window.
 function originals(plan,extrasOnly=false){
  const {width,height,t,scale}=plan,gap=3;
  const cards=extrasOnly?plan.cards.filter(card=>card.external):plan.cards;
  // Pack the clean originals at one common physical scale. Never enlarge an
  // imported effect to fill a card or draw a copy of the card underneath it.
  function packing(rotated){
   const sheets=[];
   let rows=[],row,used=0;
   for(const card of cards){
    const w=(rotated?card.h:card.w)*scale,h=(rotated?card.w:card.h)*scale;
    if(w>192.0001||h>262.0001)return null;
    if(!row||row.w+gap+w>192.0001||used+Math.max(row.h,h)>262.0001){
     if(row)used+=row.h+gap;
     if(used+h>262.0001){sheets.push(rows);rows=[];used=0}
     row={w:0,h:0,items:[]};rows.push(row)
    }
    row.w+=(row.items.length?gap:0)+w;row.h=Math.max(row.h,h);
    row.items.push({card,w,h,rotated})
   }
   if(rows.length)sheets.push(rows);
   return sheets
  }
  const a=packing(false),b=packing(true);
  const sheets=b&&b.length<a.length?b:a;
  return sheets.map((rows,index)=>()=>{
   const cv=surface(1680,2376),c=cv.getContext('2d');
   c.scale(8,8);c.fillStyle='#fff';c.fillRect(0,0,210,297);
   c.imageSmoothingQuality='high';
   const n=rows.reduce((sum,r)=>sum+r.items.length,0);
   const heading=extrasOnly?t('외부 이미지 인쇄','Print extra images'):t('원본 인쇄','Print originals');
   const size=extrasOnly?'':(plan.externalCount?t('   ·   카드 ','   ·   Card '):'   ·   ')+mm(width)+' × '+mm(height)+' mm';
   text(c,heading+size+'   /   '+n+t('장',n===1?' copy':' copies')+'   /   '+(index+1)+' of '+sheets.length,10,10,3.2,ink,700,'left',99);
   text(c,'A4    100%     /    50 mm',140,10,3.1,soft,600,'right');
   rule(c,145,10,195,10,ink,.23);for(const x of [145,195])rule(c,x,8.5,x,11.5,ink,.23);
   let top=150-(rows.reduce((sum,r)=>sum+r.h+gap,0)-gap)/2;
   for(const row of rows){
    let x=(210-row.w)/2;
    for(const {card,w,h,rotated} of row.items){
     const y=top+(row.h-h)/2;
     c.save();c.translate(x,y);
     if(rotated){c.translate(w,0);c.rotate(Math.PI/2)}
     c.drawImage(card.art,0,0,card.w*scale,card.h*scale);c.restore();
     for(const [dx,u] of [[-1,x],[1,x+w]])for(const [dy,v] of [[-1,y],[1,y+h]]){
      rule(c,u+dx*.12,v,u+dx*1.35,v,'#333',.13);
      rule(c,u,v+dy*.12,u,v+dy*1.35,'#333',.13)
     }
     x+=w+gap
    }
    top+=row.h+gap
   }
   return cv
  })
 }
 function pages(plan){
  const n=plan.cards.length,total=Math.ceil(n/9),perPage=Math.ceil(n/total);
  const result=[];
  for(let i=0;i<n;i+=perPage){
   const cards=plan.cards.slice(i,i+perPage),index=result.length;
   result.push(Object.assign(()=>summary(plan,cards,index,total),{cards}))
  }
  return result
 }
 return Object.freeze({preview,shape,thumb,pages,originals})
})();
