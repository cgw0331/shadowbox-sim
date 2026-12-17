'use strict';
// A piece has two positions. Its texture rectangle always addresses the print.
// Moving a piece or taping it to another piece never moves its source mask.
const CutPlan=(()=>{
 const number=n=>String(n).padStart(2,'0');
 const mm=n=>String(Math.round(n*10)/10);
 function dimensions(studio,includeShelf){
  const source=roots=>Depth.order(Assembly.flatten(roots.filter(l=>!l.hidden)).filter(l=>!l.hidden&&l.id!=='base'));
  const placed=source(studio.layers),shelved=source(studio.tray);
  const rows=includeShelf?placed.concat(shelved):placed;
  const max=Math.floor(10*Math.min(180,228*studio.w/studio.h))/10;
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
   const x=Math.round(m.x)+i%m.tex.width,y=Math.round(m.y)+Math.floor(i/m.tex.width);
   if(x<0||y<0||x>=studio.w||y>=studio.h)continue;
   const orig=source[y*studio.w+x];
   if(orig>=8&&orig<255&&a*255>=96*orig){
    if(out===alpha)out=alpha.slice();
    out[i]=255;
   }
  }
  return out
 }

 // Generated window mats extend beyond the drawing on the virtual desk.
 // Fit their entire sheet to the physical print. Recut fragments share the
 // same origin and scale, so cutting a frame in half cannot move either side.
 const fitted=new WeakMap();
 function fitFrame(studio,m){
  const {w,h,b}=studio,old=fitted.get(m.tex);
  if(old&&old.w===w&&old.h===h&&old.b===b&&old.left===m.x&&old.top===m.y)return old;
  const sx=w/(w+2*b),sy=h/(h+2*b);
  const x=Math.round((m.x+b)*sx),y=Math.round((m.y+b)*sy);
  const right=Math.round((m.x+b+m.tex.width)*sx),bottom=Math.round((m.y+b+m.tex.height)*sy);
  const tex=surface(Math.max(1,right-x),Math.max(1,bottom-y));
  tex.getContext('2d').drawImage(m.tex,0,0,tex.width,tex.height);
  const result={tex,x,y,b,w,h,left:m.x,top:m.y};
  fitted.set(m.tex,result);
  return result
 }
 function build(studio,opts={}){
  const {w,h,art,b}=studio,en=!!opts.en,shelf=!!opts.shelf;
  const {rows,placed,shelved,max,initial}=dimensions(studio,shelf);
  const width=Math.min(max,Math.max(1,Number(opts.width)||initial));
  const gap=opts.gap==null ? .5 : Math.max(0,Number(opts.gap)||0);
  const scale=width/w,t=(ko,us)=>en?us:ko;
  const pieces=[],cards=[],planes=new Map();
  let layers=0,stored=0;
  for(const [i,l] of rows.entries()){
   const frame=!!(l.frame||l.fragment?.frame),src=studio.sprite(l);
   const m=frame?fitFrame(studio,src):src,map=Pieces.mapFor(m.tex);
   let alpha=MyArt.own(studio.def)&&!frame?normalized(studio,m,map.a):map.a;
   if(!alpha.some(a=>a>=96)){
    if(!alpha.some(a=>a>=8))continue;
    alpha=alpha.map(a=>a>=8?255:0)
   }
   const num=pieces.length+1;
   const name=l.name||(t('파트 ','Part ')+number(num));
   // Keep unique IDs for hit testing. Parts explicitly linked to one
   // layer carry the same printed number. Shelf stock has no layer yet.
   const parked=i>=placed.length,plane=!l.tapedTo&&l.plane;
   let level=0;
   if(!parked){
    level=plane&&planes.get(plane)||++layers;
    if(plane)planes.set(plane,level)
   }
   pieces.push({id:l.id,num,name:en?English.text(name):name,frame,
    x:Math.round(m.x),y:Math.round(m.y),w:map.w,h:map.h,tex:m.tex,alpha,
    dx:l.x||0,dy:l.y||0,shelf:parked,level,tag:parked?'S'+(++stored):number(level)})
  }
  // Single conflict graph: a part can be cut from inside any frame opening.
  // The intact backing is never available as cutting stock.
  const result=CutSolver.solve(pieces,gap/scale);
  cards.push({num:1,kind:'base',pieces:[],w,h});
  for(const group of result.groups){
   const num=cards.length+1,items=group.map(i=>pieces[i]);
   for(const p of items)p.card=num;
   cards.push({num,kind:'cut',pieces:items,w,h})
  }
  const frameCount=cards.filter(c=>c.pieces.some(p=>p.frame)).length;
  const order=pieces.slice().sort((a,b)=>a.shelf-b.shelf||a.level-b.level||a.num-b.num);
  return {w,h,art,b,en,t,title:opts.title||studio.def.title,scale,width,height:h*scale,max,
   shelf,shelfCount:shelved.length,pieces,cards,count:cards.length,frameCount,order,layers,
   exact:result.exact,lower:1+result.lower,gap}
 }
 function label(plan,card){
  return plan.t('카드 ','Card ')+number(card.num)
 }
 function countText(plan){
  const {t,count,exact}=plan;
  return t((exact?'총 ':'권장 ')+count+'장',(exact?'':'Suggested ')+count+(count===1?' card':' cards'))
 }
 return Object.freeze({build,dimensions,number,mm,label,countText})
})();
