'use strict';
// A piece has two positions. Its texture rectangle always addresses the print.
// Only the assembly instructions use the offsets the user applied at the desk.
const CutPlan=(()=>{
 const number=n=>String(n).padStart(2,'0');
 const mm=n=>String(Math.round(n*10)/10);
 function dimensions(studio,includeShelf){
  const source=roots=>Depth.order(Assembly.flatten(roots.filter(l=>!l.hidden)).filter(l=>!l.hidden&&l.id!=='base'));
  const placed=source(studio.layers),shelved=source(studio.tray);
  const rows=includeShelf?placed.concat(shelved):placed;
  const b=rows.some(l=>l.frame||l.fragment?.frame)?studio.b:0;
  const max=Math.floor(10*Math.min(180*studio.w/(studio.w+2*b),228*studio.w/(studio.h+2*b)))/10;
  return {rows,placed,shelved,max,initial:Math.min(max,Math.round(630*Math.max(1,studio.w/studio.h))/10)}
 }
 // Recover coverage of translucent source pixels independently of printed opacity.
 const sourceAlphas=new WeakMap();
 function normalized(studio,m,alpha) {
  let source=sourceAlphas.get(studio.art),out=alpha;
  for(let i=0;i<alpha.length;i++){
   const a=alpha[i];
   if(a<8||a>=96)continue;
   if(!source){
    const c=surface(studio.w,studio.h);
    c.getContext('2d').drawImage(studio.art,0,0,studio.w,studio.h);
    source=Pieces.mapFor(c).a;
    sourceAlphas.set(studio.art,source)
   }
   const x=Math.round(m.x)+i%m.w,y=Math.round(m.y)+Math.floor(i/m.w);
   if(x<0||y<0||x>=studio.w||y>=studio.h)continue;
   const orig=source[y*studio.w+x];
   if(orig>=8&&orig<255&&a*255>=96*orig){
    if(out===alpha)out=alpha.slice();
    out[i]=255;
   }
  }
  return out
 }

 function build(studio,opts={}){
  const {w,h,art,b}=studio,en=!!opts.en,shelf=!!opts.shelf;
  const {rows,placed,shelved,max,initial}=dimensions(studio,shelf);
  const width=Math.min(max,Math.max(1,Number(opts.width)||initial));
  const gap=opts.gap==null ? .5 : Math.max(0,Number(opts.gap)||0);
  const scale=width/w,t=(ko,us)=>en?us:ko;
  const pieces=[],cards=[],byId=new Map();
  for(const [i,l] of rows.entries()){
   const m=studio.sprite(l),map=Pieces.mapFor(m.tex);
   let alpha=MyArt.own(studio.def)&&!(l.frame||l.fragment?.frame)?normalized(studio,m,map.a):map.a;
   if(!alpha.some(a=>a>=96)){
    if(!alpha.some(a=>a>=8))continue;
    alpha=alpha.map(a=>a>=8?255:0)
   }
   const num=pieces.length+1;
   const name=l.name||(t('파트 ','Part ')+number(num));
   const p={id:l.id,num,name:en?English.text(name):name,frame:!!(l.frame||l.fragment?.frame),
    x:Math.round(m.x),y:Math.round(m.y),w:map.w,h:map.h,tex:m.tex,alpha,
    dx:l.x||0,dy:l.y||0,shelf:i>=placed.length,bond:l.bond,gap:l.gap||0,
    resin:!!(l.resin||l.glaze?.length),parent:l.tapedTo,conflicts:[]};
   pieces.push(p);byId.set(l.id,p)
  }
  function sheet(kind,items){
   const num=cards.length+1,pad=kind==='frame'?b:0;
   for(const p of items)p.card=num;
   cards.push({num,kind,pieces:items,pad,w:w+pad*2,h:h+pad*2})
  }
  sheet('base',[]);
  function allocate(frame){
   const parts=pieces.filter(p=>p.frame===frame);
   const result=CutSolver.solve(parts,gap/scale);
   result.groups.forEach(group=>sheet(frame?'frame':'cut',group.map(i=>parts[i])));
   parts.forEach((p,i)=>p.conflicts=result.conflicts[i].map(j=>parts[j].num).sort((a,b)=>a-b));
   return result
  }
  const stock=allocate(false),count=cards.length,frames=allocate(true);
  const title=opts.title||studio.def.title;
  const plan={w,h,art,b,en,t,title,scale,width,height:h*scale,max,shelf,shelfCount:shelved.length,
   pieces,cards,count,frameCount:cards.length-count,exact:stock.exact,frameExact:frames.exact,
   lower:1+stock.lower,gap,byId};
  return plan
 }
 function label(plan,card){
  const n=number(card.num),t=plan.t;
  return card.kind==='frame'?t('프레임 ','Mat ')+n:t('카드 ','Card ')+n
 }
 function countText(plan){
  const {t,count,frameCount,exact}=plan;
  return t((exact?'총 ':'권장 ')+count+'장',(exact?'':'Suggested ')+count+(count===1?' card':' cards'))+
    (frameCount?t(' + 프레임 용지 '+frameCount+'장',' + '+frameCount+(frameCount===1?' mat':' mats')):'')
 }
 function material(plan,p){
  const t=plan.t;
  if(p.shelf)return t('선반 보관','On shelf');
  const types={black:t('검정 테이프','Black tape'),paste:t('종이풀','Glue'),foam:t('폼 보드','Foam board'),spacer:t('받침','Spacer'),tape:t('양면테이프','Tape')};
  return [types[p.bond],mm(p.gap)+' mm',p.resin?t('레진','Resin'):null].filter(Boolean).join(' · ')
 }
 function shift(plan,p){
  const {scale,t}=plan;
  const move=(d,positive,negative)=>Math.abs(d*scale)>=.05?(d>0?positive:negative)+mm(Math.abs(d*scale)):'';
  const s=[move(p.dx,'→','←'),move(p.dy,'↓','↑')].filter(Boolean).join('  ');
  return p.shelf?'—':s?s+' mm':t('원위치','In place')
 }
 return Object.freeze({build,dimensions,number,mm,label,countText,material,shift})
})();
