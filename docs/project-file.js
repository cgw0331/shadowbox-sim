'use strict';
// .SB is an editable document. Built-ins refer to bundled artwork.
// User pictures travel inside the file as PNGs, never as paths or remote URLs.
const ProjectFile=(()=>{
 const limit=96*1024*1024,prefix='data:image/png;base64,';
 const builtin=['fox','bunny','whale','foxshow','foxlab'];
 const invalid='작업 파일을 읽지 못했어요. ShadowBox Sim에서 저장한 .SB 파일을 골라 주세요.';
 function check(ok){if(!ok)throw Error('Invalid ShadowBox Sim document')}
 function record(value,keys){
  check(value&&Object.getPrototypeOf(value)===Object.prototype);
  const allowed=keys.split(' ');
  for(const key of Object.keys(value))check(allowed.includes(key))
 }
 function number(v,min,max,integer=false){check(Number.isFinite(v)&&v>=min&&v<=max&&(!integer||Number.isInteger(v)))}
 function id(v){check(typeof v==='string'&&/^[a-z0-9_-]{1,96}$/i.test(v)&&!Object.hasOwn(Object.prototype,v))}
 function color(v){check(typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v))}
 function label(v){check(typeof v==='string'&&v.length<=160&&!/[<>"&\x00-\x1f\x7f]/.test(v))}
 function cleanTitle(v){return String(v||'').replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g,'_').trim().slice(0,64)||'내 작품'}
 function png(pic,w,h){
  const cv=surface(w,h);
  cv.getContext('2d').drawImage(pic,0,0,w,h);
  return cv.toDataURL('image/png')
 }
 function verifyPNG(src,w,h){
  check(typeof src==='string'&&src.length<20*1024*1024&&src.startsWith(prefix));
  const encoded=src.slice(prefix.length);
  check(encoded.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(encoded));
  // Reject oversized images before asking the browser to allocate pixels.
  const head=atob(encoded.slice(0,32));
  check(head.startsWith('\x89PNG\r\n\x1a\n\0\0\0\rIHDR'));
  const size=i=>head.charCodeAt(i)*16777216+head.charCodeAt(i+1)*65536+head.charCodeAt(i+2)*256+head.charCodeAt(i+3);
  check(size(16)===w&&size(20)===h);
 }
 async function decodeImage(src,w,h,verified=false){
  if(!verified)verifyPNG(src,w,h);
  const img=await imageLoad(src);
  check(img.width===w&&img.height===h);
  return img
 }
 // Check every run length and exact decoded size before passing a mask to Recut.
 function verifyRuns(data,length){
  check(typeof data==='string'&&data.length<=4*Math.ceil((2*length)/3));
  const raw=atob(data);
  let total=0;
  for(let i=0;i<raw.length;){
   i++;
   let n=0,chunk,shift=0;
   do{
    check(i<raw.length&&shift<=21);
    chunk=raw.charCodeAt(i++);n+=(chunk&127)*2**shift;shift+=7
   }while(chunk&128);
   total+=n;check(n>0&&total<=length)
  }
  check(total===length)
 }
 function frame(v){
  record(v,'kind style shape width tight');
  if('kind' in v){
   check(v.kind==='border'?v.style==='print':v.kind==='frame'&&v.style!=='print'&&v.shape==='round');
   number(v.tight,0,100,true)
  }
  check(['print','ivory','night','wood'].includes(v.style)&&['round','arch','oval'].includes(v.shape));
  for(const key of ['width','tight'])if(key in v)number(v[key],0,100)
 }
 function extent(v){
  number(v.w,1,2048,true);number(v.h,1,2048,true);
  number(v.x,-8192,8192);number(v.y,-8192,8192)
 }
 function validateState(s,design){
  record(s,'layers tray selected trayPick backStyle holds paperMm externals');
  if('paperMm' in s)check(Depth.validPaper(s.paperMm));
  check(['default','paper','upload'].includes(s.backStyle));
  if('holds' in s){
   check(Array.isArray(s.holds)&&s.holds.length<=65);
   for(const row of s.holds){
    check(Array.isArray(row)&&row.length===3);
    id(row[0]);id(row[1]);number(row[2],-100,10000)
   }
  }
  // Each imported print travels once, even when cut into many pieces.
  // Bounds are in the original print, independent of each piece's placement.
  const sources=new Map(),used=new Set();
  if('externals' in s){
   check(Array.isArray(s.externals)&&s.externals.length<=(design.pieceLimit||32));
   const W=design.w||1024,H=design.h||1536;
   for(const src of s.externals){
    record(src,'id title src w h x y');id(src.id);label(src.title);
    check(!sources.has(src.id));
    number(src.w,1,W,true);number(src.h,1,H,true);
    number(src.x,0,W-src.w,true);number(src.y,0,H-src.h,true);
    verifyPNG(src.src,src.w,src.h);
    sources.set(src.id,src)
   }
  }
  const ids=new Set(),cuts=new Set(design.cuts.map(c=>c.id));
  let points=0,operations=0,maskArea=0;
  function mask(m,fragment){
   record(m,fragment?'x y w h data frame relief':'x y w h data');
   extent(m);
   if(fragment){
    if(m.frame)frame(m.frame);
    if(m.relief){
     const r=m.relief;
     record(r,'x y width height dx dy low high faces flex');
     number(r.width,2,512,true);number(r.height,2,512,true);
     number(r.dx,.1,10);number(r.dy,.1,10);number(r.x,-1e-5,r.dx+.01);number(r.y,-1e-5,r.dy+.01);
     if('faces' in r)verifyRuns(r.faces,r.width*r.height);
     if('flex' in r){
      record(r.flex,'low high');
      verifyRuns(r.flex.low,r.width*r.height);verifyRuns(r.flex.high,r.width*r.height)
     }
     verifyRuns(r.low,r.width*r.height);verifyRuns(r.high,r.width*r.height)
    }
   }
   maskArea+=m.w*m.h;check(maskArea<256000000);
   verifyRuns(m.data,m.w*m.h)
  }
  function strokes(ops,type){
   check(Array.isArray(ops));operations+=ops.length;check(operations<=30000);
   for(const op of ops){
    record(op,type==='rub'?'points radius force':type==='refine'?'points radius under':type==='edgeStrokes'?'points radius color opacity':type==='glaze'?'points radius kind':op.mode==='curl'?'mode points radius rise tip':
     op.mode==='bend'?'mode points radius height flex':op.mode==='tuck'?'mode points radius height targetId refine mask linked region feather seam spring rubs':'mode points radius force color opacity instant sculpt auto all mask face soft');
    if(type==='rub'){
     number(op.radius,1,50);number(op.force,.01,1)
    }else if(type==='refine'){
     check(typeof op.under==='boolean')
    }else if(type==='edgeStrokes'){
     color(op.color);if('opacity' in op)number(op.opacity,0,1)
    }else if(type==='glaze')check([0,1,2].includes(op.kind));
    else{
     const paint=['paint','unpaint'].includes(op.mode);
     check(paint||type==='ops'&&['trim','restore','erasePart','inside','outside','raise','dent','edge','smooth','compress','unpress','curl','bend','tuck'].includes(op.mode));
     if('soft' in op)check(type==='ops'&&op.mode==='raise'&&typeof op.soft==='boolean');
     if('face' in op)check(type==='ops'&&['compress','raise','dent','edge'].includes(op.mode)&&['front','back'].includes(op.face));
     if(op.mode==='tuck'){
      check(op.points?.length===2);number(op.radius,4,512);number(op.height,0,75);
      // A named receiver may be on the shelf while its upper sheet is edited.
      if('targetId' in op)id(op.targetId);
      if('linked' in op)check(op.linked===true&&!!op.targetId);
      if('region' in op){
       check(!!op.targetId&&op.linked===true);
       mask(op.region,false);check(Number.isInteger(op.region.x)&&Number.isInteger(op.region.y))
      }
      if('feather' in op){check(!!op.region);number(op.feather,0,100)}
      if('spring' in op)check(!!op.region&&op.spring===true);
      if('rubs' in op){check(!!op.region);strokes(op.rubs,'rub')}
      if('seam' in op)number(op.seam,0,100);
      if('refine' in op)strokes(op.refine,'refine')
     }else if(op.mode==='bend'){
      if('flex' in op)check(typeof op.flex==='boolean');
      check(op.points?.length===1||op.flex&&op.points?.length===2);number(op.radius,4,512);number(op.height,-75,75)
     }else if(op.mode==='curl'){
      check(op.points?.length===2);number(op.rise,0,45);number(op.tip,-75,75)
     }
     for(const flag of ['instant','sculpt','auto','all'])if(flag in op)check(typeof op[flag]==='boolean');
     if('color' in op)color(op.color);
     if('force' in op)number(op.force,0,1);
     if('opacity' in op)number(op.opacity,0,1);
     if('mask' in op)mask(op.mask,false)
    }
    if(op.mode!=='erasePart')number(op.radius,.01,512);
    check(Array.isArray(op.points)&&(op.points.length||op.all||op.mask));
    points+=op.points.length;check(points<1500000);
    for(const p of op.points){
     check(Array.isArray(p)&&p.length===2);
     number(p[0],-1000000,1000000);number(p[1],-1000000,1000000)
    }
   }
  }
  function paper(l,base=false,attached=false,anchors=null){
   record(l,'id part name fullBleed cutUnlocked conform named groupName rev x y gap resin hidden ops glaze backOps bond tapedTo tapeLift plane fromBase forceTop rim frame edgeInk edgeMatch edgeSupports edgeStrokes attached fragment custom index rootName back external');
   id(l.id);id(l.part);label(l.name);
   check(!ids.has(l.id)&&ids.size<1+(design.pieceLimit||32));ids.add(l.id);
   check((l.id==='base')===base);
   for(const key of ['rev','plane','back'])if(key in l)id(l[key]);
   for(const key of ['hidden','fromBase','forceTop','rim','edgeMatch','edgeSupports'])if(key in l)check(typeof l[key]==='boolean');
   if('bond' in l)check(['paste','tape','black','foam'].includes(l.bond));
   if('tapedTo' in l||'tapeLift' in l){
    id(l.tapedTo);number(l.tapeLift,-10000,10000);
    check('bond' in l&&anchors?.has(l.tapedTo))
   }
   if('index' in l)number(l.index,0,1000000000,true);
   if('rootName' in l)label(l.rootName);
   if('named' in l)check(typeof l.named==='boolean');
   if('groupName' in l){label(l.groupName);check(l.groupName.trim().length>0)}
   if('edgeInk' in l)color(l.edgeInk);
   number(l.x,-16384,16384);number(l.y,-16384,16384);
   number(l.gap,0,5);check([0,1,2].includes(l.resin));
   if('conform' in l)check(!base&&typeof l.conform==='boolean');
   if('cutUnlocked' in l)check(base&&typeof l.cutUnlocked==='boolean');
   if('fullBleed' in l)check(base&&l.fullBleed===true);
   if(base)check(l.part==='base'&&!l.hidden&&!l.attached&&!l.frame&&!l.custom&&!l.fragment);
   if('frame' in l)frame(l.frame);
   if('fragment' in l)mask(l.fragment,true);
   if('external' in l){
    const src=sources.get(l.external),f=l.fragment;
    check(src&&!base&&f&&!('frame' in f)&&!('frame' in l)&&!('custom' in l));
    number(f.x,src.x,src.x+src.w-f.w,true);
    number(f.y,src.y,src.y+src.h-f.h,true);
    used.add(l.external)
   }
   if('custom' in l){
    const p=l.custom;
    record(p,'x y w h id name d');extent(p);id(p.id);label(p.name);
    check(typeof p.d==='string'&&p.d.length<=2000000&&/^M[LQ0-9 .,-]+Z$/.test(p.d));
    // Only the absolute line/quadratic commands emitted by free cut are supported.
    let count=0,expected=0,end=0;
    for(const m of p.d.matchAll(/[MLQZ]|-?\d+(?:\.\d+)?/g)){
     check(!/[^, ]/.test(p.d.slice(end,m.index)));end=m.index+m[0].length;
     if(/^[MLQZ]$/.test(m[0])){
      check(count===expected);count=0;expected=m[0]==='Q'?4:m[0]==='Z'?0:2
     }else{number(Number(m[0]),-4096,4096);count++}
    }
    check(end===p.d.length&&count===0)
   }
   check(base||l.frame||l.fragment||l.custom||cuts.has(l.part));
   for(const key of ['ops','glaze','backOps','edgeStrokes'])if(key in l)strokes(l[key],key);
   if('attached' in l){
    check(!attached&&Array.isArray(l.attached));
    // A joint can reach only its own root or a previously validated member.
    const parents=new Set([l.id]);
    for(const child of l.attached){
     paper(child,false,true,parents);parents.add(child.id)
    }
   }
  }
  check(Array.isArray(s.layers)&&s.layers.length&&Array.isArray(s.tray));
  const card=new Set(['base']);
  s.layers.forEach((l,i)=>paper(l,i===0,false,i?card:null));
  for(const l of s.tray)paper(l);
  check(used.size===sources.size);
  if(!s.layers.some(l=>l.id===s.selected))s.selected='base';
  if(!s.tray.some(l=>l.id===s.trayPick))delete s.trayPick
 }
 // Custom backs from old documents include the previous margin. Accept
 // exactly those two known sizes and validate headers before decoding.
 async function decodeBack(src,w,h,b){
  try{verifyPNG(src,w,h)}
  catch{return decodeImage(src,w+2*b,h+2*b)}
  return decodeImage(src,w,h,true)
 }
 async function pack(title){
  const {layers,tray,selected,trayPick,customBack,backStyle,holds,paperMm,externals}=snapState();
  const w=S.w,h=S.h,b=S.b;
  const front=MyArt.own(current)?{w,h,png:png(S.art,w,h)}:{builtin:current.id};
  const state={layers,tray,selected,trayPick,...(paperMm!=null?{paperMm}:{}),...(holds?{holds}:{}),backStyle:!['paper','default'].includes(backStyle)?'upload':backStyle};
  if(externals?.length)state.externals=externals;
  validateState(state,current);
  const doc={format:'ShadowBox Sim',version:1,title:cleanTitle(title||current.title),front,state};
  const id=customBack||(state.backStyle==='upload'&&backStyle);
  if(id){
   const img=Reverse.customImage(id)||await decodeBack(await file('back.'+id),w,h,b);
   doc.rear=png(img,img.width,img.height)
  }
  return doc
 }
 async function unpack(data){
  check(data&&data.size<=limit);
  const doc=JSON.parse(await data.text());
  record(doc,'format version title front rear state');
  check(doc.format==='ShadowBox Sim'&&doc.version===1&&typeof doc.title==='string');
  const {front,state}=doc,title=cleanTitle(doc.title);
  let design,rear;
  if(front?.builtin){
   record(front,'builtin');
   // The public distribution has two extra practice slots for the same fox art.
   const key=front.builtin;
   check(builtin.includes(key));design=designs[key]
  }else{
   record(front,'w h png');
   const {w,h}=front;
   number(w,1,1536,true);number(h,1,1536,true);
   check(w/h>=.19&&w/h<=5.1);
   const img=await decodeImage(front.png,w,h);
   design={id:'own_'+makeid(),title,src:png(img,w,h),w,h,cuts:[],start:[]}
  }
  validateState(state,design);
  if('rear' in doc){
   const w=design.w||1024,h=design.h||1536,b=Math.round(Math.min(w,h)*.047);
   rear=await decodeBack(doc.rear,w,h,b);
   state.customBack=makeid();
   if(state.backStyle==='upload')state.backStyle=state.customBack
  }else check(state.backStyle!=='upload');
  // Decode in sequence to bound transient memory. Register nothing if a
  // later PNG is corrupt. validateState already checked all PNG headers.
  const images=[];
  for(const src of state.externals||[])images.push(await decodeImage(src.src,src.w,src.h,true));
  images.forEach((img,i)=>ExternalArt.register(state.externals[i],img));
  return {design,state,rear,title}
 }
 async function saveProject(title){
  if(!current||gesture||loading)return false;
  try{
   const doc=await pack(title),blob=new Blob([JSON.stringify(doc)],{type:'application/json'});
   if(blob.size>limit){toast('작업 파일이 96MB를 넘어 저장할 수 없어요.',3100);return false}
   const a=document.createElement('a'),url=URL.createObjectURL(blob);
   try{
    a.href=url;a.download=(doc.title.replace(/(?:\.sb)+$/i,'').trim()||'ShadowBox Sim')+'.SB';document.body.appendChild(a);a.click()
   }finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
   return true
  }catch{toast('작업 파일을 만들지 못했어요. 그림을 다시 확인해 주세요.',3000);return false}
 }
 async function open(data){
  if(!data||loading||gesture)return;
  try{
   if(data.name)check(/\.sb$/i.test(data.name));
   const {design,state,rear,title}=await unpack(data);
   const custom=MyArt.own(design);
   const note=custom?'내 그림을 새 도안으로 추가해요.':'이 도안의 작업대와 선반을 파일 내용으로 바꿔요. 연 직후 실행 취소로 이전 작업을 되돌릴 수 있어요.';
   const summary='레이어 '+state.layers.length+'개와 선반 조각 '+state.tray.length+'개를 불러와요. ';
   confirmBox('‘'+title+'’ 작업 파일을 열까요?',summary+note,'열기',async()=>{
    if(loading||gesture)return;
    let prior;
    if(!custom)try{
     prior=current===design?snapState():await readDraft(design.id)||starter(design);
     if(prior.externals?.length)await ExternalArt.prepare(prior)
    }
    catch{toast(draftError,5000);return}
    if(rear)Reverse.registerBack(state.customBack,rear);
    let saved=await openCard(design,state);
    if(saved===undefined||current!==design||S.layers[0]?.id!=='base')return;
    if(prior){undo.push(prior);byId('undo').disabled=false}
    try{
     if(rear)await file('back.'+state.customBack,png(rear,rear.width,rear.height));
     if(custom)await MyArt.remember(design);
     if(!db&&(rear||custom))saved=false
    }catch{saved=false}
    sound('glue');toast(saved?'작업 파일을 열었어요.':'이 작업은 현재 창에서만 유지돼요. 작업 파일을 다시 저장해 주세요.',2600)
   })
  }catch{
   show('작업 파일을 확인해 주세요','<p>'+(data.size>limit?'96MB 이하의 작업 파일을 선택해 주세요.':invalid)+'</p>')
  }
 }
 return Object.freeze({save:saveProject,open})
})();
