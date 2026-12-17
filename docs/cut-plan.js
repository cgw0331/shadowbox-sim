'use strict';
// A piece has two positions. Its texture rectangle always addresses the print.
// Moving a piece or taping it to another piece never moves its source mask.
const CutPlan=(()=>{
 const number=n=>String(n).padStart(2,'0');
 const mm=n=>String(Math.round(n*10)/10);
 const stock=l=>l.frame||l.fragment?.frame;
 function dimensions(studio,includeShelf){
  const source=roots=>Depth.order(Assembly.flatten(roots.filter(l=>!l.hidden)).filter(l=>!l.hidden&&l.id!=='base'));
  const placed=source(studio.layers),shelved=source(studio.tray);
  const rows=includeShelf?placed.concat(shelved):placed;
  // The A4 print area is 192 × 262 mm. Reserve room for any rails
  // outside the print without shrinking the frame independently of its card.
  const {w,h,b}=studio;
  let pad=0;
  for(const l of rows){
   const spec=stock(l);
   if(spec?.kind==='frame')pad=Math.max(pad,MatFrame.pad(w,h,b,spec))
  }
  const max=Math.floor(10*Math.min(180,228*w/h,192*w/(w+2*pad),262*w/(h+2*pad)))/10;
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

 // Legacy window mats extend beyond the drawing on the virtual desk.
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
  const pieces=[],planes=new Map();
  // Solve each print separately. A shelf duplicate or recut keeps its
  // original source, regardless of where it was moved on the workbench.
  const main={art,w,h,x:0,y:0,pieces:[]},sources=new Map([[null,main]]);
  let layers=0,stored=0;
  for(const [i,l] of rows.entries()){
   const spec=stock(l),border=spec?.kind==='border',frame=!!spec&&!border;
   const src=studio.sprite(l),m=frame&&!spec.kind?fitFrame(studio,src):src;
   const map=Pieces.mapFor(m.tex);
   // A border uses the exact original pixels. Decorative frames use
   // their own full-size stock, even when split into smaller pieces.
   let external=l.external||null;
   if(spec?.kind==='frame'){
    external=['frame',spec.style,spec.shape,spec.tight,spec.width].join(':');
    if(!sources.has(external)){
     const d=MatFrame.pad(w,h,b,spec);
     const print=(!l.fragment&&src.source?.tex)||MatFrame.make(art,w,h,b,spec);
     const title={ivory:t('아이보리 프레임','Ivory frame'),night:t('별밤 프레임','Starry night frame'),wood:t('원목 프레임','Wood frame')}[spec.style];
     sources.set(external,{external,title,x:-d,y:-d,w:print.width,h:print.height,art:print,pieces:[]})
    }
   }else if(!sources.has(external)){
    const record=studio.externals.get(external);
    const {x,y,w,h,title}=record;
    sources.set(external,{external,title,x,y,w,h,art:ExternalArt.image(record),pieces:[]})
   }
   const source=sources.get(external);
   const x=Math.round(m.x-source.x),y=Math.round(m.y-source.y);
   let alpha=!frame&&(external||MyArt.own(studio.def))?normalized(source,{x,y,tex:m.tex},map.a):map.a;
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
   const piece={id:l.id,num,name:en&&!l.named?English.text(name):name,named:!!l.named,border,frame,external,
    x,y,w:map.w,h:map.h,tex:m.tex,alpha,
    dx:l.x||0,dy:l.y||0,shelf:parked,level,tag:parked?'S'+(++stored):number(level)};
   pieces.push(piece);source.pieces.push(piece)
  }
  // Only an actual trim opens up space on the backing. Include its mask in
  // the same clearance calculation as the other cuts, keeping the original
  // stock image for the clean print PDF. Existing layer numbers stay intact.
  const base=studio.layers[0],back=base?.ops?.length?studio.sprite(base):null;
  let trimmed=false,baseMask;
  if(back?.shaped){
   const tex=back.tex,raw=Pieces.mapFor(tex).a,alpha=normalized(main,back,raw);
   const original=Pieces.mapFor(studio.base.tex).a;
   if(alpha.some((a,i)=>a<96&&original[i]>=8)&&alpha.some(a=>a>=96)){
    const backing={id:'base',num:pieces.length+1,tag:'00',level:0,name:t('배경 카드','Backing'),
     x:0,y:0,w,h,tex,alpha,dx:0,dy:0,shelf:false,external:null};
    // At zero clearance the two sides of a shared diagonal cut can each
    // occupy half a pixel. The cutter accepts coverage >= 96/255 on parts,
    // so reserve the complement for the backing. Keep the drawn mask exact.
    if(!gap&&main.pieces.length){
     const occupied=raw.map((a,i)=>a>=8&&a*255>(255-96)*original[i]?255:0);
     if(occupied.includes(255))baseMask={...backing,alpha:occupied}
    }
    main.pieces.unshift(backing);pieces.unshift(backing);trimmed=true;layers++
   }
  }
  const cards=trimmed?[]:[{num:1,kind:'base',pieces:[],art,w,h}];
  let exact=true,lower=cards.length,externalCount=0;
  for(const source of sources.values()){
   const {external,title,art,w,h,pieces}=source;
   const masks=source===main&&baseMask?[baseMask,...pieces.slice(1)]:pieces;
   const result=CutSolver.solve(masks,gap/scale);
   lower+=result.lower;
   if(!result.exact)exact=false;
   for(const group of result.groups){
    const num=cards.length+1,items=group.map(i=>pieces[i]);
    for(const p of items)p.card=num;
    const card={num,kind:external?'external':'cut',pieces:items,art,w,h};
    if(external)Object.assign(card,{external,title,externalNum:++externalCount});
    cards.push(card)
   }
  }
  const frameCount=cards.filter(c=>c.pieces.some(p=>p.frame)).length;
  const borderCount=cards.filter(c=>c.pieces.some(p=>p.border)).length;
  const order=pieces.slice().sort((a,b)=>a.shelf-b.shelf||a.level-b.level||a.num-b.num);
  return {w,h,art,b,en,t,title:opts.title||studio.def.title,scale,width,height:h*scale,max,
   shelf,shelfCount:shelved.length,trimmed,pieces,cards,count:cards.length,frameCount,borderCount,order,layers,
   mainCount:cards.length-externalCount,externalCount,exact,lower,gap}
 }
 function label(plan,card){
  return card.external?plan.t('외부 ','Extra ')+number(card.externalNum):plan.t('카드 ','Card ')+number(card.num)
 }
 function countText(plan){
  const {t,count,exact,mainCount:n,externalCount:m}=plan;
  if(m)return t((exact?'':'권장 ')+'카드 '+n+'장 + 외부 '+m+'장',
   (exact?'':'Suggested ')+n+(n===1?' card':' cards')+' + '+m+(m===1?' extra print':' extra prints'));
  return t((exact?'총 ':'권장 ')+count+'장',(exact?'':'Suggested ')+count+(count===1?' card':' cards'))
 }
 return Object.freeze({build,dimensions,number,mm,label,countText})
})();
