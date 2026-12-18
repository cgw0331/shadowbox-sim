'use strict';
// A fragment stores its own immutable outline in design coordinates. The mask
// is run-length encoded so that repeated cuts do not duplicate full images.
const Recut=(()=>{
 function alphaOf(c){return c.getContext('2d').getImageData(0,0,c.width,c.height).data}
 function splitMask(tex,mask,invert=false,threshold=invert?1:128){
  const pix=alphaOf(tex),sel=alphaOf(mask),w=tex.width,n=w*tex.height;
  const pieces=[{runs:[],area:0},{runs:[],area:0}];
  for(let i=0;i<n;){
   if(!pix[i*4+3]){i++;continue}
   let start=i,end=i-i%w+w,k=sel[i*4+3]>=threshold;
   while(++i<end&&pix[i*4+3]&&(sel[i*4+3]>=threshold)===k){}
   let piece=pieces[k!==invert?0:1];
   piece.runs.push(start,i-start);piece.area+=i-start
  }
  return pieces
 }
 function byPath(m,path,outline=false){
  let c=surface(m.w,m.h),g=c.getContext('2d');g.translate(-m.x,-m.y);g.fill(path,outline?'nonzero':'evenodd');
  return splitMask(m.tex,c,false,outline?1:128)
 }
 function byOutline(m,path,x,y){
  const [u,v]=[x-m.x,y-m.y];
  if(!Pieces.pick(m.tex,u,v))return null;
  if(path&&path!==m.path){
   const out=byPath(m,path,true);
   // An antialiased outline alone must never become a second piece.
   const data=alphaOf(m.tex);
   if(out.every(({runs})=>{
    let solid=0;
    for(let k=0;k<runs.length;k+=2)for(let i=runs[k];i<runs[k]+runs[k+1];i++){
     if(data[i*4+3]>=128&&++solid>=8)return true
    }
    return false
   }))return out
  }
  if(!Pieces.disconnect(m.tex,u,v))return null;
  const rest=Pieces.raster(m.tex,[{mode:'erasePart',points:[[u,v]]}]);
  return splitMask(m.tex,rest,true)
 }
 function byStroke(m,pts,closed){
  const local=pts.map(([x,y])=>[x-m.x,y-m.y]);
  if(!closed)return SplitLine.partition(m.tex,local);
  const path=new Path2D();
  pts.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y));path.closePath();
  return SplitLine.regions(m.tex,byPath(m,path))
 }
 function encode(alpha){
  let chars='';
  for(let i=0;i<alpha.length;){
   const value=alpha[i],start=i;
   while(++i<alpha.length&&alpha[i]===value){}
   chars+=String.fromCharCode(value);
   let n=i-start;while(n>=128){chars+=String.fromCharCode((n&127)|128);n>>>=7}
   chars+=String.fromCharCode(n)
  }
  return btoa(chars)
 }
 function decode(data,rgba,index=3,stride=4){
  const raw=atob(data);
  for(let i=0;i<raw.length;){
   const value=raw.charCodeAt(i++);let n=0,shift=0,chunk;
   do{chunk=raw.charCodeAt(i++);n|=(chunk&127)<<shift;shift+=7}while(chunk&128);
   for(let j=0;j<n;j++,index+=stride)rgba[index]=value
  }
 }
 // Capture the parent's actual relief, including the pressure at its old
 // edges. Replaying a perimeter operation would flatten every new cut too.
 function imprint(field,x,y,w,h,flex){
  field=field.uncompressed||field;
  const {cols,rows,dx,dy}=field;
  const left=Math.floor(x/dx),up=Math.floor(y/dy);
  const width=Math.min(cols-1,Math.ceil((x+w)/dx))-left+1;
  const height=Math.min(rows-1,Math.ceil((y+h)/dy))-up+1;
  const low=new Uint8Array(width*height),high=new Uint8Array(width*height);
  const faces=field.frontLoss?new Uint8Array(width*height):null;
  const flexLow=flex&&new Uint8Array(low.length),flexHigh=flex&&new Uint8Array(low.length);
  let used=false,bent=false;
  for(let j=0,k=0;j<height;j++)for(let i=0;i<width;i++,k++){
   const q=(j+up)*cols+i+left;
   const z=Math.max(-1024,Math.min(1023,Math.round((field.top[q]-(field.curl?.[q]||0))*16)));
   const p=Math.round(field.press[q]*31);
   if(faces&&p)faces[k]=Math.round(255*Math.min(1,field.frontLoss[q]/field.press[q]));
   if(z||p)used=true;
   low[k]=z&255;high[k]=((z>>8)&7)|(p<<3);
   if(flex){
    const v=Math.round(flex[q]*16);
    if(v)bent=true;
    flexLow[k]=v&255;flexHigh[k]=(v>>8)&255
   }
  }
  if(used||bent)return {dx,dy,width,height,x:x-left*dx,y:y-up*dy,low:encode(low),high:encode(high),
   ...(faces?{faces:encode(faces)}:{}),...(bent?{flex:{low:encode(flexLow),high:encode(flexHigh)}}:{})}
 }
 function unpack(saved){
  if(!saved)return;
  const n=saved.width*saved.height;
  const low=new Uint8Array(n),high=new Uint8Array(n);
  decode(saved.low,low,0,1);decode(saved.high,high,0,1);
  const top=new Float32Array(n),press=new Float32Array(n);
  for(let i=0;i<n;i++){
   const z=low[i]|((high[i]&7)<<8);
   top[i]=(z>=1024?z-2048:z)/16;press[i]=(high[i]>>3)/31
  }
  const seed={...saved,top,press};
  if(saved.faces){
   const faces=new Uint8Array(n);seed.frontLoss=new Float32Array(n);
   decode(saved.faces,faces,0,1);
   for(let i=0;i<n;i++)seed.frontLoss[i]=press[i]*faces[i]/255
  }
  if(saved.flex){
   decode(saved.flex.low,low,0,1);decode(saved.flex.high,high,0,1);
   seed.flex=new Float32Array(n);
   for(let i=0;i<n;i++){
    const v=low[i]|(high[i]<<8);
    seed.flex[i]=(v>=32768?v-65536:v)/16
   }
  }
  return seed
 }
 // A cut through a bend can leave the controlling point on the other
 // half. Keep that half's shape without authoring pins in empty space.
 // Sample the same source triangles as the pressure grid, independently
 // of emboss so that flattening one effect never clears the other.
 function applyFlex(grid,seed){
  const {cols,rows,dx,dy,top}=grid,{width:w,height:h,flex}=seed;
  for(let y=0,i=0;y<rows;y++)for(let x=0;x<cols;x++,i++){
   const u=Math.min(w-1,Math.max(0,(x*dx+seed.x)/seed.dx)),v=Math.min(h-1,Math.max(0,(y*dy+seed.y)/seed.dy));
   const a=Math.min(w-2,Math.floor(u)),b=Math.min(h-2,Math.floor(v)),p=a+b*w;
   const fx=u-a,fy=v-b,t=fx+fy>1;
   const b1=t?1-fy:fx,c1=t?1-fx:fy,k=t?p+w+1:p;
   const z=flex[k]*(1-b1-c1)+flex[p+1]*b1+flex[p+w]*c1;
   top[i]=Math.max(-95,Math.min(95,top[i]+z))
  }
 }
 function original(fragment,art,W,H,b,originX=0,originY=0){
  const {x,y,w,h,data,frame}=fragment;
  const tex=surface(w,h),c=tex.getContext('2d');
  if(frame){
   const d=MatFrame.pad(W,H,b,frame);
   c.drawImage(MatFrame.make(art,W,H,b,frame),-x-d,-y-d)
  }
  else c.drawImage(art,originX-x,originY-y,W,H);
  const pixels=c.getImageData(0,0,w,h);
  decode(data,pixels.data);c.putImageData(pixels,0,0);
  return {tex,x,y,w,h,seed:unpack(fragment.relief)}
 }
 function children(l,m,parts,number){
  const pixels=alphaOf(m.tex);
  return parts.map(({runs})=>{
   let x0=m.w,y0=m.h,x1=0,y1=0;
   for(let k=0;k<runs.length;k+=2){
    let i=runs[k],x=i%m.w,y=Math.floor(i/m.w);
    x0=Math.min(x,x0);x1=Math.max(x+runs[k+1],x1);y0=Math.min(y,y0);y1=Math.max(y+1,y1)
   }
   const w=x1-x0,h=y1-y0,alpha=new Uint8Array(w*h);
   for(let k=0;k<runs.length;k+=2){
    const start=runs[k],offset=(Math.floor(start/m.w)-y0)*w+start%m.w-x0;
    for(let j=0;j<runs[k+1];j++)alpha[offset+j]=pixels[(start+j)*4+3]
   }
   const fragment={x:m.x+x0,y:m.y+y0,w,h,data:encode(alpha),frame:l.frame||l.fragment?.frame};
   const contains=([x,y])=>{
    const u=Math.floor(x)-x0,v=Math.floor(y)-y0;
    return u>=0&&u<w&&v>=0&&v<h&&!!alpha[v*w+u]
   };
   const detached=[];
   const offset=op=>({...op,points:op.points.map(([x,y])=>[x-x0,y-y0]),
    ...(op.rubs?{rubs:op.rubs.map(offset)}:{}),
    ...(op.refine?{refine:op.refine.map(offset)}:{}),
    ...(op.mask?{mask:{...op.mask,x:op.mask.x-x0,y:op.mask.y-y0}}:{})});
   // A cut can cross a selected lock or a restored tab. Limit each editable
   // stencil to its own half, including holes shared by the bounding boxes.
   function clipMask(mask){
    const x=mask.x-x0,y=mask.y-y0;
    const u0=Math.max(0,x),v0=Math.max(0,y),u1=Math.min(w,x+mask.w),v1=Math.min(h,y+mask.h);
    if(u0>=u1||v0>=v1)return;
    const pixels=new Uint8Array(mask.w*mask.h);decode(mask.data,pixels,0,1);
    let left=u1,top=v1,right=u0,bottom=v0;
    for(let v=v0;v<v1;v++)for(let u=u0;u<u1;u++){
     const i=(v-y)*mask.w+u-x;
     if(!alpha[v*w+u])pixels[i]=0;
     if(!pixels[i])continue;
     left=Math.min(left,u);top=Math.min(top,v);right=Math.max(right,u+1);bottom=Math.max(bottom,v+1)
    }
    if(left>=right)return;
    const width=right-left,height=bottom-top,crop=new Uint8Array(width*height);
    for(let v=top;v<bottom;v++){
     const i=(v-y)*mask.w+left-x;
     crop.set(pixels.subarray(i,i+width),(v-top)*width)
    }
    return {x:left,y:top,w:width,h:height,data:encode(crop)}
   }
   // Legacy radial bends still affect both halves. A connected bend
   // stays editable only on the sheet carrying all of its handles.
   const reachesChild=op=>{
    if(op.mode==='tuck'){
     const [[a,b],[x,y]]=op.points,r=op.radius;
     if(Math.min(a,x)-r<x1&&Math.max(a,x)+r>x0&&Math.min(b,y)-r<y1&&Math.max(b,y)+r>y0)return true;
     // A painted extension may be the only part of the crossing left.
     return op.refine?.some(s=>s.under&&s.points.some(([u,v],i)=>{
      const [p,q]=s.points[i?i-1:0];
      return Math.min(p,u)-s.radius<x1&&Math.max(p,u)+s.radius>x0&&Math.min(q,v)-s.radius<y1&&Math.max(q,v)+s.radius>y0
     }))
    }
    if(op.mode!=='bend')return ['paint','unpaint','curl'].includes(op.mode);
    if(op.flex){
     if(op.points.every(contains))return true;
     detached.push(op);return false
    }
    const [x,y]=op.points[0],r=op.radius;
    if(x+r<=x0||x-r>=x1||y+r<=y0||y-r>=y1)return false;
    for(let k=0;k<runs.length;k+=2){
     const u=runs[k]%m.w,v=Math.floor(runs[k]/m.w);
     const dx=Math.max(0,u-x,x-u-runs[k+1]),dy=Math.max(0,v-y,y-v-1);
     if(dx*dx+dy*dy<r*r)return true
    }
    return false
   };
   const ops=[];
   for(const op of l.ops||[]){
    if(!op.region){
     if(reachesChild(op))ops.push(offset(op));
     continue
    }
    const region=clipMask(op.region);if(!region)continue;
    const next=offset(op);next.region=region;
    if(op.mask){
     const release=clipMask(op.mask);
     if(release)next.mask=release;else delete next.mask
    }
    ops.push(next)
   }
   let field=m.field,flex;
   if(m.seed?.flex||detached.length){
    field||=EdgeField.build(m.tex);
    const frozen={...field,top:new Float32Array(field.top.length)};
    if(m.seed?.flex)applyFlex(frozen,m.seed);
    for(const op of detached)PaperCurve.apply(frozen,op,m.tex);
    flex=frozen.top
   }
   if(field)fragment.relief=imprint(field,x0,y0,w,h,flex);
   const backOps=l.backOps?.map(offset);
   // Varnish is in paper coordinates. Rebase it just like painted strokes.
   const glaze=l.glaze?.map(op=>({...op,points:op.points.map(([x,y])=>[x-x0,y-y0])}));
   const rootName=l.rootName||l.name;
   const index=number++;
   return {id:makeid(),rev:makeid(),part:l.part,...(l.external?{external:l.external}:{}),rootName,...(l.named?{named:true}:{}),name:index+' · '+rootName,
    index,fragment,ops,backOps,glaze,...(l.stock?{stock:true}:{}),edgeInk:l.edgeInk,
    edgeMatch:l.edgeMatch,edgeSupports:l.edgeSupports,edgeStrokes:l.edgeStrokes?.map(offset),x:l.x,y:l.y,gap:l.gap,bond:l.bond,resin:l.resin,hidden:false}
  })
 }
 return {encode,decode,applyFlex,original,children,byStroke,byOutline}
})();

function splitPiece(parts,keepFirst=tool==='free'&&splitMode==='line',onCut=null,saveBoth=false){
 const l=Assembly.pick()||(cuttingPaper()&&editingBase()?S.layers[0]:null);if(!l)return;
 const grouped=Assembly.editing(),whole=!grouped&&isTray(l);
 if(parts&&tool!=='free'&&!saveBoth)parts=SplitLine.regions(S.sprite(l).tex,parts,!isTray());
 const useful=parts||[];
 const minimum=isTray()?1:tool==='free'?Math.min(32,Math.max(8,Math.floor(useful.reduce((sum,p)=>sum+p.area,0)/3000))):8;
 if(useful.length!==2||useful.some(p=>(p.core??p.area)<minimum)){
  toast(tool==='cut'?'이곳은 자유 재단으로 나눠 보세요.':splitMode==='line'?'한쪽 끝에서 반대쪽 끝까지 그어 주세요.':'조각의 일부만 둘러 그려 주세요.',2200);return
 }
 if(!saveBoth&&(isTray()||cuttingPaper())){ShelfTrim.offer(l,useful,onCut,keepFirst);return}
 if(l.id==='base')return;
 if(Assembly.all().length-1+useful.length>(current?.pieceLimit||32)+1){toast('선반에 자리가 부족해요. 조각은 그대로 뒀어요.');return}
 const start=1+Math.max(0,...Assembly.all().map(p=>p.index||0));
 const kids=Recut.children(l,S.sprite(l),useful,start);
 // The retained half replaces its parent, including as a named receiver
 // of a crossing, a tape anchor or a gravity hold. Offcuts get fresh IDs.
 kids[keepFirst?0:1].id=l.id;
 if(onCut)kids.forEach(onCut);
 edit(()=>{
  cancelPoints();S.focusUntil=0;S.anim=null;S.pour=null;
  if(grouped){
   const keep=keepFirst?kids.shift():kids.pop();
   for(const k of ['plane','rim','fromBase','forceTop','tapedTo','tapeLift','conform'])if(k in l)keep[k]=l[k];
   if(l.groupName)keep.groupName=l.groupName;
   if(l===S.solo){
    keep.attached=l.attached;
    const list=isTray(l)?S.tray:S.layers;
    list.splice(list.indexOf(l),1,keep);
    if(selected===l.id)selected=keep.id;
    if(trayPick===l.id)trayPick=keep.id;
    S.solo=keep
   }else{
    const sub=S.solo.attached;
    sub.splice(sub.indexOf(l),1,keep)
   }
   if(l.tapedTo)kids.forEach(Tape.clear);
   S.joint=keep.id;S.tray.unshift(...kids);tool='move';S.home();return
  }
  if(whole){S.tray.splice(S.tray.indexOf(l),1);if(!keepFirst)kids.reverse()}
  else{
   const keep=keepFirst?kids.shift():kids.pop();
   for(const k of ['plane','rim','fromBase','forceTop','tapedTo','tapeLift','conform'])if(k in l)keep[k]=l[k];
   S.layers.splice(S.layers.indexOf(l),1,keep);selected=keep.id
  }
  if(l.tapedTo)kids.forEach(Tape.clear);
  S.tray.unshift(...kids);S.solo=kids[0];trayPick=S.joint=S.solo.id;
  S.home()
 });
 newInTray();sound('cut');
 const note=grouped?'떼어 낸 조각을 선반에 뒀어요.':whole?'두 조각으로 나눠 선반에 뒀어요.':'한 조각은 선반에, 나머지는 카드에 뒀어요.';
 toast(parts.discarded>=8?'두 조각을 남기고 파편을 정리했어요. · Ctrl/⌘ Z로 복구':note,parts.discarded>=8?2500:1800)
}
