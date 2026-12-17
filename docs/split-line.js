'use strict';
const SplitLine = (() => {
  // Rasterize a zero-width blade on the links BETWEEN pixel centers.
  // Bits 1 and 2 respectively block traversal to the west and north.
  // A consistent subpixel bias breaks exact vertex ties on diagonals.
  function barrier(w,h,points) {
    const walls=new Uint8Array(w*h);
    for(let i=1;i<points.length;i++){
      const [x,y]=points[i-1], [u,v]=points[i];
      const dx=u-x,dy=v-y, a=x+.00001,b=y+.00003;
      const bottom=Math.min(h,Math.ceil(Math.max(b,b+dy)-.5));
      const right=Math.min(w,Math.ceil(Math.max(a,a+dx)-.5));
      for(let j=Math.max(0,Math.ceil(Math.min(b,b+dy)-.5));j<bottom;j++){
        const col=Math.floor(a+(j+.5-b)*dx/dy+.5);
        if(col>0&&col<w) walls[j*w+col]|=1;
      }
      for(let j=Math.max(0,Math.ceil(Math.min(a,a+dx)-.5));j<right;j++){
        const row=Math.floor(b+(j+.5-a)*dy/dx+.5);
        if(row>0&&row<h) walls[row*w+j]|=2;
      }
    }
    return walls;
  }

  // A line blocks links across the blade. A closed contour blocks links
  // between its inside and outside. Both use the same paper connectivity.
  function partition(tex,points) {
    if(!tex||!Array.isArray(points)||points.length<2||
       points.some(p=>!p||!Number.isFinite(p[0])||!Number.isFinite(p[1])))return null;
    const walls=barrier(tex.width,tex.height,points);
    if(!walls.some(Boolean))return null;
    return connected(tex,walls,null,false);
  }

  function regions(tex,parts,keepSelections=false) {
    if(!parts||parts.length!==2)return null;
    const w=tex.width,n=w*tex.height,side=new Uint8Array(n),walls=new Uint8Array(n);
    // Side 0 is the selected paper, side 1 the remainder.
    const runs=parts[1].runs;
    for(let j=0;j<runs.length;j+=2)side.fill(1,runs[j],runs[j]+runs[j+1]);
    for(let i=0;i<n;i++){
      if(i%w&&side[i]!==side[i-1])walls[i]|=1;
      if(i>=w&&side[i]!==side[i-w])walls[i]|=2;
    }
    return connected(tex,walls,side,keepSelections);
  }

  function primary(tex) {
    return connected(tex,new Uint8Array(tex.width*tex.height),null,false,true);
  }

  // Label opaque paper first. A translucent antialias fringe can belong to
  // an edge, but can't connect unrelated paper or become a standalone part.
  function connected(tex,walls,side,keepSelections,single=false) {
    const w=tex.width,h=tex.height,n=w*h;
    const pixels=tex.getContext('2d').getImageData(0,0,w,h).data;
    const id=new Int32Array(n),queue=new Int32Array(n),sizes=[0],sides=[0];
    let visible=0;
    for(let i=0;i<n;i++){
      const a=pixels[4*i+3];
      if(!a)continue;
      visible++;
      id[i]=a>=8?-1:-2;
    }
    let tail=0;
    function spread(from,limit=n) {
      for(let j=0;j<tail&&j<limit;j++){
        const i=queue[j],k=id[i],x=i%w;
        if(x&&!(walls[i]&1)&&id[i-1]===from){id[i-1]=k;queue[tail++]=i-1}
        if(x+1<w&&!(walls[i+1]&1)&&id[i+1]===from){id[i+1]=k;queue[tail++]=i+1}
        if(i>=w&&!(walls[i]&2)&&id[i-w]===from){id[i-w]=k;queue[tail++]=i-w}
        if(i+w<n&&!(walls[i+w]&2)&&id[i+w]===from){id[i+w]=k;queue[tail++]=i+w}
      }
    }
    for(let i=0;i<n;i++)if(id[i]===-1){
      queue[0]=i;tail=1;id[i]=sizes.length;
      spread(-1);sizes.push(tail);sides.push(side?side[i]:0);
    }
    if(sizes.length<(single?2:3))return null;
    const owner=new Uint8Array(sizes.length);
    if(side||single){
      // Closed cuts keep exactly one connected core on each side. Separate
      // intentional regions in a multi-select mask survive dust removal.
      const best=single?[0]:[0,0];
      for(let k=1;k<sizes.length;k++){
        const t=sides[k];
        if(sizes[k]>sizes[best[t]])best[t]=k;
        if(keepSelections&&sizes[k]>=32)owner[k]=t+1;
      }
      if(best.some(k=>!k))return null;
      best.forEach((k,t)=>{owner[k]=t+1});
    }else{
      // A stroke must actually sever paper. Existing detached islands are
      // ineligible even if the blade passes through the gap between them.
      const cut=new Uint8Array(sizes.length);
      for(let i=0;i<n;i++)if(walls[i]&&id[i]>0){
        if((walls[i]&1)&&id[i-1]>0&&id[i-1]!==id[i])cut[id[i]]=cut[id[i-1]]=1;
        if((walls[i]&2)&&id[i-w]>0&&id[i-w]!==id[i])cut[id[i]]=cut[id[i-w]]=1;
      }
      let first=0,second=0;
      for(let k=1;k<sizes.length;k++)if(cut[k]){
        if(sizes[k]>sizes[first]){second=first;first=k}
        else if(sizes[k]>sizes[second])second=k;
      }
      if(!second)return null;
      owner[first]=1;owner[second]=2;
    }
    const parts=Array.from({length:single?1:2},()=>({runs:[],area:0,core:0}));
    for(let k=1;k<sizes.length;k++)if(owner[k])parts[owner[k]-1].core+=sizes[k];
    // Only restore weak edge pixels that touch real paper. Never assign
    // an unknown label or a discarded island to the first item by default.
    tail=0;
    for(let i=0;i<n;i++)if(id[i]>0&&
      (id[i-1]===-2||id[i+1]===-2||id[i-w]===-2||id[i+w]===-2))queue[tail++]=i;
    spread(-2,tail);
    for(let i=0;i<n;){
      const k=owner[id[i]];
      if(!k){i++;continue}
      const start=i,limit=i-i%w+w;
      while(++i<limit&&owner[id[i]]===k){}
      parts[k-1].runs.push(start,i-start);
      parts[k-1].area+=i-start;
    }
    parts.discarded=visible-parts.reduce((sum,p)=>sum+p.area,0);
    return parts;
  }
  return Object.freeze({partition,regions,primary});
})();
