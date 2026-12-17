'use strict';
// Closed-background matting for flat artwork, seeded geodesic segmentation
// for textured images. All work stays in the current browser.
const Subject=(()=>{
  const clamp=(x,l,h)=>x<l?l:x>h?h:x;
  const diff=(r,g,b)=>.29*r*r+.53*g*g+.18*b*b;
  function prepare(rgba,w,h){
    const n=w*h,s=Math.max(1,Math.ceil(Math.max(w,h)/320)),W=Math.ceil(w/s),H=Math.ceil(h/s),N=W*H;
    const a=new Float32Array(N*3),cnt=new Uint16Array(N),hist=new Map();
    let clear=0,total=0;
    for(let y=0,i=0;y<h;y++){
      const row=Math.floor(y/s)*W;
      for(let x=0;x<w;x++,i+=4){
        const j=row+Math.floor(x/s),k=3*j;
        const edge=x===0||x===w-1||y===0||y===h-1;
        if(edge)total++;
        if(rgba[i+3]<16){if(edge)clear++;continue}
        const r=rgba[i],g=rgba[i+1],b=rgba[i+2];
        cnt[j]++;a[k]+=r;a[k+1]+=g;a[k+2]+=b;
        if(edge){
          const key=(r>>4)*256+(g>>4)*16+(b>>4);
          let c=hist.get(key);if(!c){c=[0,0,0,0];hist.set(key,c)}
          c[0]+=r;c[1]+=g;c[2]+=b;c[3]++;
        }
      }
    }
    const bins=Array.from(hist.values()).sort((p,q)=>q[3]-p[3]).map(c=>[c[0]/c[3],c[1]/c[3],c[2]/c[3],c[3]]);
    const bg=bins[0]||[0,0,0];let dominant=0;
    for(const c of bins)if(diff(c[0]-bg[0],c[1]-bg[1],c[2]-bg[2])<15*15)dominant+=c[3];
    const flat=clear>total*.78?'alpha':dominant>total*.68?'solid':null;
    const data={rgba,w,h,n,bg,flat,s,W,H,N,a,cnt};
    if(flat)return data;
    const right=new Float32Array(N),down=new Float32Array(N),novel=new Float32Array(N);
    const palette=bins.slice(0,44);
    function cost(i,j){
      if(!cnt[i]||!cnt[j])return 400;
      i*=3;j*=3;
      return .8+32*(1-1/(1+.00034*diff(a[i]-a[j],a[i+1]-a[j+1],a[i+2]-a[j+2])));
    }
    for(let j=0,k=0;j<N;j++,k+=3){
      if(!cnt[j])continue;
      a[k]/=cnt[j];a[k+1]/=cnt[j];a[k+2]/=cnt[j];
      let d=1e5;
      for(let p=0;p<palette.length;p++){
        const b=palette[p];d=Math.min(d,diff(a[k]-b[0],a[k+1]-b[1],a[k+2]-b[2])+p*12);
      }
      novel[j]=Math.min(2.5,Math.sqrt(d)/25);
      if(j%W)right[j-1]=cost(j,j-1);
      if(j>=W)down[j-W]=cost(j,j-W);
    }
    return Object.assign(data,{right,down,novel});
  }
  function geodesic(d,seeds,wall){
    const {N,W,H,s,right,down,cnt}=d,dist=new Float32Array(N);
    dist.fill(1e8);
    if(wall)for(let i=0;i<N;i++)if(i<W||i>=N-W||i%W===0||i%W===W-1||!cnt[i])dist[i]=0;
    for(const [x,y] of seeds)dist[Math.floor(y/s)*W+Math.floor(x/s)]=0;
    // Paired forward/reverse sweeps approximate least-cost distances while
    // charging much more for crossing contrast boundaries than flat paper.
    for(let pass=0;pass<6;pass++){
      const step=pass&1?-1:1,prev=step*W;
      for(let y=0,i=step>0?0:N-1;y<H;y++)for(let x=0;x<W;x++,i+=step){
        if(!cnt[i])continue;
        let a=dist[i];
        if(x)a=Math.min(a,dist[i-step]+right[step>0?i-1:i]);
        if(y)a=Math.min(a,dist[i-prev]+down[step>0?i-W:i]);
        dist[i]=a;
      }
    }
    return dist;
  }
  function natural(d,mask,t,pos,neg){
    const {W,H,N,w,h,s,rgba,a,cnt,novel,right,down}=d;
    const fg=geodesic(d,pos,false),bg=geodesic(d,neg,true);
    let score=new Float32Array(N),next=new Float32Array(N);
    const lower=.52+(t-45)/39;
    for(let i=0;i<N;i++){
      const prior=clamp(.95*(novel[i]-.86),-.95,1.45);
      score[i]=cnt[i]?clamp(Math.log((bg[i]+3)/(fg[i]+3))+prior+lower,-3,3):-4;
    }

    // Fit local foreground and background appearance from the confident
    // regions, then use their color likelihood to tighten ambiguous borders.
    const bin=new Uint16Array(N),fore=new Float32Array(4096),back=new Float32Array(4096);
    for(let i=0;i<N;i++){
      if(!cnt[i])continue;
      const k=(a[i*3]>>4)*256+(a[i*3+1]>>4)*16+(a[i*3+2]>>4);
      bin[i]=k;
      const weight=Math.min(1,score[i]*score[i]),hist=score[i]>0?fore:back;
      hist[k]+=weight;
      if(k>=256)hist[k-256]+=.22*weight;
      if(k<3840)hist[k+256]+=.22*weight;
      if(k&240)hist[k-16]+=.22*weight;
      if((k&240)!==240)hist[k+16]+=.22*weight;
      if(k&15)hist[k-1]+=.22*weight;
      if((k&15)!==15)hist[k+1]+=.22*weight;
    }
    for(let i=0;i<N;i++){
      const k=bin[i];score[i]+=clamp(.32*Math.log((fore[k]+2)/(back[k]+2)),-.8,.8)
    }
    // Extra clicks constrain the local solution, even when foreground and
    // background share a color. Smooth only across weak neighboring edges.
    const locks=new Int8Array(N);
    for(let sign of [1,-1])for(const [x,y] of sign>0?pos:neg){
      const k=Math.floor(y/s)*W+Math.floor(x/s);
      locks[k]=sign;score[k]=sign*5;
    }
    for(let pass=0;pass<5;pass++){
      for(let i=0;i<N;i++){
        if(locks[i]||!cnt[i]){next[i]=score[i];continue}
        let v=score[i],z=1;
        const x=i%W;
        if(x){const wt=1/right[i-1];if(wt<2){z+=wt;v+=score[i-1]*wt}}
        if(x<W-1){const wt=1/right[i];if(wt<2){z+=wt;v+=score[i+1]*wt}}
        if(i>=W){const wt=1/down[i-W];if(wt<2){z+=wt;v+=score[i-W]*wt}}
        if(i<N-W){const wt=1/down[i];if(wt<2){z+=wt;v+=score[i+W]*wt}}
        next[i]=v/z;
      }
      [next,score]=[score,next];
    }

    // Preserve tiny painted details such as eyes or glints that match the
    // backdrop. Large openings and explicit exclusions are left intact.
    const seen=new Uint8Array(N),queue=new Int32Array(N);
    for(let k=0;k<N;k++){
      if(seen[k]||score[k]>0)continue;
      let count=1,exposed=false;queue[0]=k;seen[k]=1;
      for(let i=0;i<count;i++){
        const p=queue[i],x=p%W;
        if(!cnt[p]||locks[p]<0||p<W||p>=N-W||x===0||x===W-1)exposed=true;
        if(x&&!seen[p-1]&&score[p-1]<=0){seen[p-1]=1;queue[count++]=p-1}
        if(x<W-1&&!seen[p+1]&&score[p+1]<=0){seen[p+1]=1;queue[count++]=p+1}
        if(p>=W&&!seen[p-W]&&score[p-W]<=0){seen[p-W]=1;queue[count++]=p-W}
        if(p<N-W&&!seen[p+W]&&score[p+W]<=0){seen[p+W]=1;queue[count++]=p+W}
      }
      if(!exposed&&count<N*.008)for(let i=0;i<count;i++)score[queue[i]]=1;
    }
    // Resolve boundary cells against native RGB, retaining subcell contours.
    for(let cy=0,j=0;cy<H;cy++)for(let cx=0;cx<W;cx++,j++){
      if(!cnt[j])continue;
      let mixed=false;
      const l=Math.max(0,cx-1),r=Math.min(W-1,cx+1),u=Math.max(0,cy-1),b=Math.min(H-1,cy+1);
      for(let yy=u;yy<=b;yy++)for(let xx=l;xx<=r;xx++)if((score[yy*W+xx]>0)!==(score[j]>0))mixed=true;
      if(!mixed&&score[j]<=0)continue;
      const xe=Math.min(w,(cx+1)*s),ye=Math.min(h,(cy+1)*s);
      for(let y=cy*s;y<ye;y++)for(let x=cx*s,p=y*w+x;x<xe;x++,p++){
        if(rgba[p*4+3]<16)continue;
        if(!mixed){mask[p]=1;continue}
        const red=rgba[p*4],green=rgba[p*4+1],blue=rgba[p*4+2];
        let best=1e9,inside=false;
        for(let yy=u;yy<=b;yy++)for(let xx=l;xx<=r;xx++){
          const k=yy*W+xx;if(!cnt[k])continue;
          const dx=(x+.5)/s-xx-.5,dy=(y+.5)/s-yy-.5;
          const delta=diff(red-a[k*3],green-a[k*3+1],blue-a[k*3+2]);
          const cost=(dx*dx+dy*dy)*120+Math.min(3300,delta);
          if(cost<best){best=cost;inside=score[k]>0}
        }
        if(inside)mask[p]=1;
      }
    }
  }
  // 4-connected flood. Eight-neighbor foreground connectivity is implemented
  // below by following both diagonals as well. Iterative, no call-stack growth.
  function flood(mask,q,w,h,start,from,to,diag=false){
    q[0]=start;mask[start]=to;
    let end=1;
    function take(i){if(mask[i]===from){mask[i]=to;q[end++]=i}}
    for(let k=0;k<end;k++){
      const i=q[k],x=i%w;
      if(x)take(i-1);if(x+1<w)take(i+1);take(i-w);take(i+w);
      if(diag){
        if(x){take(i-w-1);take(i+w-1)}
        if(x+1<w){take(i-w+1);take(i+w+1)}
      }
    }
    return end;
  }
  function select(d,x,y,tolerance=45,positive=[],negative=[]){
    const {n,w,h,rgba,bg,flat}=d,mask=new Uint8Array(n),q=new Int32Array(n);
    const valid=([x,y])=>x>=0&&x<w&&y>=0&&y<h;
    const pixel=([x,y])=>Math.floor(y)*w+Math.floor(x);
    const pos=[[x,y],...positive].filter(valid).filter(p=>rgba[pixel(p)*4+3]>=16),neg=negative.filter(valid);
    if(!pos.length)return mask;
    const t=clamp(tolerance,0,100);
    if(flat){
      const threshold=3+68*Math.pow(1-t/100,2.4),limit=threshold*threshold;
      for(let i=0,k=0;i<n;i++,k+=4){
        if(rgba[k+3]<16)continue;
        if(flat==='alpha'||diff(rgba[k]-bg[0],rgba[k+1]-bg[1],rgba[k+2]-bg[2])>limit)mask[i]=1;
      }
      // A click on a background-colored area within a closed outline means
      // retain its fill. Other background-colored openings remain cut out.
      for(const p of pos){
        const j=pixel(p);if(mask[j])continue;
        const count=flood(mask,q,w,h,j,0,2);
        let open=false;
        for(let k=0;k<count;k++){
          const i=q[k];if(i<w||i>=n-w||i%w===0||i%w===w-1||rgba[i*4+3]<16){open=true;break}
        }
        for(let k=0;k<count;k++)mask[q[k]]=open?0:1;
      }
      for(const p of neg){
        const j=pixel(p);if(mask[j]!==1)continue;
        const r=rgba[j*4],g=rgba[j*4+1],b=rgba[j*4+2];
        const range=(46-.33*t)**2;
        for(let i=0,k=0;i<n;i++,k+=4)if(mask[i]===1&&diff(rgba[k]-r,rgba[k+1]-g,rgba[k+2]-b)<range)mask[i]=3;
        flood(mask,q,w,h,j,3,0);for(let i=0;i<n;i++)if(mask[i]===3)mask[i]=1;
      }
    }else natural(d,mask,t,pos,neg);
    for(const p of neg)mask[pixel(p)]=0;
    for(const p of pos){
      const j=pixel(p);if(!mask[j]&&!flat)mask[j]=1;
      if(mask[j]===1)flood(mask,q,w,h,j,1,255,true);
    }
    for(let i=0;i<n;i++)if(mask[i]!==255)mask[i]=0;
    return mask;
  }
  return Object.freeze({prepare,select});
})();
