'use strict';
// Build connected regions on a bounded grid. Sort adjacent colours into
// 256 cost buckets to avoid sorting millions of objects. Regions merge when
// the boundary contrast is below both of their internal variation limits.
const LocalParts=(()=>{
 function analyze(rgba,w,h,detail=50){
  const s=Math.max(1,Math.ceil(Math.max(w,h)/560)),W=Math.ceil(w/s),H=Math.ceil(h/s),n=W*H;
  const col=new Uint8Array(n*4),parent=new Int32Array(n),area=new Int32Array(n),limit=new Float32Array(n);
  const scale=90+2100*(1-detail/100)**2,min=Math.max(5,Math.floor(n*(.00004+.0004*(1-detail/100)**2)));
  const heads=new Int32Array(256).fill(-1),next=new Int32Array(2*n);
  function edge(i,j,e){
   const a=i*4,b=j*4;
   if(!col[b+3])return;
   const cost=Math.max(Math.abs(col[a]-col[b]),Math.abs(col[a+1]-col[b+1]),Math.abs(col[a+2]-col[b+2]));
   next[e]=heads[cost];heads[cost]=e
  }
  for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++){
   let r=0,g=0,b=0,c=0;
   for(let v=y*s;v<Math.min(h,(y+1)*s);v++)for(let u=x*s;u<Math.min(w,(x+1)*s);u++){
    const p=4*(v*w+u);
    if(rgba[p+3]<16)continue;
    r+=rgba[p];g+=rgba[p+1];b+=rgba[p+2];c++
   }
   if(!c)continue;
   col[i*4]=r/c;col[i*4+1]=g/c;col[i*4+2]=b/c;col[i*4+3]=255;
   parent[i]=i;area[i]=1;limit[i]=scale;
   if(x)edge(i,i-1,2*i);
   if(y)edge(i,i-W,2*i+1)
  }
  function find(i){
   while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
   return i
  }
  // Absorb isolated antialiasing fragments into their closest neighbours.
  for(let pass=0;pass<2;pass++)for(let cost=0;cost<256;cost++){
   for(let e=heads[cost];e!==-1;e=next[e]){
    const i=e>>1;
    let a=find(i),b=find(i-(e&1?W:1));
    if(a===b)continue;
    if(area[b]>area[a]){const t=a;a=b;b=t}
    if(pass?area[b]>=min:cost>limit[a]||cost>limit[b])continue;
    parent[b]=a;area[a]+=area[b];limit[a]=cost+scale/area[a]
   }
  }
  const stats=new Map();
  for(let i=0;i<n;i++)if(area[i]){
   const root=parent[i]=find(i);
   if(area[root]<min)continue;
   let item=stats.get(root);
   if(!item){item={root,area:area[root],x:W,y:H,right:0,bottom:0,r:0,g:0,b:0,rim:0};stats.set(root,item)}
   const x=i%W,y=Math.floor(i/W);
   item.x=Math.min(x,item.x);item.y=Math.min(y,item.y);item.right=Math.max(x+1,item.right);item.bottom=Math.max(y+1,item.bottom);
   item.r+=col[4*i];item.g+=col[4*i+1];item.b+=col[4*i+2];
   if(!x||!y||x===W-1||y===H-1)item.rim++
  }
  const candidates=[];
  for(const a of stats.values()){
   // Exclude the typical solid backdrop around a drawing.
   if(a.rim>1.25*(W+H)||a.area>n*.94)continue;
   const fill=a.area/((a.right-a.x)*(a.bottom-a.y));
   // Thin two-colour fringe strips are rarely useful individual parts.
   if(fill<.045||Math.min(a.right-a.x,a.bottom-a.y)<3||a.area<Math.max(50,min*4)&&fill<.35)continue;
   const offset=Math.hypot((a.right+a.x)/W-1,(a.bottom+a.y)/H-1);
   a.score=Math.pow(a.area,.42)*(.4+.6*fill)*(1.2-.45*offset)*(a.rim?.64:1);
   a.rgb=[a.r,a.g,a.b].map(v=>Math.round(v/a.area));
   candidates.push(a)
  }
  const best=candidates.sort((a,b)=>b.score-a.score).slice(0,18);
  const tags=new Uint8Array(n);
  const result=best.map((item,i)=>{
   tags[item.root]=i+1;
   return {x:w,y:h,w:0,h:0,area:0,rgb:item.rgb}
  });
  // Resolve mixed downsampled cells against the original pixels before
  // masking. Keep just one contiguous component per suggestion.
  const labels=new Uint8Array(w*h);
  for(let y=0,p=0;y<h;y++)for(let x=0;x<w;x++,p++){
   if(rgba[p*4+3]<8)continue;
   const u=(x/s)|0,v=(y/s)|0,i=v*W+u;
   let tag=area[i]?tags[parent[i]]:0;
   if(s>1){
    const a=u+(x%s<(s-1)/2?-1:1),b=v+(y%s<(s-1)/2?-1:1);
    let low=Infinity;
    for(let k=0;k<4;k++){
     const X=k&1?a:u,Y=k&2?b:v;
     if(X<0||X>=W||Y<0||Y>=H)continue;
     const t=Y*W+X;
     if(!area[t])continue;
     const err=Math.abs(col[4*t]-rgba[4*p])+Math.abs(col[4*t+1]-rgba[4*p+1])+Math.abs(col[4*t+2]-rgba[4*p+2])+(k?12:0);
     if(err<low){low=err;tag=tags[parent[t]]}
    }
   }
   labels[p]=tag
  }
  const queue=new Int32Array(w*h),owner=new Uint8Array(w*h);
  for(let i=0;i<labels.length;i++)if(labels[i]&&!owner[i]){
   const tag=labels[i],a=result[tag-1];
   let length=1;queue[0]=i;owner[i]=1;
   for(let k=0;k<length;k++){
    const p=queue[k],x=p%w;
    for(let d=0;d<4;d++){
     const t=d===0?(x?p-1:-1):d===1?(x+1<w?p+1:-1):d===2?p-w:p+w;
     if(labels[t]===tag&&!owner[t]){owner[t]=1;queue[length++]=t}
    }
   }
   if(length>a.area){
    if(a.pixels)for(const p of a.pixels)labels[p]=0;
    a.area=length;a.pixels=queue.slice(0,length)
   }else for(let k=0;k<length;k++)labels[queue[k]]=0
  }
  const items=[];
  for(const a of result){
   if(a.area<8){if(a.pixels)for(const p of a.pixels)labels[p]=0;continue}
   for(const p of a.pixels){
    const x=p%w,y=(p/w)|0;
    a.x=Math.min(a.x,x);a.y=Math.min(a.y,y);a.w=Math.max(a.w,x+1);a.h=Math.max(a.h,y+1);
    labels[p]=items.length+1
   }
   a.w-=a.x;a.h-=a.y;
   if(Math.min(a.w,a.h)<3||a.area<Math.max(30,min*s*s*4)&&a.area<.28*a.w*a.h){
    for(const p of a.pixels)labels[p]=0;
    continue
   }
   delete a.pixels;items.push(a)
  }
  return {items,labels,
   pick(x,y){return x>=0&&y>=0&&x<w&&y<h?labels[(y|0)*w+(x|0)]-1:-1},
   mask(i){
    const a=items[i],out=new Uint8Array(w*h);
    if(a)for(let y=a.y;y<a.y+a.h;y++)for(let p=w*y+a.x,end=p+a.w;p<end;p++)if(labels[p]===i+1)out[p]=255;
    return out
   }
  }
 }
 return {analyze}
})();

const PartGallery=(()=>{
 function prepare(src,detail){
  const {w,h,rgba}=src;
  const found=LocalParts.analyze(rgba,w,h,detail);
  const {items,labels}=found;
  const thumbnails=items.map(({x,y,w:width,h:height},i)=>{
   const side=142,s=Math.min(side/width,side/height);
   const thumb=surface(side,side),ctx=thumb.getContext('2d'),im=ctx.createImageData(side,side);
   for(let a=0;a<side;a++)for(let b=0;b<side;b++){
    const u=Math.floor((b+.5-side/2)/s+width/2),v=Math.floor((a+.5-side/2)/s+height/2);
    if(u<0||v<0||u>=width||v>=height)continue;
    const p=(y+v)*w+x+u;if(labels[p]!==i+1)continue;
    const j=4*(a*side+b),k=4*p;
    im.data[j]=rgba[k];im.data[j+1]=rgba[k+1];im.data[j+2]=rgba[k+2];im.data[j+3]=rgba[k+3]
   }
   ctx.putImageData(im,0,0);return thumb
  });
  const factor=Math.min(1,890/Math.max(w,h)),W=Math.max(1,Math.round(w*factor)),H=Math.max(1,Math.round(h*factor));
  const overlay=surface(W,H),g=overlay.getContext('2d'),im=g.createImageData(W,H),a=im.data;
  const map=new Uint8Array(W*H),edge=new Uint8Array(W*H),visible=new Uint8Array(W*H);
  for(let y=0,p=0;y<H;y++)for(let x=0;x<W;x++,p++){
   const k=Math.floor((y+.5)*h/H)*w+Math.floor((x+.5)*w/W);
   map[p]=labels[k];visible[p]=rgba[k*4+3]
  }
  for(let p=0;p<map.length;p++)if(map[p]){
   const k=map[p];
   if(p%W===0||p%W===W-1||map[p-1]!==k||map[p+1]!==k||map[p-W]!==k||map[p+W]!==k)edge[p]=1
  }
  let last=null,hover=-1;
  function shade(chosen,focus){
   if(last===chosen&&hover===focus)return overlay;
   last=chosen;hover=focus;
   const picked=new Uint8Array(19);for(const i of chosen)picked[i+1]=1;
   for(let p=0,i=0;p<map.length;p++,i+=4){
    const tag=map[p],hot=tag&&tag===focus+1,on=picked[tag],line=edge[p];
    if(hot||on){
     a[i]=hot?255:92;a[i+1]=hot?210:254;a[i+2]=hot?92:182;a[i+3]=line?255:hot?110:88
    }else if(line){
     a[i]=255;a[i+1]=242;a[i+2]=177;a[i+3]=220
    }else{
     a[i]=8;a[i+1]=40;a[i+2]=38;a[i+3]=tag?0:visible[p]*.45
    }
   }
   g.putImageData(im,0,0);return overlay
  }
  function separate(chosen){
   const lookup=[];
   const parts=chosen.map(i=>lookup[i+1]={runs:[],area:items[i].area});
   for(let j=0;j<labels.length;){
    const start=j,tag=labels[j],end=j-j%w+w;
    while(++j<end&&labels[j]===tag){}
    if(lookup[tag])lookup[tag].runs.push(start,j-start)
   }
   return parts
  }
  return {...found,detail,thumbnails,shade,separate}
 }
 return {prepare}
})();
